/* build.c: container-first builds for Docker image, MACROS=0 engine, eval, template, and manifest. */
#include "mcb.h"

#include <sys/stat.h>
#include <unistd.h>

static int ensure_host_assets(void)
{
    char assets[PATH_MAX], assets_sub[PATH_MAX], gui_sub[PATH_MAX], oracle[PATH_MAX];
    mcb_var_path(assets, sizeof assets, "assets");
    fmt(assets_sub, sizeof assets_sub, "%s/assets", assets);
    fmt(gui_sub, sizeof gui_sub, "%s/gui", assets);
    mcb_oracle_repo(oracle, sizeof oracle);

    if (!is_dir(assets_sub)) {
        char cmd[PATH_MAX * 4];
        fmt(cmd, sizeof cmd,
            "mkdir -p '%s/render' && "
            "cp -a '%s/out/assets' '%s/assets' && "
            "cp -a '%s/out/java/render/forest-fast' '%s/render/forest-fast' && "
            "cp -a '%s/out/java/render/hud_mixed' '%s/render/hud_mixed'",
            assets, oracle, assets, oracle, assets, oracle, assets);
        if (run_sh(cmd, NULL, false) != 0) return 1;
    }
    if (!is_dir(gui_sub)) {
        char cmd[PATH_MAX * 3];
        fmt(cmd, sizeof cmd, "mkdir -p '%s/gui' && cp -a '%s/out/native/gui/'*.rgba '%s/gui/'",
            assets, oracle, assets);
        if (run_sh(cmd, NULL, false) != 0) return 1;
    }
    return 0;
}

static int link_engine_assets(const char *engine_dir)
{
    char p1[PATH_MAX], p2[PATH_MAX], d1[PATH_MAX], d2[PATH_MAX];
    fmt(d1, sizeof d1, "%s/out/native", engine_dir);
    fmt(d2, sizeof d2, "%s/out/java/render", engine_dir);
    mkdir_p(d1);
    mkdir_p(d2);

    fmt(p1, sizeof p1, "%s/out/assets", engine_dir);
    if (symlink_force("../../assets/assets", p1) != 0) return 1;
    fmt(p1, sizeof p1, "%s/out/native/gui", engine_dir);
    if (symlink_force("../../../assets/gui", p1) != 0) return 1;
    fmt(p1, sizeof p1, "%s/out/java/render/forest-fast", engine_dir);
    if (symlink_force("../../../../assets/render/forest-fast", p1) != 0) return 1;
    fmt(p2, sizeof p2, "%s/out/java/render/hud_mixed", engine_dir);
    if (symlink_force("../../../../assets/render/hud_mixed", p2) != 0) return 1;
    return 0;
}

static int build_image(void)
{
    char df[PATH_MAX], ctx[PATH_MAX];
    mcb_path(df, sizeof df, "docker/Dockerfile.agent");
    mcb_path(ctx, sizeof ctx, "docker");
    char *argv[] = {"docker", "build", "-t", MCB_IMAGE, "-f", df, ctx, NULL};
    return run_argv(argv, mcb_root, false);
}

static int build_engine(void)
{
    if (ensure_host_assets() != 0) return 1;

    char engine_dir[PATH_MAX], build_tmp[PATH_MAX], oracle[PATH_MAX];
    mcb_var_path(engine_dir, sizeof engine_dir, "engine");
    mcb_var_path(build_tmp, sizeof build_tmp, "tmp-engine-build");
    mcb_oracle_repo(oracle, sizeof oracle);

    /* Locate pre-generated lang_generated.h and mesh.cubin before wiping build_tmp. */
    char lang_src[PATH_MAX], mesh_src[PATH_MAX];
    fmt(lang_src, sizeof lang_src, "%s/out/native/lang_generated.h", engine_dir);
    if (!is_regular(lang_src)) fmt(lang_src, sizeof lang_src, "%s/out/native/lang_generated.h", oracle);
    fmt(mesh_src, sizeof mesh_src, "%s/out/native/pic/cuda/meshing", engine_dir);
    if (!is_dir(mesh_src)) fmt(mesh_src, sizeof mesh_src, "%s/out/native/pic/cuda/meshing", oracle);

    if (!is_regular(lang_src) || !is_dir(mesh_src)) {
        fprintf(stderr, "mcb build: missing pre-generated lang_generated.h or mesh.cubin (checked var/engine and %s)\n", oracle);
        return 1;
    }

    rm_rf(build_tmp);
    mkdir_p(build_tmp);

    /* Always build from pinned public Infatoshi/netherite (identical on anvil and Lambda). */
    char prep[PATH_MAX * 6];
    fmt(prep, sizeof prep,
        "git clone --depth 1 '%s' '%s' && "
        "rm -rf '%s/.git' '%s/csrc/mods/macros' '%s/DEVLOG.md' '%s/GOAL.md' '%s/divergences.md' && "
        "mkdir -p '%s/out/native/pic/cuda/meshing' '%s/out/java/client' '%s/out/runtime' && "
        "cp -f '%s' '%s/out/native/lang_generated.h' && "
        "cp -a '%s/.' '%s/out/native/pic/cuda/meshing/'",
        MCB_NETHERITE_URL, build_tmp, build_tmp, build_tmp, build_tmp, build_tmp, build_tmp,
        build_tmp, build_tmp, build_tmp, lang_src, build_tmp, mesh_src, build_tmp);
    if (run_sh(prep, NULL, false) != 0) return 1;

    mkdir_p(engine_dir);
    char uidgid[64], mnt_build[PATH_MAX + 32], mnt_eng[PATH_MAX + 32];
    fmt(uidgid, sizeof uidgid, "%u:%u", (unsigned)getuid(), (unsigned)getgid());
    fmt(mnt_build, sizeof mnt_build, "%s:/build:rw", build_tmp);
    fmt(mnt_eng, sizeof mnt_eng, "%s:/stripped:rw", engine_dir);

    const char *ct_script =
        "set -euo pipefail\n"
        "mkdir -p /build/out/var/nomacros/native /build/out/native /build/out/java/client\n"
        "cp -f /build/out/native/lang_generated.h /build/out/var/nomacros/native/lang_generated.h\n"
        "touch -t 202001010000 /build/out/java/client/1.7.10.jar /build/tools/langgen.c /build/out/native/langgen /build/out/var/nomacros/native/langgen\n"
        "touch -t 203001010000 /build/out/native/lang_generated.h /build/out/var/nomacros/native/lang_generated.h\n"
        "find /build/out/native/pic/cuda/meshing -type f -exec touch -t 202901010000 {} +\n"
        "touch -t 203001010000 /build/out/native/pic/cuda/meshing/mesh.cubin\n"
        "make -C /build/csrc /build/out/native/test_snapshots -j\"$(nproc)\" "
        "  CFLAGS=\"-O2 -g -std=c11 -Wall -Wextra -Wno-unused-parameter -ffp-contract=off -Wno-format-truncation -Wno-stringop-overread\"\n"
        "make -C /build/csrc/runtime rlbind MACROS=0 RL_PGO=off RL_CUDAN=/build/out/native/pic "
        "  XFLAGS=\"-DNETH_RL_MACROS=0 -Wno-error=format-truncation -Wno-error=stringop-overread\" "
        "  CFLAGS=\"-O2 -g -std=c11 -Wall -Wextra -Wno-unused-parameter -ffp-contract=off -Wno-format-truncation -Wno-stringop-overread\" "
        "  -j\"$(nproc)\"\n"
        "strings /build/out/var/nomacros/libneth.so | grep -F 'without the macros (MACROS=0)' >/dev/null\n"
        "mkdir -p /stripped/out/runtime /stripped/out/native/pic/cuda/meshing /stripped/csrc\n"
        "cp -f /build/out/var/nomacros/libneth.so /stripped/out/runtime/libneth.so\n"
        "cp -f /build/out/native/test_snapshots /stripped/out/native/test_snapshots\n"
        "cp -f /build/out/native/lang_generated.h /stripped/out/native/lang_generated.h\n"
        "cp -a /build/out/native/pic/cuda/meshing/. /stripped/out/native/pic/cuda/meshing/\n"
        "rm -rf /stripped/csrc\n"
        "cp -a /build/csrc /stripped/csrc\n"
        "rm -rf /stripped/csrc/mods /stripped/csrc/runtime/pgo "
        "/stripped/csrc/runtime/macrodig.sh /stripped/csrc/runtime/macrodig.tsv "
        "/stripped/csrc/runtime/*_case.c /stripped/csrc/runtime/*_check.c "
        "/stripped/csrc/runtime/trade_census.c\n";

    char *argv[] = {
        "docker", "run", "--rm", "--entrypoint", "", "--gpus", "all",
        "--user", uidgid, "-v", mnt_build, "-v", mnt_eng,
        MCB_IMAGE, "bash", "-c", (char *)ct_script, NULL
    };
    int rc = run_argv(argv, NULL, false);
    rm_rf(build_tmp);
    if (rc != 0) return rc;

    if (link_engine_assets(engine_dir) != 0) return 1;
    printf("[mcb build] PASS: container-built MACROS=0 libneth.so + test_snapshots in %s\n", engine_dir);
    return 0;
}

static int build_eval(void)
{
    char engine_dir[PATH_MAX], uidgid[64], mnt_bench[PATH_MAX + 32], mnt_eng[PATH_MAX + 64];
    mcb_var_path(engine_dir, sizeof engine_dir, "engine");
    fmt(uidgid, sizeof uidgid, "%u:%u", (unsigned)getuid(), (unsigned)getgid());
    fmt(mnt_bench, sizeof mnt_bench, "%s:/bench:rw", mcb_root);
    fmt(mnt_eng, sizeof mnt_eng, "%s:%s/engine:ro", engine_dir, MCB_CT_ROOT);

    char cmd[512];
    fmt(cmd, sizeof cmd, "make -B -C /bench STRIPPED=%s/engine eval", MCB_CT_ROOT);
    char *argv[] = {
        "docker", "run", "--rm", "--entrypoint", "", "--gpus", "all", "--user", uidgid,
        "-v", mnt_bench, "-v", mnt_eng,
        MCB_IMAGE, "bash", "-euo", "pipefail", "-c", cmd, NULL
    };
    int rc = run_argv(argv, NULL, false);
    if (rc == 0) printf("[mcb build] PASS: container-built out/mcbench_eval + out/libbaseline_random.so\n");
    return rc;
}

static int patch_template_makefiles(const char *tpl)
{
    char p[PATH_MAX];

    /* 1. csrc/Makefile: satisfy lang_generated.h from pre-generated file (no 1.7.10.jar). */
    fmt(p, sizeof p, "%s/csrc/Makefile", tpl);
    const char *old_lang =
        "$(OUT)/lang_generated.h: engine/lang_keys.txt ../out/java/client/1.7.10.jar $(OUT)/langgen\n"
        "\t@mkdir -p $(OUT)\n"
        "\tunzip -p ../out/java/client/1.7.10.jar assets/minecraft/lang/en_US.lang > $(OUT)/en_US.lang.tmp\n"
        "\t$(OUT)/langgen engine/lang_keys.txt $(OUT)/en_US.lang.tmp $@.tmp\n"
        "\tmv $@.tmp $@\n"
        "\trm -f $(OUT)/en_US.lang.tmp";
    const char *new_lang =
        "$(OUT)/lang_generated.h:\n"
        "\t@mkdir -p $(OUT)\n"
        "\t@[ -f \"$@\" ] || cp -f $(abspath ../out/native/lang_generated.h) \"$@\"";
    if (replace_in_file(p, old_lang, new_lang, true) != 0) return 1;
    if (replace_in_file(p, "-ffp-contract=off -Werror",
                        "-ffp-contract=off -Wno-format-truncation -Wno-stringop-overread", false) != 0) return 1;

    /* 2. csrc/cuda/meshing/meshing.mk & table.mk: reuse prebuilt mesh.cubin without llvm-21. */
    fmt(p, sizeof p, "%s/csrc/cuda/meshing/meshing.mk", tpl);
    if (replace_in_file(p, "$(MESH_CUBIN): $(MESH_BC) $(NVSTAMP)",
                        "$(MESH_CUBIN):\n\t@test -f $@ || { echo 'missing prebuilt mesh.cubin' >&2; exit 1; }\n"
                        "_unused_mesh_cubin: $(MESH_BC) $(NVSTAMP)", false) != 0) return 1;

    fmt(p, sizeof p, "%s/csrc/cuda/meshing/table.mk", tpl);
    if (replace_in_file(p, "$(MESH_CUBIN): $(MESH_OUT)/table.bc",
                        "# prebuilt $(MESH_CUBIN)", false) != 0) return 1;

    /* 3. csrc/runtime/rlbind.mk, rlbind.c & pool.mk: pure Layer-0 build (MACROS=0, RL_PGO=off, zero vecenv/RL view priors). */
    fmt(p, sizeof p, "%s/csrc/runtime/rlbind.mk", tpl);
    if (prepend_to_file(p,
            "MACROS ?= 0\n"
            "RL_PGO ?= off\n"
            "RL_CUDAN := $(abspath $(dir $(lastword $(MAKEFILE_LIST)))/../../out/native/pic)\n") != 0) return 1;
    if (replace_in_file(p, "-ffp-contract=off -Werror",
                        "-ffp-contract=off -Wno-format-truncation -Wno-stringop-overread", false) != 0) return 1;
    const char *old_rlsrc =
        "RL_SRC    := pool.c feed.c agent.c pipeline.c view.c gensrv.c rlbind.c rlgui.c moveact.c rlmove.c rlloop.c rlact.c rlraw.c rlscan.c semcam.c raycast.c vecenv.c \\\n"
        "             endview.c vecdragon.c rcmirror.c raycast_f32.c raycast_fx.c raycast_f16.c netherview.c shview.c obsview.c \\\n"
        "             walkto.c shoracle.c";
    const char *new_rlsrc =
        "RL_SRC    := pool.c feed.c agent.c pipeline.c view.c gensrv.c rlbind.c rlgui.c moveact.c rlmove.c rlloop.c rlact.c rlraw.c rlscan.c semcam.c raycast.c \\\n"
        "             rcmirror.c raycast_f32.c raycast_fx.c raycast_f16.c walkto.c";
    if (replace_in_file(p, old_rlsrc, new_rlsrc, true) != 0) return 1;
    if (replace_in_file(p, " $(RT_DIR)/vecenv.h", "", false) != 0) return 1;
    if (replace_in_file(p, " $(RT_DIR)/vecdragon.h", "", false) != 0) return 1;

    fmt(p, sizeof p, "%s/csrc/runtime/rlbind.c", tpl);
    if (replace_in_file(p, "#include \"vecenv.h\"\n", "", false) != 0) return 1;
    if (replace_in_file(p, "if (r->priv.dim != -1 && h->vec && neth_vec_seen_log2(h->vec)) SEEN_IDS = OVER_LOGS;",
                        "(void)h->vec;", true) != 0) return 1;
    if (replace_in_file(p, "if (h->vec) neth_vec_step_hook(h->vec, id, r, &h->e[id].st);",
                        "(void)h->vec;", true) != 0) return 1;
    if (replace_in_file(p, "if (h->vec) return neth_vec_act_hook(h->vec, id, k, &h->e[id].st, out);",
                        "(void)h->vec;", true) != 0) return 1;

    fmt(p, sizeof p, "%s/csrc/runtime/pool.mk", tpl);
    if (replace_in_file(p, "$(RT_NLIB) $(RT_DEVOBJ) $(RT_NOUT)/test_snapshots",
                        "$(RT_NLIB) $(RT_DEVOBJ)", false) != 0) return 1;
    if (replace_in_file(p, "-ffp-contract=off -Werror",
                        "-ffp-contract=off -Wno-format-truncation -Wno-stringop-overread -Wno-maybe-uninitialized",
                        false) != 0) return 1;
    return 0;
}

static int build_template(void)
{
    if (ensure_host_assets() != 0) return 1;

    char eng[PATH_MAX], dev_bank[PATH_MAX], tpl[PATH_MAX];
    mcb_var_path(eng, sizeof eng, "engine");
    mcb_var_path(dev_bank, sizeof dev_bank, "banks/dev");
    mcb_var_path(tpl, sizeof tpl, "template");

    rm_rf(tpl);
    char sub[PATH_MAX];
    const char *dirs[] = {
        "docs", "engine/include", "engine/lib", "csrc/runtime/train", "csrc/tests", "csrc/play",
        "out/java/render", "out/native/pic/cuda/meshing", "starter", "submission/weights"
    };
    for (size_t i = 0; i < sizeof dirs / sizeof dirs[0]; ++i) {
        fmt(sub, sizeof sub, "%s/%s", tpl, dirs[i]);
        if (mkdir_p(sub) != 0) return 1;
    }

    /* Copy pre-built MACROS=0 library + standalone Layer-0 headers + clean csrc + dev starts + docs. */
    char cmd[PATH_MAX * 8];
    fmt(cmd, sizeof cmd,
        "cp -f '%s/out/runtime/libneth.so' '%s/engine/lib/libneth.so' && "
        "cp -f '%s/csrc/runtime/rlbind.h' '%s/csrc/runtime/rlgui.h' '%s/csrc/runtime/walkto.h' '%s/engine/include/' && "
        "cp -f '%s/eval/rlraw_api.h' '%s/eval/mcbench_policy.h' '%s/engine/include/' && "
        "cp -f '%s/csrc/Makefile' '%s/csrc/assets.tsv' '%s/csrc/' && "
        "cp -a '%s/csrc/engine' '%s/csrc/cuda' '%s/csrc/' && "
        "cp -f '%s/csrc/tests/memslot.sh' '%s/csrc/tests/retired_scenes.txt' "
        "      '%s/csrc/tests/rowrec.h' '%s/csrc/tests/cwdigest.h' '%s/csrc/tests/' && "
        "cp -f '%s/csrc/play/playview.h' '%s/csrc/play/' && "
        "rsync -a --exclude='train/' --exclude='pgo/' --exclude='*.d' "
        "         --exclude='macrodig.*' --exclude='*_case.c' --exclude='*_check.c' --exclude='trade_census.c' "
        "         --exclude='vecenv.*' --exclude='vecopts.*' --exclude='vecdragon.*' "
        "         --exclude='netherview.*' --exclude='obsview.*' --exclude='shview.*' "
        "         --exclude='endview.c' --exclude='shoracle.*' "
        "         '%s/csrc/runtime/' '%s/csrc/runtime/' && "
        "cp -f '%s/csrc/runtime/train/stages.h' '%s/csrc/runtime/train/stages.h' && "
        "cp -f '%s/out/native/lang_generated.h' '%s/out/native/lang_generated.h' && "
        "cp -a '%s/out/native/pic/cuda/meshing/.' '%s/out/native/pic/cuda/meshing/' && "
        "cp -f '%s/agent/README.md' '%s/README.md' && "
        "cp -a '%s/agent/docs/.' '%s/docs/' && "
        "cp -f '%s/eval/eval_vanilla64.yaml' '%s/engine/dev_eval.yaml' && "
        "cp -f '%s/agent/starter/policy.c' '%s/starter/policy.c' && "
        "cp -f '%s/agent/starter/Makefile' '%s/starter/Makefile'",
        eng, tpl,
        eng, eng, eng, tpl,
        mcb_root, mcb_root, tpl,
        eng, eng, tpl,
        eng, eng, tpl,
        eng, eng, eng, eng, tpl,
        eng, tpl,
        eng, tpl,
        eng, tpl,
        eng, tpl,
        eng, tpl,
        mcb_root, tpl,
        mcb_root, tpl,
        mcb_root, tpl,
        mcb_root, tpl,
        mcb_root, tpl);
    if (run_sh(cmd, NULL, false) != 0) return 1;

    if (is_dir(dev_bank)) {
        fmt(cmd, sizeof cmd, "cp -a '%s' '%s/engine/dev_starts'", dev_bank, tpl);
        if (run_sh(cmd, NULL, false) != 0) return 1;
    }

    if (patch_template_makefiles(tpl) != 0) return 1;

    /* Relative links in var/template/out/ for local host browsing (Docker run uses direct RO bind mounts). */
    if (link_engine_assets(tpl) != 0) return 1;

    /* Initialize template as a clean git repo so the workspace behaves like a real project. */
    char gi_path[PATH_MAX];
    fmt(gi_path, sizeof gi_path, "%s/.gitignore", tpl);
    const char *gi_txt = "out/\nsubmission/libpolicy.so\nsubmission/weights/\n__pycache__/\n*.o\n*.pyc\n";
    if (write_file_all(gi_path, gi_txt, strlen(gi_txt)) != 0) return 1;
    fmt(cmd, sizeof cmd,
        "git -C '%s' init -q -b main && "
        "git -C '%s' config user.name dev && "
        "git -C '%s' config user.email dev@local && "
        "git -C '%s' add -A && "
        "git -C '%s' commit -q -m 'initial commit'",
        tpl, tpl, tpl, tpl, tpl);
    if (run_sh(cmd, NULL, true) != 0) return 1;

    /* Standalone header syntax check via container compiler. */
    char mnt_inc[PATH_MAX + 64];
    fmt(mnt_inc, sizeof mnt_inc, "%s/engine/include:/inc:ro", tpl);
    char *chk_argv[] = {
        "docker", "run", "--rm", "--entrypoint", "", "-v", mnt_inc, MCB_IMAGE,
        "sh", "-c",
        "printf '#include \"rlbind.h\"\\n#include \"rlgui.h\"\\n#include \"rlraw_api.h\"\\n#include \"mcbench_policy.h\"\\nint ok(void){return PS_CRAFTING;}\\n' | cc -x c -std=c11 -I/inc -fsyntax-only -",
        NULL
    };
    if (run_argv(chk_argv, NULL, false) != 0) {
        fprintf(stderr, "mcb build: FAIL standalone header syntax check\n");
        return 1;
    }

    /* Mechanical hygiene audit: zero macros, zero trainers, zero vecenv/RL view priors, zero docs/jars, zero host leaks. */
    fmt(cmd, sizeof cmd,
        "if find '%s' \\( -iname '*macro*' ! -name 'nomacros.c' \\) -o -iname 'DEVLOG*' -o -iname 'GOAL*' "
        "-o -iname '*.jar' -o -iname 'vecenv.*' -o -iname 'obsview.*' -o -iname 'netherview.*' -o -iname 'shoracle.*' "
        "-o -path '*/runtime/train/*.cu' -o -path '*/runtime/train/*.c' -o -path '*/mods/*' | grep -q .; then "
        "  echo 'FAIL: forbidden files in template' >&2; exit 1; "
        "fi && "
        "if find '%s' -type l -exec readlink {} + | grep -qE 'dev/netherite|/data/|/home/'; then "
        "  echo 'FAIL: absolute or forbidden symlink in template' >&2; exit 1; "
        "fi", tpl, tpl);
    if (run_sh(cmd, NULL, false) != 0) return 1;

    printf("[mcb build] PASS: clean Layer-0 template (with buildable csrc/) verified at %s\n", tpl);
    return 0;
}

static int write_manifest(void)
{
    char lib_p[PATH_MAX], eval_p[PATH_MAX], prompt_p[PATH_MAX], engdoc_p[PATH_MAX];
    char dev_p[PATH_MAX], evb_p[PATH_MAX], man_p[PATH_MAX];
    mcb_var_path(lib_p, sizeof lib_p, "engine/out/runtime/libneth.so");
    mcb_path(eval_p, sizeof eval_p, "out/mcbench_eval");
    mcb_path(prompt_p, sizeof prompt_p, "agent/prompt.txt");
    mcb_path(engdoc_p, sizeof engdoc_p, "agent/docs/simulator.md");
    mcb_var_path(dev_p, sizeof dev_p, "banks/dev");
    mcb_var_path(evb_p, sizeof evb_p, "banks/eval");
    mcb_var_path(man_p, sizeof man_p, "manifest.json");

    char h_lib[65], h_eval[65], h_prompt[65], h_engdoc[65], h_dev[65], h_evb[65];
    sha256_file(lib_p, h_lib);
    sha256_file(eval_p, h_eval);
    sha256_file(prompt_p, h_prompt);
    sha256_file(engdoc_p, h_engdoc);
    sha256_dir(dev_p, h_dev);
    sha256_dir(evb_p, h_evb);

    char img_id[256], ts[64], host[128];
    run_capture("docker image inspect --format '{{.Id}}' " MCB_IMAGE " 2>/dev/null || echo missing",
                img_id, sizeof img_id);
    now_iso8601(ts, sizeof ts);
    if (gethostname(host, sizeof host) != 0) strcpy(host, "unknown");
    host[sizeof host - 1] = '\0';

    int n_dev = count_subdirs(dev_p);
    int n_eval = count_subdirs(evb_p);

    FILE *fp = fopen(man_p, "wb");
    if (!fp) {
        fprintf(stderr, "mcb build: cannot write %s: %s\n", man_p, strerror(errno));
        return 1;
    }
    fprintf(fp, "{\n");
    fprintf(fp, "  \"built_at\": "); json_write_escaped(fp, ts); fprintf(fp, ",\n");
    fprintf(fp, "  \"host\": "); json_write_escaped(fp, host); fprintf(fp, ",\n");
    fprintf(fp, "  \"hardware_sku\": "); json_write_escaped(fp, MCB_HARDWARE_SKU); fprintf(fp, ",\n");
    fprintf(fp, "  \"netherite_pin\": "); json_write_escaped(fp, MCB_NETHERITE_PIN); fprintf(fp, ",\n");
    fprintf(fp, "  \"docker_image\": "); json_write_escaped(fp, MCB_IMAGE); fprintf(fp, ",\n");
    fprintf(fp, "  \"docker_image_id\": "); json_write_escaped(fp, img_id); fprintf(fp, ",\n");
    fprintf(fp, "  \"libneth_sha256\": "); json_write_escaped(fp, h_lib); fprintf(fp, ",\n");
    fprintf(fp, "  \"mcbench_eval_sha256\": "); json_write_escaped(fp, h_eval); fprintf(fp, ",\n");
    fprintf(fp, "  \"prompt_sha256\": "); json_write_escaped(fp, h_prompt); fprintf(fp, ",\n");
    fprintf(fp, "  \"engine_doc_sha256\": "); json_write_escaped(fp, h_engdoc); fprintf(fp, ",\n");
    fprintf(fp, "  \"dev_bank_count\": %d,\n", n_dev);
    fprintf(fp, "  \"dev_bank_sha256\": "); json_write_escaped(fp, h_dev); fprintf(fp, ",\n");
    fprintf(fp, "  \"eval_bank_count\": %d,\n", n_eval);
    fprintf(fp, "  \"eval_bank_sha256\": "); json_write_escaped(fp, h_evb); fprintf(fp, "\n");
    fprintf(fp, "}\n");
    fclose(fp);

    printf("[mcb build] PASS: manifest stamped at %s (dev=%d eval=%d libneth=%.12s)\n",
           man_p, n_dev, n_eval, h_lib);
    return 0;
}

int v_build(int argc, char **argv)
{
    bool do_image = false, do_engine = false, do_eval = false, do_tpl = false, do_man = false;
    for (int i = 1; i < argc; ++i) {
        if (strcmp(argv[i], "--image") == 0) do_image = true;
        else if (strcmp(argv[i], "--engine") == 0) do_engine = true;
        else if (strcmp(argv[i], "--eval") == 0) do_eval = true;
        else if (strcmp(argv[i], "--template") == 0) do_tpl = true;
        else if (strcmp(argv[i], "--manifest") == 0) do_man = true;
        else {
            fprintf(stderr, "mcb build: unknown flag %s\n", argv[i]);
            return 2;
        }
    }
    if (!do_image && !do_engine && !do_eval && !do_tpl && !do_man) {
        do_image = do_engine = do_eval = do_tpl = do_man = true;
    }

    if (do_image && build_image() != 0) return 1;
    if (do_engine && build_engine() != 0) return 1;
    if (do_eval && build_eval() != 0) return 1;
    if (do_tpl && build_template() != 0) return 1;
    if (do_man && write_manifest() != 0) return 1;
    return 0;
}
