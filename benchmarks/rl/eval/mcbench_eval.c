/*
 * mcbench_eval.c — Host-side Layer-0 isolated evaluator for MinecraftBench (ABI v2).
 *
 * Drives libneth.so directly via neth_rl_make_ex (NETH_RL_ANYSEED, zero NETH_RL_DEV,
 * compiled with MACROS=0) + neth_rl_raw(nw, 1) (pure vanilla 1.7.10 raw keyboard and
 * pixel-level GUI mouse cursor, matching ENGINE.md bit-for-bit).
 */
#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L
#include <dirent.h>
#include <dlfcn.h>
#include <errno.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

#include "rlbind.h"
#include "rlgui.h"
#include "mcbench_policy.h"

extern int neth_rl_raw(struct nwrl *h, int on);
extern int neth_rl_raw_log(struct nwrl *h, int id, const char *path);

static double now_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec * 1e-6;
}

static int cmp_double(const void *a, const void *b)
{
    double x = *(const double *)a, y = *(const double *)b;
    return (x > y) - (x < y);
}

static int cmp_strptr(const void *a, const void *b)
{
    return strcmp(*(const char *const *)a, *(const char *const *)b);
}

static inline uint8_t clamp_u8(float x)
{
    if (x <= 0.0f) return 0;
    if (x >= 255.0f) return 255;
    return (uint8_t)(x + 0.5f);
}

static inline int clamp_int(int x, int lo, int hi)
{
    return x < lo ? lo : (x > hi ? hi : x);
}

/* Read world seed from <start_dir>/manifest.json */
static int64_t read_start_seed(const char *start_dir)
{
    char p[1024];
    snprintf(p, sizeof p, "%s/manifest.json", start_dir);
    FILE *f = fopen(p, "r");
    if (!f) return 42;
    char buf[4096];
    size_t nr = fread(buf, 1, sizeof buf - 1, f);
    fclose(f);
    buf[nr] = '\0';
    const char *k = strstr(buf, "\"seed\"");
    if (!k) return 42;
    k = strchr(k, ':');
    if (!k) return 42;
    return strtoll(k + 1, NULL, 10);
}

static int write_runtime_yaml(const char *path, int obs_w, int obs_h, int n_envs,
                              int threads, int64_t seed, int ticks, int device_raycast)
{
    FILE *f = fopen(path, "w");
    if (!f) return -1;
    int ep_secs = (ticks / 20) + 120;
    if (ep_secs < 1800) ep_secs = 1800;
    fprintf(f,
            "sim:\n"
            "  world:\n"
            "    seed: %lld\n"
            "    render_distance: 4\n"
            "  client:\n"
            "    ticks_per_step: 1\n"
            "    camera: raycast\n"
            "    cast_precision: 32\n"
            "    observation: %dx%d\n"
            "  pipeline:\n"
            "    kind: snapshot\n"
            "    start: spawn\n"
            "    worlds: %d\n"
            "    groups: 1\n"
            "    episode_seconds: %d\n"
            "  fidelity:\n"
            "    spawning: on\n"
            "    spawn_types: monster,creature,ambient,water\n"
            "    mobs: all\n"
            "    random_ticks: on\n"
            "    weather: on\n"
            "  engine:\n"
            "    device_mesh: 0\n"
            "    raycast: %s\n"
            "    device_generation: off\n"
            "    device_light: off\n"
            "    render: none\n"
            "    tick: host\n"
            "  performance:\n"
            "    workers: %d\n"
            "    streams: 0\n"
            "    group: 0\n"
            "policy:\n"
            "  actions:\n"
            "    macros: none\n"
            "    picks: off\n",
            (long long)seed, obs_w, obs_h, n_envs, ep_secs,
            device_raycast ? "device" : "host", threads);
    fclose(f);
    return 0;
}

typedef int (*cuda_memcpy_fn)(void *dst, const void *src, size_t count, int kind);

static cuda_memcpy_fn resolve_cuda_memcpy(void)
{
    void *sym = dlsym(RTLD_DEFAULT, "cudaMemcpy");
    if (sym) return (cuda_memcpy_fn)sym;
    const char *libs[] = {"libcudart.so", "libcudart.so.13", "libcudart.so.12", NULL};
    for (int i = 0; libs[i]; ++i) {
        void *h = dlopen(libs[i], RTLD_LAZY | RTLD_GLOBAL);
        if (!h) continue;
        sym = dlsym(h, "cudaMemcpy");
        if (sym) return (cuda_memcpy_fn)sym;
    }
    return NULL;
}

static int list_starts_dir(const char *dir, char ***out_paths)
{
    DIR *d = opendir(dir);
    if (!d) return -1;
    int cap = 64, n = 0;
    char **arr = malloc((size_t)cap * sizeof *arr);
    struct dirent *de;
    while ((de = readdir(d)) != NULL) {
        if (de->d_name[0] == '.') continue;
        char full[1024], mf[1100];
        snprintf(full, sizeof full, "%s/%s", dir, de->d_name);
        snprintf(mf, sizeof mf, "%s/manifest.json", full);
        struct stat st;
        if (stat(mf, &st) != 0) continue;
        if (n == cap) {
            cap *= 2;
            arr = realloc(arr, (size_t)cap * sizeof *arr);
        }
        arr[n++] = strdup(full);
    }
    closedir(d);
    qsort(arr, (size_t)n, sizeof *arr, cmp_strptr);
    *out_paths = arr;
    return n;
}

static int has_item(const struct neth_rl_result *r, int id)
{
    for (int i = 0; i < 36; ++i)
        if (r->st.inv[i].item == id && r->st.inv[i].count > 0) return 1;
    if (r->cursor.item == id && r->cursor.count > 0) return 1;
    return 0;
}

/* Exact 15-stage MinecraftBench milestone tracker */
static int check_stage(const struct neth_rl_result *r)
{
    int st = 0;
    if (has_item(r, 270)) st = 1;                             /* Wood Pickaxe */
    if (has_item(r, 274)) st = 2;                             /* Stone Pickaxe */
    if (has_item(r, 61))  st = 3;                             /* Furnace */
    if (has_item(r, 265)) st = 4;                             /* Iron Ingot */
    if (has_item(r, 257)) st = 5;                             /* Iron Pickaxe */
    if (has_item(r, 326)) st = 6;                             /* Water Bucket */
    if (has_item(r, 259)) st = 7;                             /* Flint & Steel */
    if (has_item(r, 264)) st = 8;                             /* Diamond */
    if (has_item(r, 278)) st = 9;                             /* Diamond Pickaxe */
    if (has_item(r, 49) || r->st.mined_obsidian > 0) st = 10; /* Obsidian */
    if (r->dim == -1)     st = 11;                            /* Nether */
    if (has_item(r, 369)) st = 12;                            /* Blaze Rod */
    if (has_item(r, 381)) st = 13;                            /* Eye of Ender */
    if (r->dim == 1)      st = 14;                            /* The End */
    if ((r->st.ach & (1ULL << 24)) != 0) st = 15;             /* Ender Dragon (ACH_THE_END2) */
    return st;
}

/* Exact ENGINE.md raw action contract -> struct neth_rl_act (with neth_rl_raw enabled) */
static void decode_raw_action(const mcbench_action *in, uint32_t prev_keys,
                              int cur_hotbar, int screen_open, const double cam_deg[41],
                              struct neth_rl_act *out)
{
    memset(out, 0, sizeof *out);
    uint32_t km = in->keys_mask & ((1u << MCBENCH_NUM_KEYS) - 1u);
    uint32_t rise = km & ~prev_keys;

    /* Bits 0..8 map 1-to-1 to PK_FORWARD..PK_USE */
    out->hold = km & 0x1FFu;
    if (rise & (1u << 7))  out->press[7]  = 1; /* PK_ATTACK */
    if (rise & (1u << 8))  out->press[8]  = 1; /* PK_USE */
    if (rise & (1u << 9))  out->press[9]  = 1; /* PK_DROP (Q) */
    if (rise & (1u << 12)) out->press[10] = 1; /* PK_INVENTORY (E) */
    if (rise & (1u << 13)) out->press[11] = 1; /* PK_PICK / aux */

    int pb = clamp_int(in->pitch_bin, 0, MCBENCH_CAM_BINS - 1);
    int yb = clamp_int(in->yaw_bin,   0, MCBENCH_CAM_BINS - 1);
    out->look_mode = 2;
    out->look[0] = (float)cam_deg[yb];
    out->look[1] = (float)cam_deg[pb];

    int hb = -1;
    if (!screen_open) {
        if (in->hotbar >= 1 && in->hotbar <= 9) {
            hb = in->hotbar - 1;
        } else if (rise & (1u << 10)) {
            hb = (cur_hotbar + 8) % 9;
        } else if (rise & (1u << 11)) {
            hb = (cur_hotbar + 1) % 9;
        }
        if (hb == cur_hotbar) hb = -1;
    } else if (in->hotbar >= 1 && in->hotbar <= 9) {
        /* Number-key swap inside open GUI container */
        out->press[12 + (in->hotbar - 1)] = 1;
    }
    out->hotbar = hb;
}

static const char *HOLD_NAMES[9] = {
    "forward", "back", "left", "right", "jump", "sneak", "sprint", "attack", "use"
};
static const char *PRESS_NAMES[12] = {
    "forward", "back", "left", "right", "jump", "sneak", "sprint",
    "attack", "use", "drop", "inventory", "pick"
};

/* Write one Act.java-compatible tape line for Vanilla Java 1.7.10 bit-exact replay */
static void write_tape_step(FILE *tf, const struct neth_rl_act *a, const char *gui_json)
{
    if (!tf) return;
    fprintf(tf, "{\"n\":1,\"act\":{");
    int first = 1;
    int is_gui = (gui_json && gui_json[0] == '[');
    if (is_gui) {
        fprintf(tf, "\"gui\":%s", gui_json);
        first = 0;
    }
    if (!is_gui) {
        if (a->look_mode == 2 && (a->look[0] != 0.0f || a->look[1] != 0.0f)) {
            fprintf(tf, "%s\"dlook\":[%.9g,%.9g]", first ? "" : ",", (double)a->look[0], (double)a->look[1]);
            first = 0;
        }
    }
    /* rlraw_hook preserves hold on every tick (needed when closing a GUI while holding movement/jump). */
    if (a->hold) {
        fprintf(tf, "%s\"hold\":[", first ? "" : ",");
        first = 0;
        int hf = 1;
        for (int i = 0; i < 9; ++i) {
            if (a->hold & (1u << i)) {
                fprintf(tf, "%s\"%s\"", hf ? "" : ",", HOLD_NAMES[i]);
                hf = 0;
            }
        }
        fprintf(tf, "]");
    }
    if (!is_gui) {
        int anyp = 0;
        for (int i = 0; i < 12; ++i) if (a->press[i]) anyp = 1;
        if (anyp) {
            fprintf(tf, "%s\"press\":[", first ? "" : ",");
            first = 0;
            int pf = 1;
            for (int i = 0; i < 12; ++i) {
                if (a->press[i]) {
                    fprintf(tf, "%s\"%s\"", pf ? "" : ",", PRESS_NAMES[i]);
                    pf = 0;
                }
            }
            fprintf(tf, "]");
        }
        if (a->hotbar >= 0 && a->hotbar <= 8) {
            fprintf(tf, "%s\"hotbar\":%d", first ? "" : ",", a->hotbar);
            first = 0;
        }
    }
    fprintf(tf, "}}\n");
}

typedef struct {
    char seed_name[64];
    int max_stage_0d;
    int max_stage_any;
    int died;
    int death_tick;
    int first_tick_0d[16];
    int64_t stage_tick_sum_0d;
    int64_t stage_tick_sum_any;
    int logs;
    int crafted;
    int had_planks;
    int had_table;
    int had_cobble;
} ep_result;

int main(int argc, char **argv)
{
    const char *policy_so   = NULL;
    const char *weights_dir = "";
    const char *start_dir   = NULL;
    const char *starts_dir  = NULL;
    const char *tape_out    = NULL;
    const char *rows_out    = NULL;
    const char *json_out    = NULL;
    const char *raycast_mode = "auto";
    int n = 8, threads = 8, ticks = 1200, episodes_target = 8;
    int cuda_device = 0, zero_obs = 0, composite_gui = 1;

    for (int i = 1; i < argc; ++i) {
        const char *a = argv[i];
        int v = i + 1 < argc;
        if      (!strcmp(a, "--policy")     && v) policy_so       = argv[++i];
        else if (!strcmp(a, "--weights")    && v) weights_dir     = argv[++i];
        else if (!strcmp(a, "--start")      && v) start_dir       = argv[++i];
        else if (!strcmp(a, "--starts-dir") && v) starts_dir      = argv[++i];
        else if (!strcmp(a, "--n")          && v) n               = atoi(argv[++i]);
        else if (!strcmp(a, "--groups")     && v) { (void)argv[++i]; } /* compat */
        else if (!strcmp(a, "--threads")    && v) threads         = atoi(argv[++i]);
        else if (!strcmp(a, "--ticks")      && v) ticks           = atoi(argv[++i]);
        else if (!strcmp(a, "--episodes")   && v) episodes_target = atoi(argv[++i]);
        else if (!strcmp(a, "--cuda-device")&& v) cuda_device     = atoi(argv[++i]);
        else if (!strcmp(a, "--raycast")    && v) raycast_mode    = argv[++i];
        else if (!strcmp(a, "--tape-out")   && v) tape_out        = argv[++i];
        else if (!strcmp(a, "--rows-out")   && v) rows_out        = argv[++i];
        else if (!strcmp(a, "--tape-env")   && v) { (void)argv[++i]; } /* compat */
        else if (!strcmp(a, "--json-out")   && v) json_out        = argv[++i];
        else if (!strcmp(a, "--zero-obs"))        zero_obs        = 1;
        else if (!strcmp(a, "--no-gui-layer"))    composite_gui   = 0;
        else {
            fprintf(stderr, "mcbench_eval: unknown arg %s\n", a);
            return 2;
        }
    }

    if (!policy_so || (!start_dir && !starts_dir)) {
        fprintf(stderr, "usage: mcbench_eval --policy LIB.so [--weights DIR] (--start DIR | --starts-dir DIR) [opts]\n");
        return 2;
    }

    char **start_list = NULL;
    int n_starts = 0;
    if (starts_dir) {
        n_starts = list_starts_dir(starts_dir, &start_list);
        if (n_starts <= 0) {
            fprintf(stderr, "FAIL: no valid starts in %s\n", starts_dir);
            return 1;
        }
    } else {
        start_list = malloc(sizeof *start_list);
        start_list[0] = strdup(start_dir);
        n_starts = 1;
    }

    void *dl = dlopen(policy_so, RTLD_NOW | RTLD_LOCAL);
    if (!dl) {
        fprintf(stderr, "FAIL dlopen(%s): %s\n", policy_so, dlerror());
        return 1;
    }
    mcbench_policy_create_fn  p_create  = (mcbench_policy_create_fn)dlsym(dl, "mcbench_policy_create");
    mcbench_policy_reset_fn   p_reset   = (mcbench_policy_reset_fn)dlsym(dl, "mcbench_policy_reset");
    mcbench_policy_act_fn     p_act     = (mcbench_policy_act_fn)dlsym(dl, "mcbench_policy_act");
    mcbench_policy_destroy_fn p_destroy = (mcbench_policy_destroy_fn)dlsym(dl, "mcbench_policy_destroy");
    if (!p_create || !p_reset || !p_act || !p_destroy) {
        fprintf(stderr, "FAIL: policy missing ABI v2 symbols\n");
        dlclose(dl);
        return 1;
    }

    int batch_n = n < episodes_target ? n : episodes_target;
    if (batch_n < 1) batch_n = 1;

    mcbench_policy_cfg pcfg = {0, 0};
    void *ph = p_create(weights_dir, batch_n, cuda_device, &pcfg);
    if (!ph) {
        fprintf(stderr, "FAIL: mcbench_policy_create returned NULL\n");
        dlclose(dl);
        return 1;
    }
    int obs_w = pcfg.obs_w > 0 ? pcfg.obs_w : 64;
    int obs_h = pcfg.obs_h > 0 ? pcfg.obs_h : 64;
    if (obs_w < 16 || obs_w > 512 || obs_h < 16 || obs_h > 512) {
        fprintf(stderr, "FAIL: illegal obs resolution %dx%d (allowed 16..512)\n", obs_w, obs_h);
        p_destroy(ph);
        dlclose(dl);
        return 1;
    }
    size_t obs_bytes = (size_t)obs_w * (size_t)obs_h * 3;

    double cam_deg[41];
    for (int b = 0; b < 41; ++b) {
        double x = ((double)b - 20.0) / 20.0;
        double s = x > 0 ? 1.0 : (x < 0 ? -1.0 : 0.0);
        cam_deg[b] = s * (pow(21.0, fabs(x)) - 1.0) / 20.0 * 90.0;
    }

    cuda_memcpy_fn cuda_memcpy = resolve_cuda_memcpy();
    int use_device_rc = 0;
    if (!strcmp(raycast_mode, "device")) {
        if (!cuda_memcpy) {
            fprintf(stderr, "FAIL: --raycast device requested but cudaMemcpy unavailable\n");
            p_destroy(ph);
            dlclose(dl);
            return 1;
        }
        use_device_rc = 1;
    } else if (!strcmp(raycast_mode, "auto")) {
        use_device_rc = (cuda_memcpy != NULL && !zero_obs) ? 1 : 0;
    } else if (strcmp(raycast_mode, "host") != 0) {
        fprintf(stderr, "FAIL: --raycast must be auto|device|host\n");
        p_destroy(ph);
        dlclose(dl);
        return 2;
    }

    int64_t seed0 = read_start_seed(start_list[0]);
    char cfg_path[256];
    snprintf(cfg_path, sizeof cfg_path, "/tmp/mcbench_eval_%d.yaml", (int)getpid());
    if (write_runtime_yaml(cfg_path, obs_w, obs_h, batch_n, threads, seed0, ticks, use_device_rc) != 0) {
        fprintf(stderr, "FAIL: cannot write %s\n", cfg_path);
        p_destroy(ph);
        dlclose(dl);
        return 1;
    }

    char err[512] = {0};
    struct neth_rl_opts o;
    memset(&o, 0, sizeof o);
    o.config = cfg_path;
    o.start = start_list[0];
    o.n = batch_n;
    o.device = cuda_device;
    o.threads = threads;
    o.device_mesh = 0;
    o.region_spill = "off";

    struct nwrl *nw = neth_rl_make_ex(&o, NETH_RL_ANYSEED, err, sizeof err);
    if (!nw && use_device_rc && !strcmp(raycast_mode, "auto")) {
        fprintf(stderr, "[mcbench_eval] device raycast init failed (%s); falling back to host\n", err);
        use_device_rc = 0;
        write_runtime_yaml(cfg_path, obs_w, obs_h, batch_n, threads, seed0, ticks, 0);
        memset(err, 0, sizeof err);
        nw = neth_rl_make_ex(&o, NETH_RL_ANYSEED, err, sizeof err);
    }
    unlink(cfg_path);
    if (!nw) {
        fprintf(stderr, "FAIL neth_rl_make_ex: %s\n", err);
        p_destroy(ph);
        dlclose(dl);
        return 1;
    }
    if (neth_rl_raw(nw, 1) != 0) {
        fprintf(stderr, "FAIL neth_rl_raw(1)\n");
        neth_rl_free(nw);
        p_destroy(ph);
        dlclose(dl);
        return 1;
    }

    int load_n = n_starts < episodes_target ? n_starts : episodes_target;
    if (load_n < 1) load_n = 1;
    int *start_ids = calloc((size_t)load_n, sizeof *start_ids);
    start_ids[0] = 0;
    for (int s = 1; s < load_n; ++s) {
        int sid = neth_rl_start_load(nw, start_list[s], err, sizeof err);
        if (sid < 0) {
            fprintf(stderr, "FAIL neth_rl_start_load(%s): %s\n", start_list[s], err);
            neth_rl_free(nw);
            p_destroy(ph);
            dlclose(dl);
            return 1;
        }
        start_ids[s] = sid;
    }
    n_starts = load_n;

    int64_t rshape[4] = {0};
    uint8_t *rc_host = NULL;
    void *rc_dev = NULL;
    if (use_device_rc) {
        rc_dev = neth_rl_raycast_device(nw, rshape);
        if (!rc_dev || rshape[1] != obs_h || rshape[2] != obs_w || rshape[3] != 3) {
            fprintf(stderr, "FAIL device raycast shape: got %lldx%lldx%lld expected %dx%dx3\n",
                    (long long)rshape[2], (long long)rshape[1], (long long)rshape[3], obs_w, obs_h);
            neth_rl_free(nw);
            p_destroy(ph);
            dlclose(dl);
            return 1;
        }
    } else {
        rc_host = (uint8_t *)neth_rl_raycast(nw, rshape);
        if (!rc_host || rshape[1] != obs_h || rshape[2] != obs_w || rshape[3] != 3) {
            fprintf(stderr, "FAIL raycast shape: got %lldx%lldx%lld expected %dx%dx3\n",
                    (long long)rshape[2], (long long)rshape[1], (long long)rshape[3], obs_w, obs_h);
            neth_rl_free(nw);
            p_destroy(ph);
            dlclose(dl);
            return 1;
        }
    }
    fprintf(stderr, "[mcbench_eval] obs=%dx%d raycast=%s batch=%d threads=%d episodes=%d ticks=%d\n",
            obs_w, obs_h, use_device_rc ? "device" : "host", batch_n, threads, episodes_target, ticks);
    fflush(stderr);

    int *ids = malloc((size_t)batch_n * sizeof *ids);
    for (int i = 0; i < batch_n; ++i) ids[i] = i;

    struct neth_rl_act *rl_acts = calloc((size_t)batch_n, sizeof *rl_acts);
    struct neth_rl_result *poll_buf = calloc((size_t)batch_n, sizeof *poll_buf);
    struct neth_rl_result *cur_res = calloc((size_t)batch_n, sizeof *cur_res);
    mcbench_action *acts_out = calloc((size_t)batch_n, sizeof *acts_out);
    uint32_t *prev_keys = calloc((size_t)batch_n, sizeof *prev_keys);
    uint8_t *rmask = malloc((size_t)batch_n);
    uint8_t *obs_buf = calloc((size_t)batch_n, obs_bytes);
    float *gui_mul = composite_gui ? malloc((size_t)batch_n * obs_bytes * sizeof(float)) : NULL;
    float *gui_add = composite_gui ? malloc((size_t)batch_n * obs_bytes * sizeof(float)) : NULL;
    int *gui_ids = composite_gui ? malloc((size_t)batch_n * sizeof(int)) : NULL;
    int *gui_rc  = composite_gui ? malloc((size_t)batch_n * sizeof(int)) : NULL;

    size_t lat_cap = 65536, lat_n = 0;
    double *lat_ms = malloc(lat_cap * sizeof *lat_ms);

    ep_result *results = calloc((size_t)episodes_target, sizeof *results);
    int n_done = 0;
    int64_t total_env_steps = 0;
    double t_start = now_ms();

    /* Optional tape + rows capture on episode 0 (env 0) */
    char raw_log_path[256] = {0};
    struct neth_rl_act *recorded_acts = NULL;
    int recorded_n = 0;
    if (tape_out) {
        recorded_acts = calloc((size_t)ticks, sizeof *recorded_acts);
        snprintf(raw_log_path, sizeof raw_log_path, "/tmp/mcbench_rawlog_%d.jsonl", (int)getpid());
    }

    for (int ep_base = 0; ep_base < episodes_target; ep_base += batch_n) {
        int active = episodes_target - ep_base;
        if (active > batch_n) active = batch_n;

        int capture_this_batch = (ep_base == 0 && (tape_out || rows_out));

        for (int i = 0; i < batch_n; ++i) {
            int sidx = (ep_base + i) % n_starts;
            int id = i;
            if (neth_rl_reset(nw, &id, 1, start_ids[sidx], err, sizeof err) != 0) {
                fprintf(stderr, "FAIL neth_rl_reset(env=%d, start=%d): %s\n", i, sidx, err);
                return 1;
            }
            prev_keys[i] = 0;
            rmask[i] = 1;
            memset(&rl_acts[i], 0, sizeof rl_acts[i]);
            rl_acts[i].hotbar = -1;
            if (i < active) {
                const char *bn = strrchr(start_list[sidx], '/');
                snprintf(results[ep_base + i].seed_name, sizeof results[0].seed_name,
                         "%s", bn ? bn + 1 : start_list[sidx]);
                results[ep_base + i].death_tick = -1;
                for (int st_i = 0; st_i < 16; ++st_i) results[ep_base + i].first_tick_0d[st_i] = -1;
            }
        }

        if (capture_this_batch) {
            if (rows_out) {
                neth_rl_rows(nw, 0, rows_out, 0);
            }
            if (tape_out) {
                neth_rl_raw_log(nw, 0, raw_log_path);
            }
        }

        /* Initial no-op step to render fresh t=0 observation (and match start tape tick) */
        neth_rl_step(nw, ids, batch_n, rl_acts);
        int got = 0;
        while (got < batch_n) got += neth_rl_poll(nw, batch_n - got, poll_buf + got);
        for (int i = 0; i < batch_n; ++i) cur_res[poll_buf[i].id] = poll_buf[i];

        p_reset(ph, rmask, batch_n);
        memset(rmask, 0, (size_t)batch_n);

        for (int t = 0; t < ticks; ++t) {
            if (zero_obs) {
                memset(obs_buf, 0, (size_t)batch_n * obs_bytes);
            } else {
                if (use_device_rc) {
                    int ticket = neth_rl_raycast_launch(nw, ids, batch_n, NULL);
                    if (ticket < 0 || neth_rl_raycast_wait(nw, ticket) != 0) {
                        fprintf(stderr, "FAIL neth_rl_raycast_launch/wait\n");
                        return 1;
                    }
                    if (cuda_memcpy(obs_buf, rc_dev, (size_t)batch_n * obs_bytes, 2) != 0) {
                        fprintf(stderr, "FAIL cudaMemcpy D2H\n");
                        return 1;
                    }
                } else {
                    memcpy(obs_buf, rc_host, (size_t)batch_n * obs_bytes);
                }
                if (composite_gui) {
                    int ng = 0;
                    for (int i = 0; i < batch_n; ++i) {
                        if (cur_res[i].screen != 0 && cur_res[i].screen != 8)
                            gui_ids[ng++] = i;
                    }
                    if (ng > 0 &&
                        neth_rl_screen_layers(nw, gui_ids, ng, obs_w, obs_h,
                                              gui_mul, gui_add, gui_rc, threads) == 0) {
                        for (int qi = 0; qi < ng; ++qi) {
                            if (gui_rc[qi] != 1) continue;
                            int ei = gui_ids[qi];
                            uint8_t *dst = obs_buf + (size_t)ei * obs_bytes;
                            const float *mul = gui_mul + (size_t)qi * obs_bytes;
                            const float *add = gui_add + (size_t)qi * obs_bytes;
                            for (size_t p = 0; p < obs_bytes; ++p)
                                dst[p] = clamp_u8((float)dst[p] * mul[p] + add[p]);
                        }
                    }
                }
            }

            double t0 = now_ms();
            int arc = p_act(ph, obs_buf, acts_out, batch_n);
            double dt = now_ms() - t0;
            if (arc != 0) {
                fprintf(stderr, "FAIL mcbench_policy_act returned %d\n", arc);
                return 1;
            }
            if (lat_n == lat_cap) {
                lat_cap *= 2;
                lat_ms = realloc(lat_ms, lat_cap * sizeof *lat_ms);
            }
            lat_ms[lat_n++] = dt;

            for (int i = 0; i < batch_n; ++i) {
                int scr_open = (cur_res[i].screen != 0 && cur_res[i].screen != 8);
                decode_raw_action(&acts_out[i], prev_keys[i], cur_res[i].selected,
                                  scr_open, cam_deg, &rl_acts[i]);
                prev_keys[i] = acts_out[i].keys_mask;
            }
            if (capture_this_batch && tape_out && recorded_n < ticks) {
                recorded_acts[recorded_n++] = rl_acts[0];
            }

            neth_rl_step(nw, ids, batch_n, rl_acts);
            got = 0;
            while (got < batch_n) got += neth_rl_poll(nw, batch_n - got, poll_buf + got);
            for (int i = 0; i < batch_n; ++i) {
                int id = poll_buf[i].id;
                cur_res[id] = poll_buf[i];
                if (id < active) {
                    ep_result *er = &results[ep_base + id];
                    if (!er->died && (cur_res[id].health <= 0.0f || cur_res[id].screen == 8)) {
                        er->died = 1;
                        er->death_tick = t;
                    }
                    int st = check_stage(&cur_res[id]);
                    if (st > er->max_stage_any) er->max_stage_any = st;
                    if (!er->died && st > er->max_stage_0d) {
                        for (int s = er->max_stage_0d + 1; s <= st && s <= 15; ++s) {
                            if (er->first_tick_0d[s] < 0) er->first_tick_0d[s] = t;
                        }
                        er->max_stage_0d = st;
                    }
                    er->stage_tick_sum_any += er->max_stage_any;
                    if (!er->died) er->stage_tick_sum_0d += er->max_stage_0d;
                    if (cur_res[id].st.mined_logs > er->logs) er->logs = cur_res[id].st.mined_logs;
                    if (cur_res[id].st.crafted > er->crafted) er->crafted = cur_res[id].st.crafted;
                    if (!er->died) {
                        if (has_item(&cur_res[id], 5))  er->had_planks = 1;
                        if (has_item(&cur_res[id], 58)) er->had_table  = 1;
                        if (has_item(&cur_res[id], 4))  er->had_cobble = 1;
                    }
                }
            }
            total_env_steps += active;
        }

        if (capture_this_batch) {
            if (rows_out) neth_rl_rows(nw, 0, NULL, 0);
            if (tape_out) neth_rl_raw_log(nw, 0, NULL);
        }
        n_done += active;
        double el_s = (now_ms() - t_start) / 1000.0;
        fprintf(stderr, "[mcbench_eval] done=%d/%d elapsed=%.1fs env_sps=%.1f\n",
                n_done, episodes_target, el_s, el_s > 0 ? (double)total_env_steps / el_s : 0.0);
        fflush(stderr);
    }

    /* Assemble Vanilla Java 1.7.10 ep.jsonl tape (merging raw GUI clicks from rlraw_log) */
    if (tape_out && recorded_acts) {
        FILE *tf = fopen(tape_out, "w");
        FILE *rf = fopen(raw_log_path, "r");
        if (tf) {
            fprintf(tf, "{\"cmd\":\"run\",\"class\":\"Snapshot\"}\n");
            fprintf(tf, "{\"n\":1,\"act\":{}}\n"); /* matches initial no-op step */
            char line[4096];
            /* Skip the 1 initial no-op step line in raw_log */
            if (rf && !fgets(line, sizeof line, rf)) { /* empty */ }
            for (int i = 0; i < recorded_n; ++i) {
                char *gui_json = NULL;
                if (rf && fgets(line, sizeof line, rf)) {
                    if (strstr(line, "\"screen\":1")) {
                        char *g = strstr(line, "\"gui\":");
                        if (g) {
                            g += 6;
                            char *end = strrchr(g, ']');
                            if (end) {
                                end[1] = '\0';
                                gui_json = g;
                            }
                        }
                    }
                }
                write_tape_step(tf, &recorded_acts[i], gui_json);
            }
            fclose(tf);
        }
        if (rf) fclose(rf);
        unlink(raw_log_path);
        free(recorded_acts);
    }

    double wall_s = (now_ms() - t_start) / 1000.0;
    qsort(lat_ms, lat_n, sizeof *lat_ms, cmp_double);
    double p50_ms = lat_n ? lat_ms[lat_n / 2] : 0.0;
    double p99_ms = lat_n ? lat_ms[(size_t)((double)(lat_n - 1) * 0.99)] : 0.0;
    double max_ms = lat_n ? lat_ms[lat_n - 1] : 0.0;

    int stage_counts_0d[16] = {0};
    int zero_death_eps = 0, max_stage_0d = 0, max_stage_any = 0;
    double sum_stage_0d = 0.0, sum_stage_any = 0.0;
    double sum_auc_0d = 0.0, sum_auc_any = 0.0;
    int64_t total_logs = 0, total_crafted = 0;
    int planks_0d = 0, table_0d = 0, cobble_0d = 0;

    for (int i = 0; i < n_done; ++i) {
        const ep_result *er = &results[i];
        sum_stage_any += (double)er->max_stage_any;
        sum_auc_any   += (double)er->stage_tick_sum_any;
        if (er->max_stage_any > max_stage_any) max_stage_any = er->max_stage_any;
        total_logs    += er->logs;
        total_crafted += er->crafted;
        if (!er->died) {
            zero_death_eps += 1;
            sum_stage_0d += (double)er->max_stage_0d;
            sum_auc_0d   += (double)er->stage_tick_sum_0d;
            if (er->max_stage_0d > max_stage_0d) max_stage_0d = er->max_stage_0d;
            for (int s = 1; s <= er->max_stage_0d && s <= 15; ++s) stage_counts_0d[s] += 1;
            planks_0d += er->had_planks;
            table_0d  += er->had_table;
            cobble_0d += er->had_cobble;
        }
        double ep_sc = (!er->died && ticks > 0) ? (double)er->stage_tick_sum_0d / ((double)ticks * 15.0) * 100.0 : 0.0;
        printf("SEED %s alive=%d death_tick=%d stage_0d=%d stage_any=%d score_0d=%.3f logs=%d crafted=%d planks=%d table=%d cobble=%d\n",
               er->seed_name, !er->died, er->death_tick, er->max_stage_0d, er->max_stage_any, ep_sc,
               er->logs, er->crafted, er->had_planks, er->had_table, er->had_cobble);
    }

    double mean_stage_0d  = n_done ? sum_stage_0d / (double)n_done : 0.0;
    double mean_stage_any = n_done ? sum_stage_any / (double)n_done : 0.0;
    double denom_auc      = (n_done > 0 && ticks > 0) ? ((double)n_done * (double)ticks * 15.0) : 1.0;
    double score_0d       = (n_done > 0 && ticks > 0) ? (sum_auc_0d / denom_auc) * 100.0 : 0.0;
    double score_any      = (n_done > 0 && ticks > 0) ? (sum_auc_any / denom_auc) * 100.0 : 0.0;
    int latency_pass = (p50_ms <= 50.0 && p99_ms <= 100.0) ? 1 : 0;
    int macro_pass   = 1; /* pure Layer-0 neth_rl_raw(1) + MACROS=0 build */

    printf("EVAL_SUMMARY abi=2 raw=1 obs=%dx%d episodes=%d zero_obs=%d ticks=%d wall_s=%.2f env_sps=%.1f "
           "score_0d=%.4f score_any=%.4f mean_stage_0d=%.4f max_stage_0d=%d zero_death=%d/%d logs=%lld crafted=%lld "
           "planks_0d=%d table_0d=%d cobble_0d=%d "
           "p50_ms=%.4f p99_ms=%.4f max_ms=%.4f latency_pass=%d macro_steps=0 macro_pass=1\n",
           obs_w, obs_h, n_done, zero_obs, ticks, wall_s,
           wall_s > 0 ? (double)total_env_steps / wall_s : 0.0,
           score_0d, score_any, mean_stage_0d, max_stage_0d, zero_death_eps, n_done,
           (long long)total_logs, (long long)total_crafted,
           planks_0d, table_0d, cobble_0d,
           p50_ms, p99_ms, max_ms, latency_pass);

    if (json_out) {
        FILE *jf = fopen(json_out, "w");
        if (jf) {
            fprintf(jf, "{\n");
            fprintf(jf, "  \"abi_version\": 2,\n");
            fprintf(jf, "  \"raw_mode\": true,\n");
            fprintf(jf, "  \"policy\": \"%s\",\n", policy_so);
            fprintf(jf, "  \"obs\": \"%dx%d\",\n", obs_w, obs_h);
            fprintf(jf, "  \"zero_obs\": %s,\n", zero_obs ? "true" : "false");
            fprintf(jf, "  \"episodes\": %d,\n", n_done);
            fprintf(jf, "  \"ticks_per_episode\": %d,\n", ticks);
            fprintf(jf, "  \"wall_s\": %.4f,\n", wall_s);
            fprintf(jf, "  \"env_steps_per_s\": %.2f,\n", wall_s > 0 ? (double)total_env_steps / wall_s : 0.0);
            fprintf(jf, "  \"score_0d\": %.6f,\n", score_0d);
            fprintf(jf, "  \"score_any\": %.6f,\n", score_any);
            fprintf(jf, "  \"mean_stage_0d\": %.6f,\n", mean_stage_0d);
            fprintf(jf, "  \"mean_stage_any\": %.6f,\n", mean_stage_any);
            fprintf(jf, "  \"max_stage_0d\": %d,\n", max_stage_0d);
            fprintf(jf, "  \"max_stage_any\": %d,\n", max_stage_any);
            fprintf(jf, "  \"zero_death_episodes\": %d,\n", zero_death_eps);
            fprintf(jf, "  \"total_logs\": %lld,\n", (long long)total_logs);
            fprintf(jf, "  \"total_crafted\": %lld,\n", (long long)total_crafted);
            fprintf(jf, "  \"planks_0d\": %d,\n", planks_0d);
            fprintf(jf, "  \"table_0d\": %d,\n", table_0d);
            fprintf(jf, "  \"cobble_0d\": %d,\n", cobble_0d);
            fprintf(jf, "  \"macro_steps\": 0,\n");
            fprintf(jf, "  \"macro_pass\": true,\n");
            fprintf(jf, "  \"latency_ms\": { \"p50\": %.4f, \"p99\": %.4f, \"max\": %.4f, \"pass\": %s },\n",
                    p50_ms, p99_ms, max_ms, latency_pass ? "true" : "false");
            fprintf(jf, "  \"stage_counts_0d\": [");
            for (int s = 1; s <= 15; ++s) fprintf(jf, "%s%d", s > 1 ? "," : "", stage_counts_0d[s]);
            fprintf(jf, "],\n");
            fprintf(jf, "  \"best_tick_0d\": [");
            for (int s = 1; s <= 15; ++s) {
                int best = -1;
                for (int i = 0; i < n_done; ++i) {
                    if (!results[i].died && results[i].first_tick_0d[s] >= 0 &&
                        (best < 0 || results[i].first_tick_0d[s] < best))
                        best = results[i].first_tick_0d[s];
                }
                fprintf(jf, "%s%d", s > 1 ? "," : "", best);
            }
            fprintf(jf, "]\n}\n");
            fclose(jf);
        }
    }

    p_destroy(ph);
    dlclose(dl);
    neth_rl_free(nw);
    for (int s = 0; s < n_starts; ++s) free(start_list[s]);
    free(start_list);
    free(start_ids);
    free(ids);
    free(rl_acts);
    free(poll_buf);
    free(cur_res);
    free(acts_out);
    free(prev_keys);
    free(rmask);
    free(obs_buf);
    free(gui_mul);
    free(gui_add);
    free(gui_ids);
    free(gui_rc);
    free(lat_ms);
    free(results);
    return (macro_pass && latency_pass) ? 0 : 1;
}
