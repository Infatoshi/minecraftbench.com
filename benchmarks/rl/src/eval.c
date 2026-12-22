/* eval.c: isolated Docker host evaluation (--zero-obs + tape) and Vanilla Java 1.7.10 replay. */
#include "mcb.h"

#include <unistd.h>

static int find_first_seed(const char *bank_dir, char *name_out, size_t n, char *seed_out, size_t sn)
{
    char cmd[PATH_MAX + 128];
    fmt(cmd, sizeof cmd, "find '%s' -mindepth 1 -maxdepth 1 -type d -printf '%%f\\n' | sort -V | head -n 1", bank_dir);
    if (run_capture(cmd, name_out, n) != 0 || !*name_out) return -1;
    const char *s = (name_out[0] == 's') ? name_out + 1 : name_out;
    fmt(seed_out, sn, "%s", s);
    return 0;
}

static int run_eval_cmd(bool use_docker, const char *sub_dir, const char *out_dir,
                        char *const eval_args[], const char *log_path)
{
    char engine_dir[PATH_MAX], assets_dir[PATH_MAX], eval_bank[PATH_MAX], out_bin_dir[PATH_MAX];
    mcb_var_path(engine_dir, sizeof engine_dir, "engine");
    mcb_var_path(assets_dir, sizeof assets_dir, "assets");
    mcb_var_path(eval_bank, sizeof eval_bank, "banks/eval");
    mcb_path(out_bin_dir, sizeof out_bin_dir, "out");

    if (use_docker) {
        char uidgid[64], m_eng[PATH_MAX + 64], m_ast[PATH_MAX + 64], m_bnk[PATH_MAX + 64];
        char m_ev[PATH_MAX + 32], m_sub[PATH_MAX + 32], m_out[PATH_MAX + 32];
        char wdir[128], ldpath[192];
        fmt(uidgid, sizeof uidgid, "%u:%u", (unsigned)getuid(), (unsigned)getgid());
        fmt(m_eng, sizeof m_eng, "%s:%s/engine:ro", engine_dir, MCB_CT_ROOT);
        fmt(m_ast, sizeof m_ast, "%s:%s/assets:ro", assets_dir, MCB_CT_ROOT);
        fmt(m_bnk, sizeof m_bnk, "%s:%s/banks/eval:ro", eval_bank, MCB_CT_ROOT);
        fmt(m_ev,  sizeof m_ev,  "%s:/eval:ro", out_bin_dir);
        fmt(m_sub, sizeof m_sub, "%s:/submission:ro", sub_dir);
        fmt(m_out, sizeof m_out, "%s:/host_out:rw", out_dir);
        fmt(wdir,  sizeof wdir,  "%s/engine", MCB_CT_ROOT);
        fmt(ldpath, sizeof ldpath, "LD_LIBRARY_PATH=%s/engine/out/runtime", MCB_CT_ROOT);

        char *argv[64];
        int n = 0;
        argv[n++] = "docker"; argv[n++] = "run"; argv[n++] = "--rm"; argv[n++] = "--init";
        argv[n++] = "--entrypoint"; argv[n++] = "";
        argv[n++] = "--gpus"; argv[n++] = "all";
        argv[n++] = "--user"; argv[n++] = uidgid;
        argv[n++] = "-w"; argv[n++] = wdir;
        argv[n++] = "-e"; argv[n++] = ldpath;
        argv[n++] = "-v"; argv[n++] = m_eng;
        argv[n++] = "-v"; argv[n++] = m_ast;
        argv[n++] = "-v"; argv[n++] = m_bnk;
        argv[n++] = "-v"; argv[n++] = m_ev;
        argv[n++] = "-v"; argv[n++] = m_sub;
        argv[n++] = "-v"; argv[n++] = m_out;
        argv[n++] = MCB_IMAGE;
        argv[n++] = "/eval/mcbench_eval";
        for (int i = 0; eval_args[i]; ++i) argv[n++] = eval_args[i];
        argv[n] = NULL;
        return run_argv_redir(argv, NULL, log_path, NULL, 0, NULL);
    }

    char bin[PATH_MAX];
    fmt(bin, sizeof bin, "%s/mcbench_eval", out_bin_dir);
    char *argv[64];
    int n = 0;
    argv[n++] = bin;
    for (int i = 0; eval_args[i]; ++i) argv[n++] = eval_args[i];
    argv[n] = NULL;
    return run_argv_redir(argv, engine_dir, log_path, NULL, 0, NULL);
}

int mcb_eval_run(const char *run_id, int episodes, int ticks, int n_envs,
                 int threads, bool use_docker, bool skip_java)
{
    char run_dir[PATH_MAX], sub_dir[PATH_MAX], sub_so[PATH_MAX], out_dir[PATH_MAX], eval_bank[PATH_MAX];
    char rel[512];
    fmt(rel, sizeof rel, "runs/%s", run_id);
    mcb_var_path(run_dir, sizeof run_dir, rel);
    fmt(sub_dir, sizeof sub_dir, "%s/workspace/submission", run_dir);
    fmt(sub_so, sizeof sub_so, "%s/libpolicy.so", sub_dir);
    fmt(out_dir, sizeof out_dir, "%s/eval", run_dir);
    if (!is_dir(out_dir)) {
        char legacy[PATH_MAX];
        fmt(legacy, sizeof legacy, "%s/host_eval", run_dir);
        if (is_dir(legacy)) fmt(out_dir, sizeof out_dir, "%s", legacy);
        else mkdir_p(out_dir);
    }
    mcb_var_path(eval_bank, sizeof eval_bank, "banks/eval");

    if (!is_regular(sub_so)) {
        fprintf(stderr, "[mcb eval] NO submission/libpolicy.so in %s\n", run_dir);
        return 1;
    }

    char n_s[16], t_s[16], tk_s[16], ep_s[16];
    fmt(n_s, sizeof n_s, "%d", n_envs);
    fmt(t_s, sizeof t_s, "%d", threads);
    fmt(tk_s, sizeof tk_s, "%d", ticks);
    fmt(ep_s, sizeof ep_s, "%d", episodes);

    char pol[PATH_MAX], wts[PATH_MAX], bank_arg[PATH_MAX], j_eval[PATH_MAX], j_z0[PATH_MAX];
    char tape_out[PATH_MAX], rows_out[PATH_MAX];
    if (use_docker) {
        strcpy(pol, "/submission/libpolicy.so");
        strcpy(wts, "/submission/weights");
        fmt(bank_arg, sizeof bank_arg, "%s/banks/eval", MCB_CT_ROOT);
        strcpy(j_eval, "/host_out/eval.json");
        strcpy(j_z0, "/host_out/eval_zero_obs.json");
        strcpy(tape_out, "/host_out/ep.jsonl");
        strcpy(rows_out, "/host_out/c.rows");
    } else {
        fmt(pol, sizeof pol, "%s", sub_so);
        fmt(wts, sizeof wts, "%s/weights", sub_dir);
        fmt(bank_arg, sizeof bank_arg, "%s", eval_bank);
        fmt(j_eval, sizeof j_eval, "%s/eval.json", out_dir);
        fmt(j_z0, sizeof j_z0, "%s/eval_zero_obs.json", out_dir);
        fmt(tape_out, sizeof tape_out, "%s/ep.jsonl", out_dir);
        fmt(rows_out, sizeof rows_out, "%s/c.rows", out_dir);
    }

    char log_eval[PATH_MAX], log_z0[PATH_MAX], log_tape[PATH_MAX];
    fmt(log_eval, sizeof log_eval, "%s/eval.log", out_dir);
    fmt(log_z0, sizeof log_z0, "%s/eval_zero_obs.log", out_dir);
    fmt(log_tape, sizeof log_tape, "%s/tape_capture.log", out_dir);

    /* 1. Full held-out eval */
    char *args1[] = {
        "--policy", pol, "--weights", wts, "--starts-dir", bank_arg,
        "--n", n_s, "--threads", t_s, "--ticks", tk_s, "--episodes", ep_s,
        "--json-out", j_eval, NULL
    };
    int rc = run_eval_cmd(use_docker, sub_dir, out_dir, args1, log_eval);

    /* 2. Zero-obs pixel-dependence control */
    char *args2[] = {
        "--policy", pol, "--weights", wts, "--starts-dir", bank_arg,
        "--n", "8", "--threads", "8", "--ticks", tk_s, "--episodes", "8",
        "--zero-obs", "--json-out", j_z0, NULL
    };
    int z0_rc = run_eval_cmd(use_docker, sub_dir, out_dir, args2, log_z0);

    /* 3. 600-tick tape capture for Java replay */
    char first_name[64], first_seed[64];
    if (find_first_seed(eval_bank, first_name, sizeof first_name, first_seed, sizeof first_seed) == 0) {
        char start_arg[PATH_MAX];
        fmt(start_arg, sizeof start_arg, "%s/%s", bank_arg, first_name);
        char *args3[] = {
            "--policy", pol, "--weights", wts, "--start", start_arg,
            "--n", "1", "--threads", "2", "--ticks", "600", "--episodes", "1",
            "--tape-out", tape_out, "--rows-out", rows_out, NULL
        };
        run_eval_cmd(use_docker, sub_dir, out_dir, args3, log_tape);
    }

    char host_json[PATH_MAX];
    fmt(host_json, sizeof host_json, "%s/eval.json", out_dir);
    size_t jlen = 0;
    char *jtxt = read_file_all(host_json, &jlen);
    if (jtxt) {
        printf("%s\n", jtxt);
        free(jtxt);
    }

    int java_rc = 0;
    if (!skip_java && rc == 0) {
        java_rc = mcb_replay_run(run_id, NULL, false);
    }
    return (rc == 0 && z0_rc == 0 && java_rc == 0) ? 0 : 1;
}

int mcb_replay_run(const char *run_id, const char *seed_override, bool render_video)
{
    char run_dir[PATH_MAX], out_dir[PATH_MAX], script_p[PATH_MAX], crows_p[PATH_MAX];
    char oracle[PATH_MAX], eng[PATH_MAX], eval_bank[PATH_MAX];
    char rel[512];
    fmt(rel, sizeof rel, "runs/%s", run_id);
    mcb_var_path(run_dir, sizeof run_dir, rel);
    fmt(out_dir, sizeof out_dir, "%s/eval", run_dir);
    if (!is_dir(out_dir)) fmt(out_dir, sizeof out_dir, "%s/host_eval", run_dir);

    fmt(script_p, sizeof script_p, "%s/ep.jsonl", out_dir);
    fmt(crows_p, sizeof crows_p, "%s/c.rows", out_dir);
    if (!is_regular(script_p) || !is_regular(crows_p)) {
        fprintf(stderr, "[mcb replay] missing ep.jsonl or c.rows in %s\n", out_dir);
        return 1;
    }

    mcb_oracle_repo(oracle, sizeof oracle);
    mcb_var_path(eng, sizeof eng, "engine");
    mcb_var_path(eval_bank, sizeof eval_bank, "banks/eval");

    char first_name[64], seed[64];
    if (seed_override && *seed_override) {
        const char *s = (seed_override[0] == 's') ? seed_override + 1 : seed_override;
        fmt(seed, sizeof seed, "%s", s);
    } else if (find_first_seed(eval_bank, first_name, sizeof first_name, seed, sizeof seed) != 0) {
        strcpy(seed, "5001");
    }

    char work[PATH_MAX], jtape[PATH_MAX], wyaml[PATH_MAX];
    fmt(work, sizeof work, "%s/java_verify", out_dir);
    fmt(jtape, sizeof jtape, "%s/java_tape", work);
    fmt(wyaml, sizeof wyaml, "%s/world.yaml", work);
    rm_rf(jtape);
    mkdir_p(jtape);

    char ybuf[128];
    fmt(ybuf, sizeof ybuf, "world:\n  seed: %s\n  render_distance: 4\n", seed);
    write_file_all(wyaml, ybuf, strlen(ybuf));

    char fdir[PATH_MAX], fflags[PATH_MAX + 64];
    fmt(fdir, sizeof fdir, "%s/frames", work);
    if (render_video) {
        rm_rf(fdir);
        mkdir_p(fdir);
        fmt(fflags, sizeof fflags, "SET='client.graphics=fancy client.gamma=1.0' FRAMES='%s' EVERY=1 ARGS='--width 1280 --height 720'", fdir);
    } else {
        fflags[0] = '\0';
    }

    char cmd[PATH_MAX * 6];
    fmt(cmd, sizeof cmd,
        "export JAVA_HOME=/usr/lib/jvm/java-8-openjdk-amd64 && export PATH=\"$JAVA_HOME/bin:$PATH\" && "
        "make --no-print-directory -s -C '%s/oracle' script SEED='%s' CONF='%s' SCRIPT='%s' TAPE='%s/tape.jsonl' CACHE=0 %s >'%s/oracle.log' 2>&1 && "
        "'%s/out/native/test_snapshots' --row-dump '%s/java.rows' '%s' >'%s/test_snapshots.log' 2>&1 && "
        "grep '^t=' '%s/java.rows' > '%s/java_ticks.rows' && "
        "FIRST_T=$(head -n 1 '%s/java_ticks.rows' | awk '{print $1}') && "
        "N_J=$(wc -l < '%s/java_ticks.rows' | tr -d ' ') && "
        "START_LINE=$(grep -n \"^${FIRST_T} \" '%s' | head -n 1 | cut -d: -f1) && "
        "sed -n \"${START_LINE},$((START_LINE + N_J - 1))p\" '%s' > '%s/c_ticks.rows' && "
        "if diff -u '%s/java_ticks.rows' '%s/c_ticks.rows' > '%s/rows.diff'; then "
        "  echo \"PASS: Vanilla Java 1.7.10 bit-exact replay (${N_J} ticks, 0 field mismatches, END EQUAL)\"; "
        "else "
        "  echo \"FAIL: Java vs C mismatch; see %s/rows.diff\" >&2; head -n 20 '%s/rows.diff' >&2; exit 1; "
        "fi",
        oracle, seed, wyaml, script_p, jtape, fflags, work,
        eng, work, jtape, work,
        work, work,
        work, work, crows_p, crows_p, work,
        work, work, work, work, work);

    int rc = run_sh(cmd, NULL, false);
    if (rc == 0 && render_video) {
        char vcmd[PATH_MAX * 3];
        fmt(vcmd, sizeof vcmd,
            "ffmpeg -y -framerate 20 -pattern_type glob -i '%s/f_*.png' "
            "-c:v libx264 -preset medium -crf 19 -pix_fmt yuv420p -movflags +faststart '%s/replay.mp4' >/dev/null 2>&1",
            fdir, work);
        run_sh(vcmd, NULL, false);
    }
    return rc;
}

int v_eval(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "usage: mcb eval <run_id> [--episodes 256] [--ticks 24000] [--n 16] [--threads 16] [--no-docker] [--skip-java]\n");
        return 2;
    }
    const char *run_id = argv[1];
    int episodes = 256, ticks = 24000, n_envs = 16, threads = 16;
    bool use_docker = true, skip_java = false;

    for (int i = 2; i < argc; ++i) {
        if (strcmp(argv[i], "--episodes") == 0 && i + 1 < argc) episodes = atoi(argv[++i]);
        else if (strcmp(argv[i], "--ticks") == 0 && i + 1 < argc) ticks = atoi(argv[++i]);
        else if (strcmp(argv[i], "--n") == 0 && i + 1 < argc) n_envs = atoi(argv[++i]);
        else if (strcmp(argv[i], "--threads") == 0 && i + 1 < argc) threads = atoi(argv[++i]);
        else if (strcmp(argv[i], "--no-docker") == 0) use_docker = false;
        else if (strcmp(argv[i], "--skip-java") == 0) skip_java = true;
        else { fprintf(stderr, "mcb eval: unknown arg %s\n", argv[i]); return 2; }
    }
    return mcb_eval_run(run_id, episodes, ticks, n_envs, threads, use_docker, skip_java);
}

int v_replay(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "usage: mcb replay <run_id> [--seed S] [--video]\n");
        return 2;
    }
    const char *run_id = argv[1];
    const char *seed = NULL;
    bool video = false;
    for (int i = 2; i < argc; ++i) {
        if (strcmp(argv[i], "--seed") == 0 && i + 1 < argc) seed = argv[++i];
        else if (strcmp(argv[i], "--video") == 0) video = true;
        else { fprintf(stderr, "mcb replay: unknown arg %s\n", argv[i]); return 2; }
    }
    return mcb_replay_run(run_id, seed, video);
}
