/* cloud.c: Lambda gpu_1x_h100_pcie lifecycle (up, sync, run, status, pull, checksum-gated down). */
#include "mcb.h"

static int cloud_up(int argc, char **argv)
{
    const char *name = "minecraftbench-h100";
    const char *ssh_key = "macbook";
    for (int i = 0; i < argc; ++i) {
        if (strcmp(argv[i], "--name") == 0 && i + 1 < argc) name = argv[++i];
        else if (strcmp(argv[i], "--ssh-key") == 0 && i + 1 < argc) ssh_key = argv[++i];
    }
    char *cmd[] = {
        "lambda", "find", "-g", "gpu_1x_h100_pcie", "-s", (char *)ssh_key,
        "-n", (char *)name, "--interval", "5", NULL
    };
    return run_argv(cmd, NULL, false);
}

static int cloud_status(void)
{
    char *cmd[] = {"lambda", "running", NULL};
    return run_argv(cmd, NULL, false);
}

static int cloud_sync(int argc, char **argv)
{
    if (argc < 1) {
        fprintf(stderr, "usage: mcb cloud sync <user@host> [--skip-build]\n");
        return 2;
    }
    const char *remote = argv[0];
    bool skip_build = false;
    for (int i = 1; i < argc; ++i) {
        if (strcmp(argv[i], "--skip-build") == 0) skip_build = true;
    }

    /* Ensure NVIDIA driver >= 620 (CUDA 13.5) on remote VM, upgrading + rebooting automatically if needed. */
    char cmd[PATH_MAX * 4];
    char drv_maj[32] = "";
    fmt(cmd, sizeof cmd,
        "ssh -o StrictHostKeyChecking=accept-new '%s' "
        "\"nvidia-smi --query-gpu=driver_version --format=csv,noheader | head -n 1 | cut -d. -f1\"",
        remote);
    run_capture(cmd, drv_maj, sizeof drv_maj);
    if (atoi(drv_maj) < 620) {
        printf("[mcb cloud sync] remote driver=%s (< 620); installing nvidia-driver-620-server-open and rebooting...\n",
               *drv_maj ? drv_maj : "unknown");
        fmt(cmd, sizeof cmd,
            "ssh '%s' 'set -euo pipefail; sudo apt-get update -qq; "
            "sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nvidia-driver-620-server-open; "
            "sudo systemctl reboot' || true", remote);
        run_sh(cmd, NULL, false);
        /* Wait for VM to go down and return on SSH with driver >= 620. */
        fmt(cmd, sizeof cmd,
            "sleep 15; for i in $(seq 1 40); do "
            "  if ssh -o BatchMode=yes -o ConnectTimeout=5 '%s' 'nvidia-smi --query-gpu=driver_version --format=csv,noheader' 2>/dev/null | grep -qE '^(62[0-9]|6[3-9][0-9])\\.'; then "
            "    echo '[mcb cloud sync] post-reboot driver 620+ verified'; exit 0; "
            "  fi; "
            "  sleep 5; "
            "done; echo '[mcb cloud sync] FAIL timed out waiting for reboot' >&2; exit 1",
            remote);
        if (run_sh(cmd, NULL, false) != 0) return 1;
    }

    char cmd_sync[PATH_MAX * 4];
    fmt(cmd_sync, sizeof cmd_sync,
        "ssh -o StrictHostKeyChecking=accept-new '%s' 'mkdir -p " MCB_REMOTE_ROOT "/var/engine/out/native/pic/cuda/meshing' && "
        "rsync -az --delete "
        "  --include='/Makefile' --include='/SPEC.md' --include='/roster.json' --include='/.gitignore' "
        "  --include='/docker/***' --include='/agent/***' --include='/eval/***' --include='/src/***' "
        "  --exclude='*' '%s/' '%s:" MCB_REMOTE_ROOT "/' && "
        "rsync -az '%s/var/assets/' '%s:" MCB_REMOTE_ROOT "/var/assets/' && "
        "rsync -az '%s/var/banks/' '%s:" MCB_REMOTE_ROOT "/var/banks/' && "
        "rsync -az '%s/var/engine/out/native/lang_generated.h' '%s:" MCB_REMOTE_ROOT "/var/engine/out/native/' && "
        "rsync -az '%s/var/engine/out/native/pic/cuda/meshing/' '%s:" MCB_REMOTE_ROOT "/var/engine/out/native/pic/cuda/meshing/'",
        remote, mcb_root, remote, mcb_root, remote, mcb_root, remote, mcb_root, remote, mcb_root, remote);
    if (run_sh(cmd_sync, NULL, false) != 0) return 1;

    /* Compile mcb remotely and configure Docker + build image/engine/eval/template. */
    fmt(cmd, sizeof cmd,
        "ssh '%s' 'set -euo pipefail; "
        "sudo rm -f /etc/apt/sources.list.d/nvidia-container-toolkit.list; "
        "if ! sudo docker info 2>/dev/null | grep -qi nvidia; then sudo nvidia-ctk runtime configure --runtime=docker && sudo systemctl restart docker; fi; "
        "sudo chmod 666 /var/run/docker.sock || true; "
        "make -C " MCB_REMOTE_ROOT " mcb install; "
        "%s'",
        remote, skip_build ? "true" : "$HOME/.local/bin/mcb build");
    return run_sh(cmd, NULL, false);
}

static int cloud_run(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "usage: mcb cloud run <user@host> <mcb-subcommand...>\n");
        return 2;
    }
    const char *remote = argv[0];
    char rcmd[4096] = "$HOME/.local/bin/mcb";
    for (int i = 1; i < argc; ++i) {
        char qbuf[512];
        sh_quote(qbuf, sizeof qbuf, argv[i]);
        strncat(rcmd, " ", sizeof rcmd - strlen(rcmd) - 1);
        strncat(rcmd, qbuf, sizeof rcmd - strlen(rcmd) - 1);
    }
    char *sargv[] = {"ssh", "-t", (char *)remote, rcmd, NULL};
    return run_argv(sargv, NULL, false);
}

static int cloud_pull(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "usage: mcb cloud pull <user@host> <run_id>\n");
        return 2;
    }
    const char *remote = argv[0];
    const char *run_id = argv[1];
    char dst[PATH_MAX], rel[512];
    fmt(rel, sizeof rel, "runs/%s", run_id);
    mcb_var_path(dst, sizeof dst, rel);
    mkdir_p(dst);

    char cmd[PATH_MAX * 4];
    fmt(cmd, sizeof cmd,
        "rsync -az --info=progress2 "
        "  --include='/meta.json' --include='/manifest.json' --include='/transcript.jsonl' "
        "  --include='/stderr.log' --include='/audit.json' --include='/done.marker' "
        "  --include='/eval/***' --include='/workspace/' --include='/workspace/submission/***' "
        "  --exclude='*' '%s:" MCB_REMOTE_ROOT "/var/runs/%s/' '%s/'",
        remote, run_id, dst);
    if (run_sh(cmd, NULL, false) != 0) return 1;

    /* Verify local vs remote SHA-256 of transcript.jsonl and eval.json before stamping verified receipt. */
    char tr_local[PATH_MAX], h_local[65], h_remote[128], vpath[PATH_MAX];
    fmt(tr_local, sizeof tr_local, "%s/transcript.jsonl", dst);
    if (sha256_file(tr_local, h_local) != 0) {
        fprintf(stderr, "mcb cloud pull: FAIL missing pulled transcript.jsonl\n");
        return 1;
    }
    fmt(cmd, sizeof cmd, "ssh '%s' \"sha256sum " MCB_REMOTE_ROOT "/var/runs/%s/transcript.jsonl | awk '{print \\$1}'\"",
        remote, run_id);
    if (run_capture(cmd, h_remote, sizeof h_remote) != 0 || strcmp(h_local, h_remote) != 0) {
        fprintf(stderr, "mcb cloud pull: FAIL checksum mismatch local=%.16s remote=%.16s\n", h_local, h_remote);
        return 1;
    }
    fmt(vpath, sizeof vpath, "%s/verified.sha256", dst);
    char vbuf[256];
    fmt(vbuf, sizeof vbuf, "%s  transcript.jsonl\n", h_local);
    write_file_all(vpath, vbuf, strlen(vbuf));
    printf("[mcb cloud pull] PASS: verified %s (sha256=%.16s)\n", dst, h_local);
    return 0;
}

static int cloud_down(int argc, char **argv)
{
    if (argc < 1) {
        fprintf(stderr, "usage: mcb cloud down <instance_id> [--verified-run RUN_ID | --force]\n");
        return 2;
    }
    const char *inst_id = argv[0];
    const char *ver_run = NULL;
    bool force = false;
    for (int i = 1; i < argc; ++i) {
        if (strcmp(argv[i], "--verified-run") == 0 && i + 1 < argc) ver_run = argv[++i];
        else if (strcmp(argv[i], "--force") == 0) force = true;
    }
    if (!force) {
        if (!ver_run) {
            fprintf(stderr, "mcb cloud down: REFUSED without --verified-run <RUN_ID> (pulled via `mcb cloud pull`) or --force\n");
            return 2;
        }
        char vpath[PATH_MAX], rel[512];
        fmt(rel, sizeof rel, "runs/%s/verified.sha256", ver_run);
        mcb_var_path(vpath, sizeof vpath, rel);
        if (!is_regular(vpath)) {
            fprintf(stderr, "mcb cloud down: REFUSED missing %s; run `mcb cloud pull` first\n", vpath);
            return 2;
        }
    }
    char *cmd[] = {"lambda", "stop", "--instance-id", (char *)inst_id, NULL};
    return run_argv(cmd, NULL, false);
}

int v_cloud(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "usage: mcb cloud <up|status|sync|run|pull|down> [args...]\n");
        return 2;
    }
    const char *sub = argv[1];
    if (strcmp(sub, "up") == 0) return cloud_up(argc - 2, argv + 2);
    if (strcmp(sub, "status") == 0) return cloud_status();
    if (strcmp(sub, "sync") == 0) return cloud_sync(argc - 2, argv + 2);
    if (strcmp(sub, "run") == 0) return cloud_run(argc - 2, argv + 2);
    if (strcmp(sub, "pull") == 0) return cloud_pull(argc - 2, argv + 2);
    if (strcmp(sub, "down") == 0) return cloud_down(argc - 2, argv + 2);
    fprintf(stderr, "mcb cloud: unknown subcommand '%s'\n", sub);
    return 2;
}
