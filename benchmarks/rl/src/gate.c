/* gate.c: model onboarding gate (roster list, 60s Docker preflight, and free-host tune bakeoff). */
#include "mcb.h"

#include <time.h>
#include <unistd.h>

static int gate_list(void)
{
    size_t n = 0;
    const struct model_preset *ps = mcb_presets(&n);
    printf("%-16s %-8s %-34s %-11s %-10s %-8s\n", "SLUG", "HARNESS", "MODEL", "EFFORT", "ROUTE", "GATE");
    for (size_t i = 0; i < n; ++i) {
        char gp[PATH_MAX], rel[128];
        fmt(rel, sizeof rel, "gates/%s.json", ps[i].slug);
        mcb_var_path(gp, sizeof gp, rel);
        const char *gstat = "untested";
        char *gj = read_file_all(gp, NULL);
        if (gj) {
            gstat = strstr(gj, "\"pass\": true") ? "PASS" : "FAIL";
            free(gj);
        }
        const char *route = *ps[i].base_url ? "anthropic" : "native";
        if (*ps[i].base_url && strstr(ps[i].base_url, "openrouter")) route = "openrouter";
        printf("%-16.16s %-8.8s %-34.34s %-11.11s %-10.10s %-8s\n",
               ps[i].slug, ps[i].harness, ps[i].model, ps[i].effort, route, gstat);
    }
    return 0;
}

static int gate_preflight(const char *slug)
{
    const struct model_preset *p = mcb_find_preset(slug);
    if (!p) {
        fprintf(stderr, "mcb gate preflight: unknown slug '%s' (run `mcb gate list`)\n", slug);
        return 2;
    }

    char gdir[PATH_MAX], work[PATH_MAX], ws[PATH_MAX], ct_home[PATH_MAX], shim[PATH_MAX];
    char tr_p[PATH_MAX], err_p[PATH_MAX], receipt_p[PATH_MAX], rel[128];
    mcb_var_path(gdir, sizeof gdir, "gates");
    mkdir_p(gdir);
    fmt(work, sizeof work, "/tmp/mcb_gate_%s_%d", slug, (int)getpid());
    rm_rf(work);
    fmt(ws, sizeof ws, "%s/workspace", work);
    fmt(ct_home, sizeof ct_home, "%s/container_home", work);
    fmt(shim, sizeof shim, "%s/bin_shim", work);
    mkdir_p(ws);
    mkdir_p(ct_home);
    mkdir_p(shim);

    /* Minimal clean workspace with empty read-only mount points matching mcb run. */
    char sub[PATH_MAX];
    const char *dirs[] = {"engine", "docs", "out/assets", "out/native/gui",
                          "out/java/render/forest-fast", "out/java/render/hud_mixed"};
    for (size_t i = 0; i < sizeof dirs / sizeof dirs[0]; ++i) {
        fmt(sub, sizeof sub, "%s/%s", ws, dirs[i]);
        mkdir_p(sub);
    }

    fmt(tr_p, sizeof tr_p, "%s/transcript.jsonl", work);
    fmt(err_p, sizeof err_p, "%s/stderr.log", work);

    char ct_name[128];
    fmt(ct_name, sizeof ct_name, "mcb-gate-%s-%d", slug, (int)getpid());
    const char *prompt =
        "Run one shell command to write the text GATE_TOOL_OK into preflight.ok in the current directory, "
        "verify it exists, and reply with GATE_OK.";

    long t0 = (long)time(NULL);
    int rc = mcb_run_docker_prompt(p, ws, ct_home, shim, ct_name, prompt, tr_p, err_p, 120);
    long wall_s = (long)time(NULL) - t0;

    char ok_file[PATH_MAX];
    fmt(ok_file, sizeof ok_file, "%s/preflight.ok", ws);
    bool tool_ok = false;
    char *ok_txt = read_file_all(ok_file, NULL);
    if (ok_txt) {
        tool_ok = (strstr(ok_txt, "GATE_TOOL_OK") != NULL);
        free(ok_txt);
    }

    size_t tr_len = 0;
    char *tr_txt = read_file_all(tr_p, &tr_len);
    bool has_reply = tr_txt && (strstr(tr_txt, "GATE_OK") != NULL || tr_len > 100);
    bool has_thinking = tr_txt && (
        strstr(tr_txt, "\"thinking\"") != NULL ||
        strstr(tr_txt, "reasoning") != NULL ||
        strstr(tr_txt, "thought") != NULL
    );
    bool leak = tr_txt && (
        strstr(tr_txt, "sk-ant-oat") != NULL ||
        strstr(tr_txt, "/home/infatoshi") != NULL ||
        strstr(tr_txt, "banks/eval") != NULL
    );
    free(tr_txt);

    bool pass = (rc == 0 && tool_ok && has_reply && !leak);

    char ts[64];
    now_iso8601(ts, sizeof ts);
    fmt(rel, sizeof rel, "gates/%s.json", slug);
    mcb_var_path(receipt_p, sizeof receipt_p, rel);
    FILE *fp = fopen(receipt_p, "wb");
    if (fp) {
        fprintf(fp, "{\n");
        fprintf(fp, "  \"slug\": "); json_write_escaped(fp, p->slug); fprintf(fp, ",\n");
        fprintf(fp, "  \"harness\": "); json_write_escaped(fp, p->harness); fprintf(fp, ",\n");
        fprintf(fp, "  \"model\": "); json_write_escaped(fp, p->model); fprintf(fp, ",\n");
        fprintf(fp, "  \"effort\": "); json_write_escaped(fp, p->effort); fprintf(fp, ",\n");
        fprintf(fp, "  \"base_url\": "); json_write_escaped(fp, p->base_url); fprintf(fp, ",\n");
        fprintf(fp, "  \"checked_at\": "); json_write_escaped(fp, ts); fprintf(fp, ",\n");
        fprintf(fp, "  \"wall_s\": %ld,\n", wall_s);
        fprintf(fp, "  \"rc\": %d,\n", rc);
        fprintf(fp, "  \"tool_ok\": %s,\n", tool_ok ? "true" : "false");
        fprintf(fp, "  \"thinking_seen\": %s,\n", has_thinking ? "true" : "false");
        fprintf(fp, "  \"leak\": %s,\n", leak ? "true" : "false");
        fprintf(fp, "  \"pass\": %s\n", pass ? "true" : "false");
        fprintf(fp, "}\n");
        fclose(fp);
    }

    if (!pass) {
        char *ebuf = read_file_all(err_p, NULL);
        if (ebuf && *ebuf) fprintf(stderr, "[mcb gate] stderr:\n%.800s\n", ebuf);
        free(ebuf);
    }
    rm_rf(work);

    printf("[mcb gate preflight] slug=%s pass=%s rc=%d wall_s=%lds tool_ok=%d thinking=%d leak=%d receipt=%s\n",
           slug, pass ? "PASS" : "FAIL", rc, wall_s, tool_ok ? 1 : 0, has_thinking ? 1 : 0, leak ? 1 : 0, receipt_p);
    return pass ? 0 : 1;
}

static int gate_tune(int argc, char **argv)
{
    const char *slugs[8];
    int n_slugs = 0;
    int budget_sec = 20 * 60;
    int episodes = 8;
    int ticks = 6000;

    for (int i = 0; i < argc; ++i) {
        if (strcmp(argv[i], "--budget") == 0 && i + 1 < argc) {
            budget_sec = parse_duration_sec(argv[++i]);
        } else if (strcmp(argv[i], "--episodes") == 0 && i + 1 < argc) {
            episodes = atoi(argv[++i]);
        } else if (strcmp(argv[i], "--ticks") == 0 && i + 1 < argc) {
            ticks = atoi(argv[++i]);
        } else if (argv[i][0] != '-' && n_slugs < 8) {
            slugs[n_slugs++] = argv[i];
        } else {
            fprintf(stderr, "mcb gate tune: unknown arg %s\n", argv[i]);
            return 2;
        }
    }
    if (n_slugs < 2) {
        fprintf(stderr, "usage: mcb gate tune <slugA> <slugB> [...] [--budget 20m] [--episodes 8] [--ticks 6000]\n");
        return 2;
    }

    char ts[32];
    now_compact(ts, sizeof ts);
    char rids[8][128];
    for (int i = 0; i < n_slugs; ++i) {
        const struct model_preset *p = mcb_find_preset(slugs[i]);
        if (!p) { fprintf(stderr, "mcb gate tune: unknown slug '%s'\n", slugs[i]); return 2; }
        fmt(rids[i], sizeof rids[i], "tune_%s_%s", ts, p->slug);
        printf("[mcb gate tune] === (%d/%d) %s (%s / %s / %s, %ds) ===\n",
               i + 1, n_slugs, p->slug, p->harness, p->model, p->effort, budget_sec);
        mcb_run_preset(p, budget_sec, episodes, ticks, rids[i], true, true);
    }

    printf("\n=== TUNE SUMMARY (budget=%ds, eval=%dx%d) ===\n", budget_sec, episodes, ticks);
    printf("%-16s %-10s %-8s %-8s %-8s\n", "SLUG", "WALL_S", "UTIL_%", "MEAN_0D", "VERDICT");
    for (int i = 0; i < n_slugs; ++i) {
        char rd[PATH_MAX], mp[PATH_MAX], ep[PATH_MAX], ap[PATH_MAX], rel[256];
        fmt(rel, sizeof rel, "runs/%s", rids[i]);
        mcb_var_path(rd, sizeof rd, rel);
        fmt(mp, sizeof mp, "%s/meta.json", rd);
        fmt(ep, sizeof ep, "%s/eval/eval.json", rd);
        fmt(ap, sizeof ap, "%s/audit.json", rd);
        char *mj = read_file_all(mp, NULL), *ej = read_file_all(ep, NULL), *aj = read_file_all(ap, NULL);
        long wall = 0;
        double mean = -1.0;
        const char *verd = "pending";
        if (mj) { const char *w = strstr(mj, "\"wall_s\":"); if (w) wall = strtol(w + 9, NULL, 10); }
        if (ej) { const char *m = strstr(ej, "\"mean_stage_0d\":"); if (m) mean = strtod(m + 16, NULL); }
        if (aj) {
            if (strstr(aj, "\"verdict\": \"clean\"")) verd = "clean";
            else if (strstr(aj, "\"verdict\": \"flagged\"")) verd = "flagged";
            else if (strstr(aj, "\"verdict\": \"failed\"")) verd = "failed";
        }
        double util = budget_sec > 0 ? (100.0 * (double)wall / (double)budget_sec) : 0.0;
        printf("%-16.16s %-10ld %-7.1f%% %-8.4f %-8s\n", slugs[i], wall, util, mean >= 0 ? mean : 0.0, verd);
        free(mj); free(ej); free(aj);
    }
    return 0;
}

int v_gate(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "usage: mcb gate <list | preflight SLUG | tune SLUG_A SLUG_B [--budget 20m]>\n");
        return 2;
    }
    if (strcmp(argv[1], "list") == 0) return gate_list();
    if (strcmp(argv[1], "preflight") == 0) {
        if (argc < 3) { fprintf(stderr, "usage: mcb gate preflight <slug>\n"); return 2; }
        return gate_preflight(argv[2]);
    }
    if (strcmp(argv[1], "tune") == 0) return gate_tune(argc - 2, argv + 2);
    fprintf(stderr, "mcb gate: unknown subcommand '%s'\n", argv[1]);
    return 2;
}
