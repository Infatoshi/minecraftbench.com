/* seeds.c: parallel fresh-spawn (t=0) Minecraft 1.7.10 seed bank generator. */
#include "mcb.h"

#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static int gen_one_seed(const char *oracle, const char *out_dir, const char *script_path, int seed)
{
    char dst[PATH_MAX], man[PATH_MAX], tape[PATH_MAX];
    fmt(dst, sizeof dst, "%s/s%d", out_dir, seed);
    fmt(man, sizeof man, "%s/manifest.json", dst);
    fmt(tape, sizeof tape, "%s/tape.jsonl", dst);
    if (is_regular(man) && is_regular(tape)) {
        printf("[mcb seeds] cached s%d\n", seed);
        return 0;
    }

    char work[PATH_MAX], yaml[PATH_MAX], logp[PATH_MAX];
    fmt(work, sizeof work, "/tmp/mcb_seed_%d_%d", seed, (int)getpid());
    rm_rf(work);
    rm_rf(dst);
    mkdir_p(work);
    mkdir_p(dst);

    fmt(yaml, sizeof yaml, "%s/world.yaml", work);
    char ybuf[128];
    fmt(ybuf, sizeof ybuf, "world:\n  seed: %d\n  render_distance: 4\n", seed);
    if (write_file_all(yaml, ybuf, strlen(ybuf)) != 0) return 1;

    fmt(logp, sizeof logp, "%s/oracle.log", work);
    char cmd[PATH_MAX * 4];
    fmt(cmd, sizeof cmd,
        "export JAVA_HOME=/usr/lib/jvm/java-8-openjdk-amd64 && export PATH=\"$JAVA_HOME/bin:$PATH\" && "
        "make --no-print-directory -s -C '%s/oracle' script "
        "SEED=%d CONF='%s' SCRIPT='%s' TAPE='%s' CACHE=0 >'%s' 2>&1",
        oracle, seed, yaml, script_path, tape, logp);

    int rc = run_sh(cmd, NULL, true);
    if (rc == 0) {
        printf("[mcb seeds] OK s%d\n", seed);
        rm_rf(work);
        return 0;
    }
    fprintf(stderr, "[mcb seeds] FAIL s%d (see %s)\n", seed, logp);
    rm_rf(dst);
    return 1;
}

int v_seeds(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "usage: mcb seeds <dev|eval|showcase> [--start N] [--count N] [--jobs J]\n");
        return 2;
    }
    const char *bank = argv[1];
    int start_seed = 101, count = 64;
    if (strcmp(bank, "dev") == 0) { start_seed = 101; count = 64; }
    else if (strcmp(bank, "eval") == 0) { start_seed = 5001; count = 256; }
    else if (strcmp(bank, "showcase") == 0) { start_seed = 9001; count = 1; }
    else {
        fprintf(stderr, "mcb seeds: bank must be dev, eval, or showcase (got %s)\n", bank);
        return 2;
    }

    int jobs = nproc_count() / 2;
    if (jobs < 1) jobs = 1;
    if (jobs > 8) jobs = 8;

    for (int i = 2; i < argc; ++i) {
        if (strcmp(argv[i], "--start") == 0 && i + 1 < argc) start_seed = atoi(argv[++i]);
        else if (strcmp(argv[i], "--count") == 0 && i + 1 < argc) count = atoi(argv[++i]);
        else if (strcmp(argv[i], "--jobs") == 0 && i + 1 < argc) jobs = atoi(argv[++i]);
        else { fprintf(stderr, "mcb seeds: unknown arg %s\n", argv[i]); return 2; }
    }
    if (count <= 0 || jobs <= 0) {
        fprintf(stderr, "mcb seeds: count and jobs must be positive\n");
        return 2;
    }

    char out_dir[PATH_MAX], oracle[PATH_MAX], script_path[PATH_MAX];
    char rel[64];
    fmt(rel, sizeof rel, "banks/%s", bank);
    mcb_var_path(out_dir, sizeof out_dir, rel);
    mcb_oracle_repo(oracle, sizeof oracle);
    mkdir_p(out_dir);

    fmt(script_path, sizeof script_path, "/tmp/mcb_fresh_snap_%d.jsonl", (int)getpid());
    const char *snap_script = "{\"cmd\":\"run\",\"class\":\"Snapshot\"}\n{\"n\":20,\"act\":{}}\n";
    if (write_file_all(script_path, snap_script, strlen(snap_script)) != 0) return 1;

    time_t t0 = time(NULL);
    pid_t *active = calloc((size_t)jobs, sizeof(pid_t));
    int running = 0, fail = 0;

    for (int i = 0; i < count; ++i) {
        while (running >= jobs) {
            int st = 0;
            pid_t done = wait(&st);
            if (done > 0) {
                running--;
                if (!WIFEXITED(st) || WEXITSTATUS(st) != 0) fail = 1;
            }
        }
        int seed = start_seed + i;
        fflush(stdout);
        fflush(stderr);
        pid_t pid = fork();
        if (pid == 0) {
            _exit(gen_one_seed(oracle, out_dir, script_path, seed));
        } else if (pid > 0) {
            active[running++] = pid;
        } else {
            fail = 1;
        }
    }
    while (running > 0) {
        int st = 0;
        pid_t done = wait(&st);
        if (done > 0) {
            running--;
            if (!WIFEXITED(st) || WEXITSTATUS(st) != 0) fail = 1;
        }
    }
    free(active);
    unlink(script_path);

    if (fail) {
        fprintf(stderr, "mcb seeds: FAIL one or more seeds failed\n");
        return 1;
    }
    char hash[65];
    sha256_dir(out_dir, hash);
    printf("PASS: %d fresh t=0 starts in %s (s%d..s%d, %lds, sha256=%.16s)\n",
           count, out_dir, start_seed, start_seed + count - 1, (long)(time(NULL) - t0), hash);
    return 0;
}
