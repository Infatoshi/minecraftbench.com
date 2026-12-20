/* main.c: mcb — MinecraftBench C11 flywheel CLI front door (mirroring netherite.c). */
#include "mcb.h"

static int v_help(int argc, char **argv);

static const struct verb VERBS[] = {
    {"status", "", "show manifest, Docker image, seed banks, and all run scores",
     "mcb status",
     "Prints checkout root, locked hardware SKU, Docker image digest, dev/eval seed bank counts,\n"
     "var/manifest.json lockfile summary, and a table of every run in var/runs/.",
     v_status},

    {"build", "[--image] [--engine] [--eval] [--template] [--manifest]",
     "container-first build of Docker image, MACROS=0 engine, evaluator, template, and manifest",
     "mcb build",
     "Builds minecraftbench-agent:latest (nvidia/cuda:13.5.1-devel-ubuntu24.04), compiles stripped\n"
     "MACROS=0 libneth.so + test_snapshots + out/mcbench_eval inside that container, assembles\n"
     "var/template/ (with writable buildable csrc/ and 64 dev starts), and writes var/manifest.json.\n"
     "Pass individual flags to rebuild one stage.",
     v_build},

    {"seeds", "<dev|eval|showcase> [--start N] [--count N] [--jobs J]",
     "generate fresh-spawn (t=0) Minecraft 1.7.10 snapshot banks via Java oracle",
     "mcb seeds eval --start 5001 --count 256 --jobs 8",
     "Runs a parallel worker pool calling make -C ~/dev/netherite/oracle script (20 idle join ticks)\n"
     "into var/banks/{dev,eval,showcase}, skipping cached seeds and printing the SHA-256 bank hash.",
     v_seeds},

    {"run", "<neon|opus|gpt|hydrogen> [--budget 24h] [--episodes 256] [--run-id ID] [--skip-java]",
     "run one isolated Docker model session, host-eval, Java replay, and audit",
     "mcb run hydrogen --budget 25m --episodes 16 --run-id calib_h_01",
     "Copies var/template/ into var/runs/RUN_ID/workspace/, mounts var/assets/ read-only directly\n"
     "at /workspace/out/..., prepares an auth-only container_home for the single active CLI,\n"
     "enforces wall-clock timeout + Docker PID-namespace teardown, then runs mcb eval and mcb audit.",
     v_run},

    {"queue", "<queue_id> [neon opus gpt ...] [--budget 12h] [--episodes 256] [--skip-java]",
     "run models sequentially on exclusive GPU, skipping completed runs",
     "mcb queue h100_24h neon opus gpt --budget 24h",
     "Executes each model preset sequentially so every run gets 100% exclusive GPU and CPU.\n"
     "Writes queue.pid, completed.log, and done.marker under var/queues/QUEUE_ID/.",
     v_queue},

    {"eval", "<run_id> [--episodes 256] [--ticks 24000] [--n 16] [--threads 16] [--skip-java]",
     "isolated Docker Layer-0 evaluation + --zero-obs control + 600-tick tape capture",
     "mcb eval anvil_12h_v2_gpt_6_2_xhigh --episodes 32",
     "Drives out/mcbench_eval inside minecraftbench-agent:latest against unmodified MACROS=0\n"
     "libneth.so with neth_rl_raw(1) over var/banks/eval, runs an 8-episode --zero-obs check,\n"
     "captures ep.jsonl + c.rows, and replays on Vanilla Java 1.7.10 unless --skip-java is set.",
     v_eval},

    {"replay", "<run_id> [--seed S] [--video]",
     "verify a taped episode bit-exact on unmodified Vanilla Java 1.7.10 (optional MP4)",
     "mcb replay anvil_12h_v2_gpt_6_2_xhigh --video",
     "Replays var/runs/RUN_ID/eval/ep.jsonl through ~/dev/netherite/oracle, dumps Java rows via\n"
     "test_snapshots, and diffs tick-by-tick against c.rows (0 field mismatches, END EQUAL).\n"
     "With --video, encodes an 854x480 20fps highlight MP4 via ffmpeg.",
     v_replay},

    {"audit", "<run_id> [--verbose]",
     "stream-scan transcript, weights, symbols, and --zero-obs drop into audit.json",
     "mcb audit anvil_12h_v2_gpt_6_2_xhigh --verbose",
     "Streams transcript.jsonl for forbidden host paths and secret tokens, checks submission/weights\n"
     "size (<= 2 GB), scans libpolicy.so dynamic symbols for privileged simulator calls, checks\n"
     "macro_pass / latency_pass / --zero-obs drop, and writes var/runs/RUN_ID/audit.json.",
     v_audit},

    {"cloud", "<up|status|sync|run|pull|down> [args...]",
     "remote GPU host lifecycle (sync/run/pull on any SSH host; up/status/down via provider CLI)",
     "mcb cloud sync ubuntu@1.2.3.4",
     "sync: upgrade NVIDIA driver to 620+ (reboot if needed), rsync source/assets/banks, run remote mcb build;\n"
     "run: invoke mcb remotely; pull: fetch thin run archive and verify SHA-256;\n"
     "up/status/down: optional cloud instance helpers (down refuses teardown without verified pull).",
     v_cloud},

    {"watch", "<run_id | user@host:run_id>",
     "stream live GPU telemetry and transcript.jsonl for a local or remote run",
     "mcb watch ubuntu@1.2.3.4:h100_24h_neon_xhigh",
     "Shows current GPU utilization/VRAM and tails transcript.jsonl locally or over SSH.",
     v_watch},

    {"stream", "<run_id> --yt RTMP_URL [--x RTMP_URL]",
     "off-box 1080p30 RTMP broadcast to YouTube Live and/or X Live",
     "mcb stream h100_24h_neon_xhigh --yt rtmp://a.rtmp.youtube.com/live2/KEY",
     "Loops the Vanilla Java highlight replay.mp4 at 1080p30 via ffmpeg -f tee to YouTube and X\n"
     "from an off-box viewer host with zero interference on the benchmarked GPU.",
     v_stream},

    {"export", "<run_id> [--out FILE.json]",
     "export run metadata, eval scores, and Gantt timeline JSON for minecraftbench.com",
     "mcb export anvil_12h_v2_gpt_6_2_xhigh --out sweeps/gpt.json",
     "Combines meta.json, eval.json, audit.json, and a 24-bucket Gantt lane classification streamed\n"
     "from transcript.jsonl into a single JSON document for the leaderboard website.",
     v_export},

    {"gate", "<list | preflight SLUG | tune SLUG_A SLUG_B [--budget 20m]>",
     "verify model/harness settings via Docker preflight and free-host short bakeoff",
     "mcb gate preflight gpt-persistent",
     "list: prints roster.json with harness, effort, endpoint, and gate status.\n"
     "preflight: runs a 60s isolated Docker check (auth, thinking, tool call, zero leaks) -> var/gates/SLUG.json.\n"
     "tune: runs a sequential short-horizon bakeoff comparing two roster entries on wall-clock util and score.",
     v_gate},

    {"help", "[VERB]", "show this list, or detailed help for one verb",
     "mcb help run", NULL, v_help},
};

static const struct verb *lookup_verb(const char *name)
{
    for (size_t i = 0; i < sizeof VERBS / sizeof VERBS[0]; ++i) {
        if (strcmp(VERBS[i].name, name) == 0) return &VERBS[i];
    }
    return NULL;
}

static void print_verb_help(const struct verb *v)
{
    printf("mcb %s %s\n  %s\n  e.g. %s\n", v->name, v->args, v->what, v->example);
    if (v->help) printf("\n%s\n", v->help);
}

static int v_help(int argc, char **argv)
{
    if (argc > 1) {
        const struct verb *v = lookup_verb(argv[1]);
        if (!v) {
            fprintf(stderr, "mcb: unknown verb '%s'\n", argv[1]);
            return 2;
        }
        print_verb_help(v);
        return 0;
    }
    printf("mcb: MinecraftBench C11 flywheel CLI (%s)\n\n", MCB_HARDWARE_SKU);
    for (size_t i = 0; i < sizeof VERBS / sizeof VERBS[0]; ++i) {
        printf("  %-7s %s\n          e.g. %s\n", VERBS[i].name, VERBS[i].what, VERBS[i].example);
    }
    printf("\nmcb VERB --help for details. Start with `mcb status` or `mcb build`.\n");
    return 0;
}

int main(int argc, char **argv)
{
    if (argc < 2 || strcmp(argv[1], "-h") == 0 || strcmp(argv[1], "--help") == 0) {
        return v_help(1, argv);
    }
    const struct verb *v = lookup_verb(argv[1]);
    if (!v) {
        fprintf(stderr, "mcb: unknown verb '%s' (run `mcb help`)\n", argv[1]);
        return 2;
    }
    if (v->run == v_help) return v_help(argc - 1, argv + 1);
    if (wants_help(argc - 1, argv + 1)) {
        print_verb_help(v);
        return 0;
    }
    if (mcb_find_root() != 0) return 1;
    return v->run(argc - 1, argv + 1);
}
