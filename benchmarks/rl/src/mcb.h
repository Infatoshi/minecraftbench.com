/* mcb.h: MinecraftBench C11 flywheel CLI shared types and helpers. */
#ifndef MCB_H
#define MCB_H

#define _XOPEN_SOURCE 700
#define _DEFAULT_SOURCE

#include <errno.h>
#include <limits.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifndef MCB_ROOT
#define MCB_ROOT ""
#endif

#define MCB_IMAGE         "minecraftbench-agent:latest"
#define MCB_NETHERITE_PIN "4a8477f"
#define MCB_NETHERITE_URL "https://github.com/Infatoshi/netherite.git"
#define MCB_HARDWARE_SKU  "1x NVIDIA H100 80GB PCIe (26-28 vCPU, 180-200 GiB RAM)"
#define MCB_CT_ROOT       "/opt/minecraftbench"
/* Harness location inside the minecraftbench.com monorepo on remote hosts (shell-expanded ~). */
#define MCB_REMOTE_ROOT   "~/dev/minecraftbench.com/benchmarks/rl"
#define MCB_MAX_WEIGHTS   (2ULL * 1024ULL * 1024ULL * 1024ULL)

struct verb {
    const char *name;
    const char *args;
    const char *what;
    const char *example;
    const char *help;
    int (*run)(int argc, char **argv);
};

struct model_preset {
    char slug[64];
    char harness[32];
    char model[128];
    char effort[32];
    char display[96];
    char base_url[256];
    char api_key_env[64];
    char subagent_model[128];
    int  max_output_tokens;
};

/* config.c */
extern char mcb_root[PATH_MAX];
int  mcb_find_root(void);
void mcb_path(char *out, size_t n, const char *rel);
void mcb_var_path(char *out, size_t n, const char *rel);
const char *mcb_oracle_repo(char *buf, size_t n);
const struct model_preset *mcb_find_preset(const char *slug);
const struct model_preset *mcb_presets(size_t *count_out);
bool mcb_load_secret(const char *env_name, char *out, size_t n);

/* util.c */
void fmt(char *buf, size_t n, const char *f, ...) __attribute__((format(printf, 3, 4)));
bool path_exists(const char *path);
bool is_dir(const char *path);
bool is_regular(const char *path);
int  mkdir_p(const char *path);
int  rm_rf(const char *path);
int  copy_file(const char *src, const char *dst, int mode);
int  symlink_force(const char *target, const char *linkpath);
char *read_file_all(const char *path, size_t *len_out);
int  write_file_all(const char *path, const char *data, size_t len);
int  replace_in_file(const char *path, const char *needle, const char *repl, bool required);
int  prepend_to_file(const char *path, const char *prefix);
void sh_quote(char *out, size_t n, const char *s);
int  run_argv(char *const argv[], const char *cwd, bool quiet);
int  run_argv_redir(char *const argv[], const char *cwd, const char *out_path,
                    const char *err_path, int timeout_sec, const char *ct_kill_name);
int  run_sh(const char *cmd, const char *cwd, bool quiet);
int  run_capture(const char *cmd, char *out, size_t out_n);
int  parse_duration_sec(const char *s);
void now_iso8601(char *buf, size_t n);
void now_compact(char *buf, size_t n);
void json_write_escaped(FILE *fp, const char *s);
bool wants_help(int argc, char **argv);
int  nproc_count(void);
int  sha256_file(const char *path, char hex_out[65]);
int  sha256_dir(const char *dir, char hex_out[65]);
uint64_t dir_size_bytes(const char *dir);
int  count_subdirs(const char *dir);

/* Shared cross-module actions */
int  mcb_run_preset(const struct model_preset *p, int budget_sec, int eval_episodes,
                    int eval_ticks, const char *run_id_in, bool use_docker, bool skip_java);
int  mcb_run_docker_prompt(const struct model_preset *p, const char *ws, const char *ct_home,
                           const char *shim_dir, const char *ct_name, const char *prompt,
                           const char *transcript_path, const char *stderr_path, int budget_sec);
int  mcb_eval_run(const char *run_id, int episodes, int ticks, int n_envs,
                  int threads, bool use_docker, bool skip_java);
int  mcb_replay_run(const char *run_id, const char *seed_override, bool render_video);
int  mcb_audit_run(const char *run_id, bool verbose);

/* Verb entrypoints */
int v_status(int argc, char **argv);
int v_build(int argc, char **argv);
int v_seeds(int argc, char **argv);
int v_run(int argc, char **argv);
int v_queue(int argc, char **argv);
int v_eval(int argc, char **argv);
int v_replay(int argc, char **argv);
int v_audit(int argc, char **argv);
int v_cloud(int argc, char **argv);
int v_watch(int argc, char **argv);
int v_stream(int argc, char **argv);
int v_export(int argc, char **argv);
int v_gate(int argc, char **argv);

#endif /* MCB_H */
