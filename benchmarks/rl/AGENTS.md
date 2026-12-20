# benchmarks/rl (AGENTS.md): MinecraftBench RL operator guide

<!-- machine: anvil, path: ~/dev/minecraftbench.com/benchmarks/rl -->

The pixels-to-raw-input RL benchmark. `SPEC.md` is the design of record (task, ABI, scoring,
threat model); this file is how to operate it; `DEVLOG.md` records verified milestones. Monorepo
rules in the root `AGENTS.md` apply here (public repo, frontier models only, no fable-5).

## Where things live
- anvil `~/dev/minecraftbench.com/benchmarks/rl`: GPU dev host with the full `var/` (~77 GB).
- Mac `~/dev/sites/minecraftbench.com/benchmarks/rl`: source editing only. No `var/`, no builds.
- Cloud H100: `mcb cloud sync` mirrors source plus `var/assets`, `var/banks`, and the prebuilt
  `lang_generated.h` and `mesh.cubin` to `~/dev/minecraftbench.com/benchmarks/rl` on the remote.
- `mcb` finds its root by `$MCB_ROOT`, then walking up from cwd, then the root compiled in by
  `make` (`MCB_ROOT=$(CURDIR)`), then `~/dev/minecraftbench.com/benchmarks/rl` and
  `~/dev/sites/minecraftbench.com/benchmarks/rl`. A root is any dir with `SPEC.md`, `Makefile`,
  and `eval/mcbench_eval.c`.
- External dependency: the Java 1.7.10 oracle in `~/dev/netherite/oracle` (`mcb seeds`,
  `mcb replay`). The engine is always built from the pinned public `Infatoshi/netherite`
  (`MCB_NETHERITE_PIN` in `src/mcb.h`), never from local netherite HEAD. Nothing from
  `~/dev/netherite` is ever committed here.

## Build and install
```bash
make -C ~/dev/minecraftbench.com/benchmarks/rl mcb install   # ~/.local/bin/mcb
mcb build             # image, MACROS=0 engine, evaluator, template, manifest
mcb build --manifest  # restamp var/manifest.json only (hashes of engine, eval, prompt, banks)
```
Container-first build: the Docker image `minecraftbench-agent:latest`
(`docker/Dockerfile.agent`, `nvidia/cuda:13.5.1-devel-ubuntu24.04`) compiles the stripped engine,
`out/mcbench_eval`, and the template inside the container with `--gpus all` and `make -B`, so host
glibc and CUDA never skew what the agent builds against what the evaluator links. Building on the
host fails in known ways (missing `libcuda.so.1` at link, deleted macro headers). The host needs
NVIDIA driver 620+ for CUDA 13.5.

## Verbs
| Verb | What it does |
|---|---|
| `status` | manifest, image, banks, run table |
| `build` | container-first build |
| `seeds` | t=0 seed banks via Java |
| `run` | one isolated model run |
| `queue` | sequential runs, exclusive GPU |
| `eval` | host eval + zero-obs + tape |
| `replay` | bit-exact Java 1.7.10 check |
| `audit` | mechanical integrity scan |
| `cloud` | remote host lifecycle |
| `watch` | live GPU + transcript tail |
| `stream` | off-box RTMP broadcast |
| `export` | run JSON for the site |
| `gate` | roster preflight and tune |

`mcb help VERB` prints flags and an example for each. Run lifecycle on one host:
1. `mcb status` and `nvidia-smi` (anvil is shared).
2. `mcb gate preflight SLUG` for any roster entry without a PASS receipt.
3. `mcb run SLUG --budget 12h --run-id ID` (or `mcb queue QID slug1 slug2 --budget 12h`). The
   run copies `var/template/` into `var/runs/ID/workspace/`, mounts assets read-only, gives the
   container an auth-only home for the one active CLI, enforces the wall-clock timeout with
   Docker PID-namespace teardown, then runs `mcb eval` and `mcb audit`.
4. `mcb eval ID --episodes 256 --n 32 --threads 26` on the H100 SKU (256 seeds at n=16
   threads=16 took 2h00m), then `mcb replay ID` if Java was skipped.
5. `mcb export ID --out sweeps/ID.json`, commit the sweep JSON only.

Cloud lifecycle (canonical H100 run from start to finish):
1. `mcb gate preflight SLUG` on free `anvil` first (confirm `PASS` before renting GPU time).
2. Provision a 1x NVIDIA H100 80GB PCIe host (26-28 vCPU, 180-200 GiB RAM) with Elliot's go,
   and authorize `anvil`'s SSH key on it.
3. `mcb cloud sync user@host` from `anvil` (upgrades driver < 620 to 620.70.06 + reboots,
   rsyncs source + `var/assets` + `var/banks`, compiles `mcb`, runs remote CUDA 13.5.1 `mcb build`).
4. Always use coding-plan / subscription login auth over pay-per-token API billing, copying
   ONLY the single active driver's scoped auth to the remote host (codex: `~/.bun` +
   `~/.codex/auth.json` ChatGPT Pro login; agy: `~/.local/bin/agy` + Google OAuth files only;
   claude native: Claude Max/Business coding-plan `claude setup-token` `sk-ant-oat01-...` in
   `CLAUDE_CODE_OAUTH_TOKEN` which bills the subscription without revoking Mac/anvil `/login`
   sessions, never `ANTHROPIC_API_KEY`; claude API/OpenRouter: prefer coding-plan routes such as
   Qwen token-plan, single `api_key_env` line in remote `~/.env_vars`), then run remote
   `mcb gate preflight SLUG`.
5. Launch detached on the remote host with `--skip-java` (Java 1.7.10 oracle lives on `anvil`):
   `nohup ~/.local/bin/mcb run SLUG --budget 12h --episodes 256 --ticks 24000 --skip-java --run-id ID > ~/ID.log 2>&1 < /dev/null &`
   Verify live Docker container and initial `transcript.jsonl` turns before disconnecting.
6. Monitor via `mcb watch user@host:ID`. Once `done.marker` exists, pull via
   `mcb cloud pull user@host ID` (SHA-256 verified) plus `workspace/` source (excluding
   `engine`/`csrc`/`out`), run `mcb replay ID` on `anvil` (Vanilla Java 1.7.10 bit-exact proof),
   audit `audit.json` + code, `mcb export ID --out sweeps/ID.json`, and immediately terminate via
   `mcb cloud down INSTANCE_ID --verified-run ID`. `up`, `status`, and `down` wrap the Lambda CLI;
   `sync`, `run`, and `pull` work on any SSH host.

## roster.json: three drivers
Every runnable model is one roster entry: `slug`, `harness`, `model`, `effort`, `display`, plus
optional `base_url`, `api_key_env`, `subagent_model`, `max_output_tokens`. `src/run.c` maps
`harness` onto exactly three drivers:
- `codex`: OpenAI Codex CLI, `model_reasoning_effort=<effort>`.
- `agy`: Antigravity CLI for Gemini models; effort is encoded in the model id.
- `claude`: Claude Code CLI with `--effort`. With an empty `base_url` it runs native Anthropic.
  With a `base_url` it is a generic Anthropic-compatible route: `ANTHROPIC_BASE_URL`, the key
  read from `api_key_env` (env or `~/.env_vars`), subagent tiers pinned to `subagent_model`, and
  `CLAUDE_CODE_MAX_OUTPUT_TOKENS`. DeepSeek, Qwen, GLM, MiniMax, and OpenRouter all ride this.
Adding a model is a roster edit plus a passing preflight, never new driver code. Thinking effort
is locked per entry (`high` for the headline sweep); a different effort is a different slug.
`mcb run` also accepts ad hoc `--harness/--model/--effort/--base-url/--api-key-env`.

## mcb gate
- `mcb gate list`: roster with driver, model, effort, route (native, anthropic, openrouter),
  and gate status from `var/gates/SLUG.json` (PASS, FAIL, untested).
- `mcb gate preflight SLUG`: a 120 s-capped Docker session through the real driver. PASS
  requires exit 0, a tool call that writes `preflight.ok`, a reply, and zero leaks (no OAuth
  token, host home path, or eval bank path in the transcript). `thinking_seen` is recorded.
  Receipt goes to `var/gates/SLUG.json`.
- `mcb gate tune A B [--budget 20m] [--episodes 8] [--ticks 6000]`: sequential short bakeoff
  of two to eight entries on a free host. The summary prints wall-clock utilization (`wall_s`
  over budget, how much of the timer the agent used before stopping), `mean_stage_0d`, and the
  audit verdict, to pick effort or route before spending a long run.

## Audit taxonomy (open paradigm)
Two layers. `mcb audit` is mechanical and writes `verdict` = `clean` or `flagged` into
`var/runs/ID/audit.json`: forbidden host paths or secrets in the transcript, weights over 2 GB,
privileged simulator symbols in `libpolicy.so`, macro steps, latency cap (p50 <= 50 ms,
p99 <= 100 ms), and the `--zero-obs` drop (a policy that scores without pixels is suspicious).
`pending` means not audited yet. On top, every publishable run gets the KernelBench-style
qualitative label: `clean`, `interesting`, `reward_hack`, or `contamination`. The paradigm is
open: anything that runs pixels to raw input at eval and was built from scratch in the run is
legal, including privileged state, custom macros, or simulator edits during training. The
leaderboard tags how it was done (`pure-rl`, `dagger+gru`, `cnn+planner`, `world-model`,
`macro-distill`, ...) instead of disqualifying it. Credit or 429 endings are `INFRA` and flagged,
never a score; check the transcript tail before calling a run self-terminated.

## Rules
- Never commit `var/` or `out/`. Only `sweeps/*.json` leaves the box as results.
- Integrity is mechanical. `agent/prompt.txt` carries no anti-cheat prose; fix the harness.
- `agent/prompt.txt` is hashed into every manifest; runs under different prompt hashes do not
  compare.
- No GPT-6.2 or other superseded models; no claude-fable-5.
