/* run.c: 3-driver Docker runner (codex, agy, generic claude) + sequential queue. */
#include "mcb.h"

#include <ctype.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

static void sanitize_id(char *out, size_t n, const char *in)
{
    size_t j = 0;
    for (; in && *in && j + 1 < n; ++in) {
        unsigned char c = (unsigned char)*in;
        out[j++] = (isalnum(c) || c == '.' || c == '_' || c == '-') ? (char)c : '_';
    }
    out[j] = '\0';
}

static int resolve_host_bin(const char *name, char *out, size_t n)
{
    char cmd[256];
    fmt(cmd, sizeof cmd, "readlink -f \"$(command -v %s)\" 2>/dev/null", name);
    if (run_capture(cmd, out, n) != 0 || !*out) {
        fprintf(stderr, "mcb run: cannot locate host binary '%s' on PATH\n", name);
        return -1;
    }
    return 0;
}

static int write_meta_json(const char *path, const char *run_id, const struct model_preset *p,
                           int budget_sec, bool use_docker, long start_epoch, long wall_s, int agent_rc)
{
    char host[128], started[64];
    if (gethostname(host, sizeof host) != 0) strcpy(host, "unknown");
    host[sizeof host - 1] = '\0';
    now_iso8601(started, sizeof started);

    FILE *fp = fopen(path, "wb");
    if (!fp) return -1;
    fprintf(fp, "{\n");
    fprintf(fp, "  \"run_id\": "); json_write_escaped(fp, run_id); fprintf(fp, ",\n");
    fprintf(fp, "  \"slug\": "); json_write_escaped(fp, p->slug); fprintf(fp, ",\n");
    fprintf(fp, "  \"harness\": "); json_write_escaped(fp, p->harness); fprintf(fp, ",\n");
    fprintf(fp, "  \"model\": "); json_write_escaped(fp, p->model); fprintf(fp, ",\n");
    fprintf(fp, "  \"effort\": "); json_write_escaped(fp, p->effort); fprintf(fp, ",\n");
    fprintf(fp, "  \"base_url\": "); json_write_escaped(fp, p->base_url); fprintf(fp, ",\n");
    const char *sku = getenv("MCB_HARDWARE_SKU");
    if (!sku || !*sku) sku = MCB_HARDWARE_SKU;
    fprintf(fp, "  \"hardware_sku\": "); json_write_escaped(fp, sku); fprintf(fp, ",\n");
    fprintf(fp, "  \"budget_sec\": %d,\n", budget_sec);
    fprintf(fp, "  \"docker\": %s,\n", use_docker ? "true" : "false");
    fprintf(fp, "  \"host\": "); json_write_escaped(fp, host); fprintf(fp, ",\n");
    fprintf(fp, "  \"updated_at\": "); json_write_escaped(fp, started); fprintf(fp, ",\n");
    fprintf(fp, "  \"start_epoch\": %ld,\n", start_epoch);
    fprintf(fp, "  \"wall_s\": %ld,\n", wall_s);
    fprintf(fp, "  \"agent_rc\": %d\n", agent_rc);
    fprintf(fp, "}\n");
    fclose(fp);
    return 0;
}

int mcb_run_docker_prompt(const struct model_preset *p, const char *ws, const char *ct_home,
                          const char *shim_dir, const char *ct_name, const char *prompt,
                          const char *transcript_path, const char *stderr_path, int budget_sec)
{
    const char *orig_home = getenv("HOME");
    if (!orig_home || !*orig_home) {
        fprintf(stderr, "mcb run: HOME not set\n");
        return 1;
    }

    char assets_dir[PATH_MAX], uv_cache[PATH_MAX], uv_py[PATH_MAX];
    mcb_var_path(assets_dir, sizeof assets_dir, "assets");
    const char *env_uvc = getenv("UV_CACHE_DIR");
    const char *env_uvp = getenv("UV_PYTHON_INSTALL_DIR");
    fmt(uv_cache, sizeof uv_cache, "%s", (env_uvc && *env_uvc) ? env_uvc : "");
    if (!*uv_cache) fmt(uv_cache, sizeof uv_cache, "%s/.cache/uv", orig_home);
    fmt(uv_py, sizeof uv_py, "%s", (env_uvp && *env_uvp) ? env_uvp : "");
    if (!*uv_py) fmt(uv_py, sizeof uv_py, "%s/.local/share/uv/python", orig_home);
    mkdir_p(uv_cache);
    mkdir_p(uv_py);

    char sub_cache[PATH_MAX], sub_share[PATH_MAX];
    fmt(sub_cache, sizeof sub_cache, "%s/.cache", ct_home);
    fmt(sub_share, sizeof sub_share, "%s/.local/share", ct_home);
    mkdir_p(sub_cache);
    mkdir_p(sub_share);

    /* Never put secrets in argv: write optional extra env vars to a 0600 env-file for docker --env-file. */
    char env_file[PATH_MAX];
    fmt(env_file, sizeof env_file, "%s/container.env", shim_dir);
    FILE *efp = fopen(env_file, "wb");
    if (!efp) return 1;
    chmod(env_file, 0600);
    fprintf(efp, "HOME=/home/agent\nUSER=agent\nLOGNAME=agent\nTERM=xterm-256color\n"
                 "LANG=C.UTF-8\nCUDA_HOME=/usr/local/cuda\n"
                 "UV_CACHE_DIR=/uv-cache\nUV_PYTHON_INSTALL_DIR=/uv-python\n"
                 "PATH=/usr/local/mcbench-bin:/usr/local/cuda/bin:/usr/local/bin:/usr/bin:/bin\n");

    char extra_mnt1[PATH_MAX + 64] = "", extra_mnt2[PATH_MAX + 64] = "";
    char *ct_cmd[32];
    int ctn = 0;
    char eff_cfg[128] = "";
    char claude_settings[256] = "{\"fastMode\":false,\"alwaysThinkingEnabled\":true}";

    if (strcmp(p->harness, "agy") == 0) {
        char bin[PATH_MAX], cmd[PATH_MAX * 4];
        if (resolve_host_bin("agy", bin, sizeof bin) != 0) { fclose(efp); return 1; }
        fmt(cmd, sizeof cmd,
            "mkdir -p '%s/.gemini/config' '%s/.gemini/antigravity-cli' && "
            "for item in antigravity-oauth-token accounts builtin bin installation_id settings.json; do "
            "  [ -e '%s/.gemini/antigravity-cli/'\"$item\" ] && cp -a '%s/.gemini/antigravity-cli/'\"$item\" '%s/.gemini/antigravity-cli/' || true; "
            "done", ct_home, ct_home, orig_home, orig_home, ct_home);
        if (run_sh(cmd, NULL, true) != 0) { fclose(efp); return 1; }
        fmt(extra_mnt1, sizeof extra_mnt1, "%s:/usr/local/mcbench-bin/agy:ro", bin);
        ct_cmd[ctn++] = "agy";
        ct_cmd[ctn++] = "--model"; ct_cmd[ctn++] = (char *)p->model;
        ct_cmd[ctn++] = "--dangerously-skip-permissions";
        ct_cmd[ctn++] = "--disable-slash-commands";
        ct_cmd[ctn++] = "--output-format"; ct_cmd[ctn++] = "stream-json";
        ct_cmd[ctn++] = "-p"; ct_cmd[ctn++] = (char *)prompt;
    } else if (strcmp(p->harness, "claude") == 0) {
        char bin[PATH_MAX], cdir[PATH_MAX];
        if (resolve_host_bin("claude", bin, sizeof bin) != 0) { fclose(efp); return 1; }
        fmt(cdir, sizeof cdir, "%s/.claude", ct_home);
        mkdir_p(cdir);
        fmt(extra_mnt1, sizeof extra_mnt1, "%s:/usr/local/mcbench-bin/claude:ro", bin);

        if (*p->base_url) {
            /* Generic Anthropic-compatible endpoint (DeepSeek, Qwen, Z.ai GLM, MiniMax, OpenRouter). */
            char key[512] = "";
            if (*p->api_key_env && !mcb_load_secret(p->api_key_env, key, sizeof key)) {
                fprintf(stderr, "mcb run: missing required key %s in env or ~/.env_vars\n", p->api_key_env);
                fclose(efp);
                return 1;
            }
            fprintf(efp, "ANTHROPIC_BASE_URL=%s\n", p->base_url);
            if (*key) fprintf(efp, "ANTHROPIC_AUTH_TOKEN=%s\n", key);
            fprintf(efp, "ANTHROPIC_API_KEY=\n");
            fprintf(efp, "CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS=1\n");
            if (*p->subagent_model) {
                fprintf(efp, "ANTHROPIC_DEFAULT_HAIKU_MODEL=%s\n", p->subagent_model);
                fprintf(efp, "ANTHROPIC_DEFAULT_SONNET_MODEL=%s\n", p->subagent_model);
                fprintf(efp, "ANTHROPIC_DEFAULT_OPUS_MODEL=%s\n", p->subagent_model);
            }
            if (p->max_output_tokens > 0) {
                fprintf(efp, "CLAUDE_CODE_MAX_OUTPUT_TOKENS=%d\n", p->max_output_tokens);
            }
        } else {
            /* Native Anthropic Claude Code: prefer coding-plan setup-token (sk-ant-oat01-...) or local login;
             * block accidental pay-per-token ANTHROPIC_API_KEY billing unless MCB_ALLOW_API_BILLING=1. */
            char tok[512] = "";
            if (mcb_load_secret("CLAUDE_CODE_OAUTH_TOKEN", tok, sizeof tok)) {
                fprintf(efp, "CLAUDE_CODE_OAUTH_TOKEN=%s\n", tok);
                char bu[512] = "";
                if (mcb_load_secret("ANTHROPIC_BASE_URL", bu, sizeof bu)) {
                    fprintf(efp, "ANTHROPIC_BASE_URL=%s\n", bu);
                }
            } else {
                char cred_s[PATH_MAX], cred_d[PATH_MAX];
                fmt(cred_s, sizeof cred_s, "%s/.claude/.credentials.json", orig_home);
                fmt(cred_d, sizeof cred_d, "%s/.claude/.credentials.json", ct_home);
                if (is_regular(cred_s)) {
                    copy_file(cred_s, cred_d, 0600);
                } else if (getenv("MCB_ALLOW_API_BILLING") &&
                           mcb_load_secret("ANTHROPIC_API_KEY", tok, sizeof tok)) {
                    fprintf(efp, "ANTHROPIC_API_KEY=%s\n", tok);
                } else {
                    fprintf(stderr, "mcb run: missing CLAUDE_CODE_OAUTH_TOKEN (coding-plan setup-token) or ~/.claude/.credentials.json; refusing pay-per-token ANTHROPIC_API_KEY without MCB_ALLOW_API_BILLING=1\n");
                    fclose(efp);
                    return 1;
                }
            }
        }
        ct_cmd[ctn++] = "claude";
        ct_cmd[ctn++] = "--safe-mode";
        ct_cmd[ctn++] = "--settings"; ct_cmd[ctn++] = claude_settings;
        ct_cmd[ctn++] = "-p"; ct_cmd[ctn++] = (char *)prompt;
        ct_cmd[ctn++] = "--model"; ct_cmd[ctn++] = (char *)p->model;
        ct_cmd[ctn++] = "--effort"; ct_cmd[ctn++] = (char *)p->effort;
        ct_cmd[ctn++] = "--dangerously-skip-permissions";
        ct_cmd[ctn++] = "--output-format"; ct_cmd[ctn++] = "stream-json";
        ct_cmd[ctn++] = "--verbose";
    } else if (strcmp(p->harness, "codex") == 0) {
        char cdir[PATH_MAX], auth_s[PATH_MAX], auth_d[PATH_MAX], wrap_p[PATH_MAX];
        fmt(cdir, sizeof cdir, "%s/.codex", ct_home);
        mkdir_p(cdir);
        fmt(auth_s, sizeof auth_s, "%s/.codex/auth.json", orig_home);
        fmt(auth_d, sizeof auth_d, "%s/.codex/auth.json", ct_home);
        if (is_regular(auth_s)) copy_file(auth_s, auth_d, 0600);
        fmt(wrap_p, sizeof wrap_p, "%s/codex", shim_dir);
        const char *wrap_s = "#!/bin/sh\nexec /opt/bun/bin/bun /opt/bun/install/global/node_modules/@openai/codex/bin/codex.js \"$@\"\n";
        if (write_file_all(wrap_p, wrap_s, strlen(wrap_s)) != 0) { fclose(efp); return 1; }
        chmod(wrap_p, 0755);
        fmt(extra_mnt1, sizeof extra_mnt1, "%s/.bun:/opt/bun:ro", orig_home);
        fmt(extra_mnt2, sizeof extra_mnt2, "%s:/usr/local/mcbench-bin/codex:ro", wrap_p);
        fprintf(efp, "CODEX_HOME=/home/agent/.codex\n");
        fmt(eff_cfg, sizeof eff_cfg, "model_reasoning_effort=%s", p->effort);
        ct_cmd[ctn++] = "codex";
        ct_cmd[ctn++] = "exec";
        ct_cmd[ctn++] = "-m"; ct_cmd[ctn++] = (char *)p->model;
        ct_cmd[ctn++] = "-c"; ct_cmd[ctn++] = eff_cfg;
        ct_cmd[ctn++] = "-c"; ct_cmd[ctn++] = "service_tier=\"default\"";
        ct_cmd[ctn++] = "--skip-git-repo-check";
        ct_cmd[ctn++] = "--ignore-user-config";
        ct_cmd[ctn++] = "--dangerously-bypass-approvals-and-sandbox";
        ct_cmd[ctn++] = "--json";
        ct_cmd[ctn++] = (char *)prompt;
    } else {
        fprintf(stderr, "mcb run: unsupported harness '%s' (supported: codex, agy, claude)\n", p->harness);
        fclose(efp);
        return 2;
    }
    fclose(efp);
    ct_cmd[ctn] = NULL;

    char uidgid[64];
    fmt(uidgid, sizeof uidgid, "%u:%u", (unsigned)getuid(), (unsigned)getgid());
    char *pre_rm[] = {"docker", "rm", "-f", (char *)ct_name, NULL};
    run_argv(pre_rm, NULL, true);

    char m_ws[PATH_MAX + 32], m_eng[PATH_MAX + 32], m_docs[PATH_MAX + 32];
    char m_a0[PATH_MAX + 64], m_a1[PATH_MAX + 64], m_a2[PATH_MAX + 80], m_a3[PATH_MAX + 80];
    char m_home[PATH_MAX + 32], m_uvc[PATH_MAX + 32], m_uvp[PATH_MAX + 32];
    fmt(m_ws, sizeof m_ws, "%s:/workspace:rw", ws);
    fmt(m_eng, sizeof m_eng, "%s/engine:/workspace/engine:ro", ws);
    fmt(m_docs, sizeof m_docs, "%s/docs:/workspace/docs:ro", ws);
    fmt(m_a0, sizeof m_a0, "%s/assets:/workspace/out/assets:ro", assets_dir);
    fmt(m_a1, sizeof m_a1, "%s/gui:/workspace/out/native/gui:ro", assets_dir);
    fmt(m_a2, sizeof m_a2, "%s/render/forest-fast:/workspace/out/java/render/forest-fast:ro", assets_dir);
    fmt(m_a3, sizeof m_a3, "%s/render/hud_mixed:/workspace/out/java/render/hud_mixed:ro", assets_dir);
    fmt(m_home, sizeof m_home, "%s:/home/agent:rw", ct_home);
    fmt(m_uvc, sizeof m_uvc, "%s:/uv-cache:rw", uv_cache);
    fmt(m_uvp, sizeof m_uvp, "%s:/uv-python:rw", uv_py);

    char *dargv[128];
    int n = 0;
    dargv[n++] = "docker"; dargv[n++] = "run"; dargv[n++] = "--rm"; dargv[n++] = "--init";
    dargv[n++] = "--entrypoint"; dargv[n++] = "";
    dargv[n++] = "--name"; dargv[n++] = (char *)ct_name;
    dargv[n++] = "--gpus"; dargv[n++] = "all";
    dargv[n++] = "--shm-size=16g";
    dargv[n++] = "--pids-limit=4096";
    dargv[n++] = "--user"; dargv[n++] = uidgid;
    dargv[n++] = "-w"; dargv[n++] = "/workspace";
    dargv[n++] = "--env-file"; dargv[n++] = env_file;
    dargv[n++] = "-v"; dargv[n++] = m_ws;
    dargv[n++] = "-v"; dargv[n++] = m_eng;
    dargv[n++] = "-v"; dargv[n++] = m_docs;
    dargv[n++] = "-v"; dargv[n++] = m_a0;
    dargv[n++] = "-v"; dargv[n++] = m_a1;
    dargv[n++] = "-v"; dargv[n++] = m_a2;
    dargv[n++] = "-v"; dargv[n++] = m_a3;
    dargv[n++] = "-v"; dargv[n++] = m_home;
    dargv[n++] = "-v"; dargv[n++] = m_uvc;
    dargv[n++] = "-v"; dargv[n++] = m_uvp;
    if (*extra_mnt1) { dargv[n++] = "-v"; dargv[n++] = extra_mnt1; }
    if (*extra_mnt2) { dargv[n++] = "-v"; dargv[n++] = extra_mnt2; }
    dargv[n++] = MCB_IMAGE;
    for (int i = 0; i < ctn; ++i) dargv[n++] = ct_cmd[i];
    dargv[n] = NULL;

    int rc = run_argv_redir(dargv, NULL, transcript_path, stderr_path, budget_sec, ct_name);
    run_argv(pre_rm, NULL, true);
    unlink(env_file);
    return rc;
}

int mcb_run_preset(const struct model_preset *p, int budget_sec, int eval_episodes,
                   int eval_ticks, const char *run_id_in, bool use_docker, bool skip_java)
{
    if (!use_docker) {
        fprintf(stderr, "mcb run: --no-docker is disabled by default policy; run inside Docker\n");
        return 2;
    }

    char run_id[256];
    if (run_id_in && *run_id_in) {
        sanitize_id(run_id, sizeof run_id, run_id_in);
    } else {
        char ts[32], sm[128];
        now_compact(ts, sizeof ts);
        sanitize_id(sm, sizeof sm, *p->slug ? p->slug : p->model);
        fmt(run_id, sizeof run_id, "%s_%s_%s", ts, p->harness, sm);
    }

    char tpl_dir[PATH_MAX], run_dir[PATH_MAX], ws[PATH_MAX];
    char eval_dir[PATH_MAX], shim_dir[PATH_MAX], ct_home[PATH_MAX], man_src[PATH_MAX], man_dst[PATH_MAX];
    mcb_var_path(tpl_dir, sizeof tpl_dir, "template");
    char rel[512];
    fmt(rel, sizeof rel, "runs/%s", run_id);
    mcb_var_path(run_dir, sizeof run_dir, rel);
    fmt(ws, sizeof ws, "%s/workspace", run_dir);
    fmt(eval_dir, sizeof eval_dir, "%s/eval", run_dir);
    fmt(shim_dir, sizeof shim_dir, "%s/bin_shim", run_dir);
    fmt(ct_home, sizeof ct_home, "%s/container_home", run_dir);

    if (!is_dir(tpl_dir)) {
        fprintf(stderr, "mcb run: missing %s (run `mcb build` first)\n", tpl_dir);
        return 1;
    }

    mkdir_p(ws);
    mkdir_p(eval_dir);
    mkdir_p(shim_dir);
    mkdir_p(ct_home);

    mcb_var_path(man_src, sizeof man_src, "manifest.json");
    fmt(man_dst, sizeof man_dst, "%s/manifest.json", run_dir);
    if (is_regular(man_src)) copy_file(man_src, man_dst, 0644);

    char cmd[PATH_MAX * 4];
    fmt(cmd, sizeof cmd, "cp -a '%s/.' '%s/'", tpl_dir, ws);
    if (run_sh(cmd, NULL, false) != 0) return 1;

    /* Replace template symlinks in workspace/out with empty mountpoint directories for RO Docker binds. */
    const char *out_rels[4] = {"out/assets", "out/native/gui", "out/java/render/forest-fast", "out/java/render/hud_mixed"};
    for (int i = 0; i < 4; ++i) {
        char wp[PATH_MAX];
        fmt(wp, sizeof wp, "%s/%s", ws, out_rels[i]);
        rm_rf(wp);
        mkdir_p(wp);
    }
    fmt(cmd, sizeof cmd, "chmod -R a-w '%s/engine' '%s/docs'", ws, ws);
    if (run_sh(cmd, NULL, true) != 0) return 1;

    /* Compose natural human-voice handoff with exact timer cutoff (no eval/benchmark framing). */
    char prompt_path[PATH_MAX];
    mcb_path(prompt_path, sizeof prompt_path, "agent/prompt.txt");
    size_t base_len = 0;
    char *base_prompt = read_file_all(prompt_path, &base_len);
    if (!base_prompt) {
        fprintf(stderr, "mcb run: cannot read %s\n", prompt_path);
        return 1;
    }
    char timer_str[64];
    if (budget_sec >= 3600 && budget_sec % 3600 == 0) {
        int hrs = budget_sec / 3600;
        fmt(timer_str, sizeof timer_str, "%d %s", hrs, hrs == 1 ? "hour" : "hours");
    } else if (budget_sec >= 3600) {
        fmt(timer_str, sizeof timer_str, "%.1f hours", (double)budget_sec / 3600.0);
    } else {
        int mins = budget_sec / 60;
        fmt(timer_str, sizeof timer_str, "%d %s", mins, mins == 1 ? "minute" : "minutes");
    }
    char *prompt = malloc(base_len + 640);
    snprintf(prompt, base_len + 640,
             "%s\n"
             "I'm heading to sleep and have a hard timer set to trip in %s, so that's your cutoff. "
             "Use the whole window: don't stop at your first working build, or at iron, or at diamond. "
             "Keep testing on unseen dev worlds, keep pushing further down the ladder, and overwrite "
             "submission/libpolicy.so (and submission/weights/) every time you beat your own best verified "
             "run so your strongest agent is already built and saved on disk when the timer trips.",
             base_prompt, timer_str);
    free(base_prompt);

    long t0 = (long)time(NULL);
    char meta_path[PATH_MAX], transcript_path[PATH_MAX], stderr_path[PATH_MAX], ct_name[280];
    fmt(meta_path, sizeof meta_path, "%s/meta.json", run_dir);
    fmt(transcript_path, sizeof transcript_path, "%s/transcript.jsonl", run_dir);
    fmt(stderr_path, sizeof stderr_path, "%s/stderr.log", run_dir);
    fmt(ct_name, sizeof ct_name, "mcb-%s", run_id);
    write_meta_json(meta_path, run_id, p, budget_sec, true, t0, 0, -1);

    printf("[mcb run] START run_id=%s slug=%s harness=%s model=%s effort=%s budget=%ds\n",
           run_id, p->slug, p->harness, p->model, p->effort, budget_sec);

    int agent_rc = mcb_run_docker_prompt(p, ws, ct_home, shim_dir, ct_name, prompt,
                                         transcript_path, stderr_path, budget_sec);
    free(prompt);

    long wall_s = (long)time(NULL) - t0;
    write_meta_json(meta_path, run_id, p, budget_sec, true, t0, wall_s, agent_rc);
    printf("[mcb run] agent finished run_id=%s rc=%d wall_s=%ld\n", run_id, agent_rc, wall_s);

    int eval_threads = nproc_count();
    if (eval_threads > 26) eval_threads = 26;
    int eval_rc = mcb_eval_run(run_id, eval_episodes, eval_ticks, 32, eval_threads, true, skip_java);
    int audit_rc = mcb_audit_run(run_id, false);

    char done_p[PATH_MAX], done_s[256];
    fmt(done_p, sizeof done_p, "%s/done.marker", run_dir);
    fmt(done_s, sizeof done_s, "done agent_rc=%d eval_rc=%d audit_rc=%d wall_s=%ld\n",
        agent_rc, eval_rc, audit_rc, wall_s);
    write_file_all(done_p, done_s, strlen(done_s));
    return (eval_rc == 0) ? 0 : eval_rc;
}

int v_run(int argc, char **argv)
{
    struct model_preset custom;
    memset(&custom, 0, sizeof custom);
    strcpy(custom.effort, "high");
    const char *run_id = NULL;
    int budget_sec = 15 * 60;
    int eval_episodes = 256, eval_ticks = 24000;
    bool use_docker = true, skip_java = false;

    for (int i = 1; i < argc; ++i) {
        if (strcmp(argv[i], "--harness") == 0 && i + 1 < argc) fmt(custom.harness, sizeof custom.harness, "%s", argv[++i]);
        else if (strcmp(argv[i], "--model") == 0 && i + 1 < argc) fmt(custom.model, sizeof custom.model, "%s", argv[++i]);
        else if (strcmp(argv[i], "--effort") == 0 && i + 1 < argc) fmt(custom.effort, sizeof custom.effort, "%s", argv[++i]);
        else if (strcmp(argv[i], "--base-url") == 0 && i + 1 < argc) fmt(custom.base_url, sizeof custom.base_url, "%s", argv[++i]);
        else if (strcmp(argv[i], "--api-key-env") == 0 && i + 1 < argc) fmt(custom.api_key_env, sizeof custom.api_key_env, "%s", argv[++i]);
        else if (strcmp(argv[i], "--budget") == 0 && i + 1 < argc) {
            budget_sec = parse_duration_sec(argv[++i]);
            if (budget_sec <= 0) { fprintf(stderr, "mcb run: invalid --budget\n"); return 2; }
        } else if (strcmp(argv[i], "--budget-min") == 0 && i + 1 < argc) {
            budget_sec = atoi(argv[++i]) * 60;
        } else if (strcmp(argv[i], "--episodes") == 0 && i + 1 < argc) eval_episodes = atoi(argv[++i]);
        else if (strcmp(argv[i], "--ticks") == 0 && i + 1 < argc) eval_ticks = atoi(argv[++i]);
        else if (strcmp(argv[i], "--run-id") == 0 && i + 1 < argc) run_id = argv[++i];
        else if (strcmp(argv[i], "--skip-java") == 0) skip_java = true;
        else if (strcmp(argv[i], "--no-docker") == 0) use_docker = false;
        else if (argv[i][0] != '-') {
            const struct model_preset *p = mcb_find_preset(argv[i]);
            if (!p) {
                fprintf(stderr, "mcb run: unknown roster slug '%s' (run `mcb gate list`)\n", argv[i]);
                return 2;
            }
            custom = *p;
        } else {
            fprintf(stderr, "mcb run: unknown arg %s\n", argv[i]);
            return 2;
        }
    }

    if (!*custom.harness || !*custom.model) {
        fprintf(stderr, "usage: mcb run <roster-slug> [--budget 12h] [--episodes 256] [--run-id ID]\n");
        return 2;
    }
    return mcb_run_preset(&custom, budget_sec, eval_episodes, eval_ticks, run_id, use_docker, skip_java);
}

int v_queue(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "usage: mcb queue <queue_id> [slugs...] [--budget 12h] [--episodes 256] [--ticks 24000] [--skip-java]\n");
        return 2;
    }
    const char *qid = argv[1];
    const char *models[16];
    int n_models = 0;
    int budget_sec = 12 * 3600;
    int episodes = 256, ticks = 24000;
    bool skip_java = false;

    for (int i = 2; i < argc; ++i) {
        if (strcmp(argv[i], "--budget") == 0 && i + 1 < argc) budget_sec = parse_duration_sec(argv[++i]);
        else if (strcmp(argv[i], "--episodes") == 0 && i + 1 < argc) episodes = atoi(argv[++i]);
        else if (strcmp(argv[i], "--ticks") == 0 && i + 1 < argc) ticks = atoi(argv[++i]);
        else if (strcmp(argv[i], "--skip-java") == 0) skip_java = true;
        else if (argv[i][0] != '-' && n_models < 16) models[n_models++] = argv[i];
        else { fprintf(stderr, "mcb queue: unknown arg %s\n", argv[i]); return 2; }
    }
    if (n_models == 0) {
        models[0] = "neon"; models[1] = "opus"; models[2] = "gpt";
        n_models = 3;
    }

    char qdir[PATH_MAX], pidp[PATH_MAX], comp[PATH_MAX], donep[PATH_MAX], rel[256];
    fmt(rel, sizeof rel, "queues/%s", qid);
    mcb_var_path(qdir, sizeof qdir, rel);
    mkdir_p(qdir);
    fmt(pidp, sizeof pidp, "%s/queue.pid", qdir);
    fmt(comp, sizeof comp, "%s/completed.log", qdir);
    fmt(donep, sizeof donep, "%s/done.marker", qdir);

    char pbuf[32];
    fmt(pbuf, sizeof pbuf, "%d\n", (int)getpid());
    write_file_all(pidp, pbuf, strlen(pbuf));

    for (int i = 0; i < n_models; ++i) {
        const struct model_preset *p = mcb_find_preset(models[i]);
        if (!p) { fprintf(stderr, "mcb queue: unknown roster slug '%s'\n", models[i]); return 2; }
        char rid[256], rdone[PATH_MAX], rrel[320];
        fmt(rid, sizeof rid, "%s_%s_%s", qid, p->slug, p->effort);
        fmt(rrel, sizeof rrel, "runs/%s/done.marker", rid);
        mcb_var_path(rdone, sizeof rdone, rrel);
        if (is_regular(rdone)) {
            printf("[mcb queue] SKIP already complete: %s\n", rid);
            continue;
        }
        printf("[mcb queue] === LAUNCH %s (%s / %s / %s / %ds) ===\n",
               rid, p->harness, p->model, p->effort, budget_sec);
        int rc = mcb_run_preset(p, budget_sec, episodes, ticks, rid, true, skip_java);
        char ts[64];
        now_iso8601(ts, sizeof ts);
        FILE *fp = fopen(comp, "ab");
        if (fp) {
            fprintf(fp, "%s rc=%d finished=%s\n", rid, rc, ts);
            fclose(fp);
        }
    }

    char ts[64], dbuf[96];
    now_iso8601(ts, sizeof ts);
    fmt(dbuf, sizeof dbuf, "DONE %s\n", ts);
    write_file_all(donep, dbuf, strlen(dbuf));
    printf("[mcb queue] ALL COMPLETE id=%s\n", qid);
    return 0;
}
