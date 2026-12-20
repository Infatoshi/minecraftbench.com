/* config.c: root discovery, var/ paths, roster.json loader, and ~/.env_vars secret lookup. */
#include "mcb.h"

#include <ctype.h>
#include <unistd.h>

char mcb_root[PATH_MAX];

#define MAX_ROSTER 64
static struct model_preset ROSTER[MAX_ROSTER];
static size_t ROSTER_N = 0;
static bool ROSTER_LOADED = false;

static bool at_root(const char *dir)
{
    char p[PATH_MAX + 64];
    snprintf(p, sizeof p, "%s/SPEC.md", dir);
    if (!path_exists(p)) return false;
    snprintf(p, sizeof p, "%s/Makefile", dir);
    if (!path_exists(p)) return false;
    snprintf(p, sizeof p, "%s/eval/mcbench_eval.c", dir);
    return path_exists(p);
}

int mcb_find_root(void)
{
    const char *env = getenv("MCB_ROOT");
    if (env && *env && at_root(env)) {
        fmt(mcb_root, sizeof mcb_root, "%s", env);
        return 0;
    }
    char d[PATH_MAX];
    if (getcwd(d, sizeof d)) {
        for (;;) {
            if (at_root(d)) {
                fmt(mcb_root, sizeof mcb_root, "%s", d);
                return 0;
            }
            char *s = strrchr(d, '/');
            if (!s || s == d) break;
            *s = '\0';
        }
    }
    if (*MCB_ROOT && at_root(MCB_ROOT)) {
        fmt(mcb_root, sizeof mcb_root, "%s", MCB_ROOT);
        return 0;
    }
    const char *home = getenv("HOME");
    if (home && *home) {
        /* Monorepo checkouts: anvil/cloud hosts, then the Mac sites/ layout. */
        static const char *const defaults[] = {
            "dev/minecraftbench.com/benchmarks/rl",
            "dev/sites/minecraftbench.com/benchmarks/rl",
        };
        for (size_t i = 0; i < sizeof defaults / sizeof defaults[0]; ++i) {
            char def[PATH_MAX];
            snprintf(def, sizeof def, "%s/%s", home, defaults[i]);
            if (at_root(def)) {
                fmt(mcb_root, sizeof mcb_root, "%s", def);
                return 0;
            }
        }
    }
    fprintf(stderr, "mcb: cannot locate minecraftbench.com/benchmarks/rl (need SPEC.md, Makefile, eval/mcbench_eval.c)\n");
    return 1;
}

void mcb_path(char *out, size_t n, const char *rel)
{
    if (!rel || !*rel) fmt(out, n, "%s", mcb_root);
    else fmt(out, n, "%s/%s", mcb_root, rel);
}

void mcb_var_path(char *out, size_t n, const char *rel)
{
    if (!rel || !*rel) fmt(out, n, "%s/var", mcb_root);
    else fmt(out, n, "%s/var/%s", mcb_root, rel);
}

const char *mcb_oracle_repo(char *buf, size_t n)
{
    const char *env = getenv("ORACLE_REPO");
    if (env && *env) { fmt(buf, n, "%s", env); return buf; }
    const char *home = getenv("HOME");
    fmt(buf, n, "%s/dev/netherite", home ? home : "");
    return buf;
}

static void obj_str(const char *start, const char *end, const char *key, char *out, size_t n)
{
    out[0] = '\0';
    char pat[128];
    fmt(pat, sizeof pat, "\"%s\"", key);
    const char *p = strstr(start, pat);
    if (!p || p >= end) return;
    p += strlen(pat);
    while (p < end && (*p == ' ' || *p == ':' || *p == '\t' || *p == '\n' || *p == '\r')) p++;
    if (p >= end || *p != '"') return;
    p++;
    size_t i = 0;
    while (p < end && *p != '"' && i + 1 < n) {
        if (*p == '\\' && p + 1 < end) p++;
        out[i++] = *p++;
    }
    out[i] = '\0';
}

static int obj_int(const char *start, const char *end, const char *key, int def)
{
    char pat[128];
    fmt(pat, sizeof pat, "\"%s\"", key);
    const char *p = strstr(start, pat);
    if (!p || p >= end) return def;
    p += strlen(pat);
    while (p < end && (*p == ' ' || *p == ':' || *p == '\t')) p++;
    char *ep = NULL;
    long v = strtol(p, &ep, 10);
    return (ep == p) ? def : (int)v;
}

static void ensure_roster_loaded(void)
{
    if (ROSTER_LOADED) return;
    ROSTER_LOADED = true;
    ROSTER_N = 0;

    char rp[PATH_MAX];
    mcb_path(rp, sizeof rp, "roster.json");
    char *txt = read_file_all(rp, NULL);
    if (txt) {
        const char *p = txt;
        while ((p = strchr(p, '{')) != NULL && ROSTER_N < MAX_ROSTER) {
            const char *e = strchr(p, '}');
            if (!e) break;
            struct model_preset *m = &ROSTER[ROSTER_N];
            memset(m, 0, sizeof *m);
            obj_str(p, e, "slug", m->slug, sizeof m->slug);
            obj_str(p, e, "harness", m->harness, sizeof m->harness);
            obj_str(p, e, "model", m->model, sizeof m->model);
            obj_str(p, e, "effort", m->effort, sizeof m->effort);
            obj_str(p, e, "display", m->display, sizeof m->display);
            obj_str(p, e, "base_url", m->base_url, sizeof m->base_url);
            obj_str(p, e, "api_key_env", m->api_key_env, sizeof m->api_key_env);
            obj_str(p, e, "subagent_model", m->subagent_model, sizeof m->subagent_model);
            m->max_output_tokens = obj_int(p, e, "max_output_tokens", 0);
            if (*m->slug && *m->harness && *m->model) ROSTER_N++;
            p = e + 1;
        }
        free(txt);
    }

    if (ROSTER_N == 0) {
        static const char *FALLBACK[4][5] = {
            {"gpt",      "codex",  "gpt-6.3-astra",          "high", "GPT-6.3 Astra"},
            {"opus",     "claude", "claude-opus-5-5",        "high", "Claude Opus 5.5"},
            {"neon",     "agy",    "gemini-4-neon-high",     "high", "Gemini 4 Neon"},
            {"hydrogen", "agy",    "gemini-4-hydrogen-high", "high", "Gemini 4 Hydrogen"},
        };
        for (int i = 0; i < 4; ++i) {
            struct model_preset *m = &ROSTER[ROSTER_N++];
            memset(m, 0, sizeof *m);
            fmt(m->slug, sizeof m->slug, "%s", FALLBACK[i][0]);
            fmt(m->harness, sizeof m->harness, "%s", FALLBACK[i][1]);
            fmt(m->model, sizeof m->model, "%s", FALLBACK[i][2]);
            fmt(m->effort, sizeof m->effort, "%s", FALLBACK[i][3]);
            fmt(m->display, sizeof m->display, "%s", FALLBACK[i][4]);
        }
    }
}

const struct model_preset *mcb_find_preset(const char *slug)
{
    if (!slug) return NULL;
    ensure_roster_loaded();
    for (size_t i = 0; i < ROSTER_N; ++i) {
        if (strcmp(ROSTER[i].slug, slug) == 0) return &ROSTER[i];
    }
    return NULL;
}

const struct model_preset *mcb_presets(size_t *count_out)
{
    ensure_roster_loaded();
    if (count_out) *count_out = ROSTER_N;
    return ROSTER;
}

bool mcb_load_secret(const char *env_name, char *out, size_t n)
{
    out[0] = '\0';
    if (!env_name || !*env_name) return false;
    const char *v = getenv(env_name);
    if (v && *v) {
        fmt(out, n, "%s", v);
        return true;
    }
    const char *home = getenv("HOME");
    if (!home || !*home) return false;
    char p[PATH_MAX];
    fmt(p, sizeof p, "%s/.env_vars", home);
    FILE *fp = fopen(p, "rb");
    if (!fp) return false;
    size_t klen = strlen(env_name);
    char line[2048];
    bool found = false;
    while (fgets(line, sizeof line, fp)) {
        char *s = line;
        while (*s == ' ' || *s == '\t') s++;
        if (strncmp(s, "export ", 7) == 0) {
            s += 7;
            while (*s == ' ' || *s == '\t') s++;
        }
        if (strncmp(s, env_name, klen) == 0 && s[klen] == '=') {
            char *val = s + klen + 1;
            size_t len = strlen(val);
            while (len > 0 && (val[len - 1] == '\n' || val[len - 1] == '\r' || val[len - 1] == ' ')) val[--len] = '\0';
            if (len >= 2 && ((val[0] == '"' && val[len - 1] == '"') || (val[0] == '\'' && val[len - 1] == '\''))) {
                val[len - 1] = '\0';
                val++;
            }
            if (*val) {
                fmt(out, n, "%s", val);
                found = true;
                break;
            }
        }
    }
    fclose(fp);
    return found;
}
