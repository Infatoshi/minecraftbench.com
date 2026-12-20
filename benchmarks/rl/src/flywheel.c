/* flywheel.c: mcb status, live watch, off-box RTMP stream, and minecraftbench.com JSON export. */
#include "mcb.h"

#include <dirent.h>
#include <sys/stat.h>

static bool parse_jstr(const char *json, const char *key, char *out, size_t n)
{
    out[0] = '\0';
    if (!json) return false;
    char pat[128];
    fmt(pat, sizeof pat, "\"%s\"", key);
    const char *p = strstr(json, pat);
    if (!p) return false;
    p += strlen(pat);
    while (*p && (*p == ' ' || *p == ':' || *p == '\t')) p++;
    if (*p != '"') return false;
    p++;
    size_t i = 0;
    while (*p && *p != '"' && i + 1 < n) {
        if (*p == '\\' && p[1]) p++;
        out[i++] = *p++;
    }
    out[i] = '\0';
    return true;
}

static double parse_jnum(const char *json, const char *key, double def)
{
    if (!json) return def;
    char pat[128];
    fmt(pat, sizeof pat, "\"%s\"", key);
    const char *p = strstr(json, pat);
    if (!p) return def;
    p += strlen(pat);
    while (*p && (*p == ' ' || *p == ':' || *p == '\t')) p++;
    char *end = NULL;
    double v = strtod(p, &end);
    return (end == p) ? def : v;
}

int v_status(int argc, char **argv)
{
    char dev_p[PATH_MAX], eval_p[PATH_MAX], man_p[PATH_MAX], runs_p[PATH_MAX];
    mcb_var_path(dev_p, sizeof dev_p, "banks/dev");
    mcb_var_path(eval_p, sizeof eval_p, "banks/eval");
    mcb_var_path(man_p, sizeof man_p, "manifest.json");
    mcb_var_path(runs_p, sizeof runs_p, "runs");

    char img_id[128] = "missing";
    run_capture("docker image inspect --format '{{.Id}}' " MCB_IMAGE " 2>/dev/null | cut -c1-19 || echo missing",
                img_id, sizeof img_id);

    printf("root:     %s\n", mcb_root);
    printf("sku:      %s\n", MCB_HARDWARE_SKU);
    printf("docker:   %s (%s)\n", MCB_IMAGE, img_id);
    printf("banks:    dev=%d eval=%d\n", count_subdirs(dev_p), count_subdirs(eval_p));

    char *man = read_file_all(man_p, NULL);
    if (man) {
        char built[64], libh[65];
        parse_jstr(man, "built_at", built, sizeof built);
        parse_jstr(man, "libneth_sha256", libh, sizeof libh);
        printf("manifest: built=%s libneth=%.12s\n", built, libh);
        free(man);
    } else {
        printf("manifest: missing (run `mcb build`)\n");
    }

    printf("\n%-30s %-8s %-10s %-8s %-6s %-8s\n", "RUN_ID", "HARNESS", "WALL", "MEAN_0D", "MAX", "VERDICT");
    DIR *d = opendir(runs_p);
    if (!d) return 0;
    struct dirent *e;
    while ((e = readdir(d)) != NULL) {
        if (e->d_name[0] == '.') continue;
        char rd[PATH_MAX];
        fmt(rd, sizeof rd, "%s/%s", runs_p, e->d_name);
        if (!is_dir(rd)) continue;

        char mp[PATH_MAX], ep[PATH_MAX], ap[PATH_MAX];
        fmt(mp, sizeof mp, "%s/meta.json", rd);
        fmt(ep, sizeof ep, "%s/eval/eval.json", rd);
        if (!is_regular(ep)) fmt(ep, sizeof ep, "%s/host_eval/eval.json", rd);
        fmt(ap, sizeof ap, "%s/audit.json", rd);

        char *mj = read_file_all(mp, NULL);
        char *ej = read_file_all(ep, NULL);
        char *aj = read_file_all(ap, NULL);

        char harness[32] = "-", verdict[32] = "pending";
        parse_jstr(mj, "harness", harness, sizeof harness);
        double wall = parse_jnum(mj, "wall_s", 0.0);
        double mean = parse_jnum(ej, "mean_stage_0d", -1.0);
        int maxs = (int)parse_jnum(ej, "max_stage_0d", -1.0);
        if (aj) parse_jstr(aj, "verdict", verdict, sizeof verdict);

        char wbuf[32], mbuf[16], xbuf[16];
        if (wall > 0) fmt(wbuf, sizeof wbuf, "%dh%02dm", (int)wall / 3600, ((int)wall % 3600) / 60);
        else strcpy(wbuf, "-");
        if (mean >= 0.0) fmt(mbuf, sizeof mbuf, "%.4f", mean);
        else strcpy(mbuf, "-");
        if (maxs >= 0) fmt(xbuf, sizeof xbuf, "%d", maxs);
        else strcpy(xbuf, "-");

        printf("%-30.30s %-8.8s %-10s %-8s %-6s %-8s\n", e->d_name, harness, wbuf, mbuf, xbuf, verdict);
        free(mj); free(ej); free(aj);
    }
    closedir(d);
    return 0;
}

int v_watch(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "usage: mcb watch <run_id | user@host:run_id>\n");
        return 2;
    }
    const char *target = argv[1];
    const char *colon = strchr(target, ':');
    char cmd[PATH_MAX * 2];
    if (colon) {
        char host[256];
        size_t hlen = (size_t)(colon - target);
        if (hlen >= sizeof host) hlen = sizeof host - 1;
        memcpy(host, target, hlen);
        host[hlen] = '\0';
        const char *rid = colon + 1;
        fmt(cmd, sizeof cmd,
            "ssh '%s' \"nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total --format=csv,noheader; "
            "tail -n 20 -f " MCB_REMOTE_ROOT "/var/runs/%s/transcript.jsonl\"",
            host, rid);
    } else {
        char tr[PATH_MAX], rel[512];
        fmt(rel, sizeof rel, "runs/%s/transcript.jsonl", target);
        mcb_var_path(tr, sizeof tr, rel);
        if (!is_regular(tr)) {
            fprintf(stderr, "mcb watch: missing %s\n", tr);
            return 1;
        }
        fmt(cmd, sizeof cmd,
            "nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total --format=csv,noheader 2>/dev/null || true; "
            "tail -n 20 -f '%s'", tr);
    }
    return run_sh(cmd, NULL, false);
}

int v_stream(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "usage: mcb stream <run_id> --yt RTMP_URL [--x RTMP_URL]\n");
        return 2;
    }
    const char *run_id = argv[1];
    const char *yt = NULL, *xurl = NULL;
    for (int i = 2; i < argc; ++i) {
        if (strcmp(argv[i], "--yt") == 0 && i + 1 < argc) yt = argv[++i];
        else if (strcmp(argv[i], "--x") == 0 && i + 1 < argc) xurl = argv[++i];
    }
    if (!yt && !xurl) {
        fprintf(stderr, "mcb stream: pass --yt <rtmp_url> and/or --x <rtmp_url>\n");
        return 2;
    }
    char mp4[PATH_MAX], rel[512];
    fmt(rel, sizeof rel, "runs/%s/eval/java_verify/replay.mp4", run_id);
    mcb_var_path(mp4, sizeof mp4, rel);
    if (!is_regular(mp4)) {
        fprintf(stderr, "mcb stream: missing %s (generate via `mcb replay %s --video`)\n", mp4, run_id);
        return 1;
    }
    char tee_arg[1024];
    if (yt && xurl) fmt(tee_arg, sizeof tee_arg, "[f=flv]%s|[f=flv]%s", yt, xurl);
    else fmt(tee_arg, sizeof tee_arg, "[f=flv]%s", yt ? yt : xurl);

    char *fargv[] = {
        "ffmpeg", "-re", "-stream_loop", "-1", "-i", mp4,
        "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2",
        "-c:v", "libx264", "-preset", "veryfast", "-b:v", "4500k", "-maxrate", "4500k",
        "-bufsize", "9000k", "-pix_fmt", "yuv420p", "-g", "60",
        "-f", "tee", "-map", "0:v", tee_arg, NULL
    };
    return run_argv(fargv, NULL, false);
}

/* Classify a transcript.jsonl line into a Gantt activity bucket. */
static const char *classify_event(const char *line)
{
    if (strstr(line, "subagent") || strstr(line, "invoke_subagent") || strstr(line, "\"Agent\"")) return "subagent";
    if (strstr(line, "nvcc") || strstr(line, "make ") || strstr(line, "libpolicy.so") || strstr(line, "gcc")) return "build";
    if (strstr(line, "train") || strstr(line, "dagger") || strstr(line, "ppo") || strstr(line, "epoch") || strstr(line, "rollout")) return "train";
    if (strstr(line, "mcbench_eval") || strstr(line, "eval") || strstr(line, "benchmark")) return "eval";
    if (strstr(line, "edit_file") || strstr(line, "write_file") || strstr(line, "\"Edit\"") || strstr(line, "\"Write\"")) return "code";
    return "explore";
}

int v_export(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "usage: mcb export <run_id> [--out FILE.json]\n");
        return 2;
    }
    const char *run_id = argv[1];
    const char *out_path = NULL;
    for (int i = 2; i < argc; ++i) {
        if (strcmp(argv[i], "--out") == 0 && i + 1 < argc) out_path = argv[++i];
    }

    char rd[PATH_MAX], mp[PATH_MAX], ep[PATH_MAX], ap[PATH_MAX], tr[PATH_MAX], rel[512];
    fmt(rel, sizeof rel, "runs/%s", run_id);
    mcb_var_path(rd, sizeof rd, rel);
    if (!is_dir(rd)) { fprintf(stderr, "mcb export: run not found: %s\n", rd); return 1; }

    fmt(mp, sizeof mp, "%s/meta.json", rd);
    fmt(ep, sizeof ep, "%s/eval/eval.json", rd);
    if (!is_regular(ep)) fmt(ep, sizeof ep, "%s/host_eval/eval.json", rd);
    fmt(ap, sizeof ap, "%s/audit.json", rd);
    fmt(tr, sizeof tr, "%s/transcript.jsonl", rd);

    char *mj = read_file_all(mp, NULL);
    char *ej = read_file_all(ep, NULL);
    char *aj = read_file_all(ap, NULL);

    /* Stream transcript.jsonl into 24 equal progress buckets for Gantt lane export. */
    long total_lines = 0;
    FILE *tfp = fopen(tr, "rb");
    if (tfp) {
        char *line = NULL; size_t cap = 0;
        while (getline(&line, &cap, tfp) > 0) total_lines++;
        free(line);
        fclose(tfp);
    }

    const int NBUCK = 24;
    const char *bucket_cat[24];
    long bucket_counts[24][6];
    memset(bucket_counts, 0, sizeof bucket_counts);
    static const char *CATS[6] = {"explore", "code", "build", "train", "eval", "subagent"};

    if (total_lines > 0 && (tfp = fopen(tr, "rb")) != NULL) {
        char *line = NULL; size_t cap = 0;
        long idx = 0;
        while (getline(&line, &cap, tfp) > 0) {
            int b = (int)((idx * NBUCK) / total_lines);
            if (b >= NBUCK) b = NBUCK - 1;
            const char *c = classify_event(line);
            for (int k = 0; k < 6; ++k) {
                if (strcmp(c, CATS[k]) == 0) { bucket_counts[b][k]++; break; }
            }
            idx++;
        }
        free(line);
        fclose(tfp);
    }
    for (int b = 0; b < NBUCK; ++b) {
        int best = 0;
        for (int k = 1; k < 6; ++k) if (bucket_counts[b][k] > bucket_counts[b][best]) best = k;
        bucket_cat[b] = CATS[best];
    }

    FILE *out = stdout;
    if (out_path) {
        out = fopen(out_path, "wb");
        if (!out) { fprintf(stderr, "mcb export: cannot open %s\n", out_path); return 1; }
    }

    char harness[32] = "", model[128] = "", effort[32] = "", verdict[32] = "pending";
    parse_jstr(mj, "harness", harness, sizeof harness);
    parse_jstr(mj, "model", model, sizeof model);
    parse_jstr(mj, "effort", effort, sizeof effort);
    if (aj) parse_jstr(aj, "verdict", verdict, sizeof verdict);
    double wall_s = parse_jnum(mj, "wall_s", 0.0);
    double budget_s = parse_jnum(mj, "budget_sec", 0.0);
    if (budget_s <= 0.0) budget_s = parse_jnum(mj, "budget_min", 720.0) * 60.0;

    fprintf(out, "{\n");
    fprintf(out, "  \"run_id\": "); json_write_escaped(out, run_id); fprintf(out, ",\n");
    fprintf(out, "  \"hardware_sku\": "); json_write_escaped(out, MCB_HARDWARE_SKU); fprintf(out, ",\n");
    fprintf(out, "  \"harness\": "); json_write_escaped(out, harness); fprintf(out, ",\n");
    fprintf(out, "  \"model\": "); json_write_escaped(out, model); fprintf(out, ",\n");
    fprintf(out, "  \"effort\": "); json_write_escaped(out, effort); fprintf(out, ",\n");
    fprintf(out, "  \"verdict\": "); json_write_escaped(out, verdict); fprintf(out, ",\n");
    fprintf(out, "  \"wall_s\": %.0f,\n", wall_s);
    fprintf(out, "  \"budget_sec\": %.0f,\n", budget_s);
    fprintf(out, "  \"transcript_events\": %ld,\n", total_lines);
    fprintf(out, "  \"eval\": %s,\n", ej ? ej : "null");
    fprintf(out, "  \"gantt\": [\n");
    double dur_h = (wall_s > 0 ? wall_s : budget_s) / 3600.0;
    for (int b = 0; b < NBUCK; ++b) {
        double s_h = dur_h * (double)b / (double)NBUCK;
        double e_h = dur_h * (double)(b + 1) / (double)NBUCK;
        fprintf(out, "    {\"lane\": \"%s\", \"start_h\": %.3f, \"end_h\": %.3f}%s\n",
                bucket_cat[b], s_h, e_h, (b + 1 < NBUCK) ? "," : "");
    }
    fprintf(out, "  ]\n");
    fprintf(out, "}\n");

    if (out_path) {
        fclose(out);
        printf("[mcb export] wrote %s (events=%ld)\n", out_path, total_lines);
    }
    free(mj); free(ej); free(aj);
    return 0;
}
