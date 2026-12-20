# DEVLOG - MinecraftBench RL (benchmarks/rl)

Verified milestones only. Each entry names its receipt (a file under `var/` on anvil unless
stated). Design changes go in `SPEC.md`; operating notes in `AGENTS.md`.

## 2026-12-20 - harness moved into the minecraftbench.com monorepo

- `anvil:~/dev/minecraftbench` moved to `anvil:~/dev/minecraftbench.com/benchmarks/rl` with a
  same-filesystem `mv` (1 ms, same device). `var/` file count 357,359 before and after, 77 GB.
  `~/dev/minecraftbench` no longer exists.
- `src/config.c` fallback roots are now `~/dev/minecraftbench.com/benchmarks/rl` and
  `~/dev/sites/minecraftbench.com/benchmarks/rl`. `src/cloud.c` and `src/flywheel.c` use one
  `MCB_REMOTE_ROOT` macro (`src/mcb.h`) for every remote path.
- Rebuilt and installed `mcb` (root compiled in as the new path). `mcb status`, `mcb gate list`,
  and `mcb build --manifest` pass. The restamped `var/manifest.json` matches the pre-move copy in
  every hash (libneth `7130a4b2`, eval `8c3c107e`, prompt `d20899f2`, dev bank `cbd8b55b`, eval
  bank `4524fc41`); only `built_at` changed. `out/mcbench_eval` still resolves `libneth.so`
  through its `$ORIGIN/../var/engine/out/runtime` rpath.

## 2026-12-20 - first H100 run: gpt-6.3-astra high, 12h budget

Run `h100_12h_v1_gpt_6_3_high` on Lambda `gpu_1x_h100_pcie`, codex driver, effort `high`.
Receipts: `var/runs/h100_12h_v1_gpt_6_3_high/{meta,audit,eval/eval,eval/eval_zero_obs}.json`,
`eval/java_verify/test_snapshots.log`, export `sweeps/h100_12h_v1_gpt_6_3_high.json`.

| Metric | Value |
|---|---|
| mean_stage_0d | 2.7148 |
| mean_stage_any | 4.8555 |
| Iron Pickaxe 0d | 97/256 |
| Diamond 0d | 8/256 |
| max_stage_0d | 9 |
| zero-obs mean | 0.0000 |
| act p50 (ms) | 0.90 |
| weights (bytes) | 3441576 |
| agent wall | 1h31m38s |

- Eval: 256 seeds x 24,000 ticks, 7,200 s wall at n=16 threads=16, latency p99 1.55 ms.
- Java 1.7.10 replay: 601 rows simulated from the snapshot, 0 field mismatches
  (`rows.diff` empty).
- Audit verdict `clean`: 0 forbidden path hits, 0 secret hits, no privileged symbol leak,
  macro and latency pass. Transcript SHA-256 verified on pull (`verified.sha256`).
- Approach: two CUDA CNNs plus a C++20 coroutine planner (`cnn+planner`); the coroutine
  planner source is visible in the transcript.
- Caveat: the agent stopped itself at 1h31m of a 12h budget and the box idled about 9.5h. This
  run used prompt `0cd7dd46`; the current prompt is `d20899f2` (sleep-timer handoff, see
  below), so this score does not compare with later runs.

## 2026-12-20 - CUDA 13.5.1 + driver 620.70.06 unified across anvil and Lambda

- Lambda `gpu_1x_h100_pcie` ships driver 570.148.08 (CUDA 12.8), which rejects CUDA 13
  containers with `cudaErrorInsufficientDriver` (receipt:
  `var/lambda-calibrations/lambda_calib_hydrogen_01/driver.log`).
- Fix: install `nvidia-driver-620-server-open` (620.70.06, about 164 s) and reboot (under
  40 s); the host then reports CUDA UMD 13.5. Verified during the H100 bring-up session; no
  post-reboot driver log was copied into `var/`. Automated in `mcb cloud sync`, which checks the
  major version and upgrades plus reboots below 620.
- anvil reports 620.70.06 / CUDA UMD 13.5 (`nvidia-smi`, 2026-12-20). Image base
  `nvidia/cuda:13.5.1-devel-ubuntu24.04` on both hosts.

## 2026-12-20 - prompt and eval throughput fixes after the H100 run

- Eval-flavored prompt wording preceded the early self-termination. `agent/prompt.txt` and the
  handoff in `src/run.c` now use a plain sleep-timer framing with the exact cutoff and no
  benchmark language.
- Eval concurrency on the H100 SKU raised to `--n 32 --threads 26` (the 256-seed eval took
  2h00m at n=16 threads=16). Not yet measured at the new setting.

## 2026-12-19 - mcb C11 rewrite

- The harness is one zero-dependency C11 CLI (`src/`, 12 files, `make mcb`, builds with
  `-Wall -Wextra` on anvil): build, seeds, run, queue, eval, replay, audit, cloud, watch,
  stream, export, gate. Source files dated 2026-12-19 to 2026-12-20.
- Three drivers (codex, agy, claude) configured entirely by `roster.json`; Anthropic-compatible
  third-party endpoints ride the claude driver via `base_url` and `api_key_env`.
- Container-first builds: engine (pinned public netherite `4a8477f`, `MACROS=0`), evaluator,
  and template all compile inside `minecraftbench-agent:latest` with `--gpus all`.

## Open items

- `sweeps/anvil_12h_v2_gpt_6_2_xhigh.json` says `verdict: flagged`, but that run's current
  `audit.json` (and `mcb status`) says `clean`. The sweep JSON predates a re-audit; re-export
  or drop it. GPT-6.2 is outside the frontier-only rule either way.
- `mcb help run` still lists only `neon|opus|gpt|hydrogen`; any roster slug works.
