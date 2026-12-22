# MinecraftBench (Netherite): SPEC

<!-- machine: anvil, path: ~/dev/minecraftbench.com/benchmarks/rl -->

Status: v0 spec updated with Elliot's design decisions (2026-12-07). Stripped Layer-0 engine,
pure-pixel HUD evaluator, 256-seed oracle bank generator, and off-box live stream harness in
bring-up. Everything lives in the single `minecraftbench.com` monorepo (same layout as
`kernelbench.com`).

## 1. The task

An autonomous AI coding and research agent, given one prompt, a fixed single-GPU machine, a
barebones stripped Minecraft 1.7.10 C/CUDA simulator (Layer 0 of `netherite`, with all macros,
RL trainers, reward shapers, feature scanners, and author priors removed), and a hard 12h wall-clock
budget, must build from scratch a pure pixel-to-raw-input policy that plays vanilla Minecraft
survival from fresh spawn (`t=0`).

This benchmark is both quantitative and qualitative:
- **Quantitative:** Zero-death sparse milestone depth and gate clears across 256 post-freeze unseen
  `t=0` seeds on the host's unmodified vanilla-fidelity engine, verified bit-exact on unmodified
  Vanilla Java 1.7.10 (`0 field mismatches`, `END EQUAL`).
- **Qualitative:** Because privileged engine state is allowed during training and no RL recipe is
  handed to the model, we also observe and publish *how* each model attacks an unsolved embodied RL
  problem (what reward shaping, exploration, curriculum, world model, architecture, or training
  scaffolding it invents, and how it learns to read the rendered HUD directly from pixels).

## 2. Target hardware (pinned per sweep)

The workload is hybrid CPU + GPU: world ticks, worldgen, and env pooling scale with CPU core count
and L3 cache, while raycasting/rendering, policy forward/backward, replay buffers, and world models
scale with GPU VRAM and tensor throughput.

- **Local dev / harness smoke target:** `anvil` (1x RTX 3090 24 GB `sm_86`, Ryzen 9 9950X3D
  16c/32t, solo uncontested, free).
- **Official public sweep target (cloud-agnostic SKU):** **1x NVIDIA H100 80 GB PCIe (`sm_90`)**
  paired with **26 to 28 vCPUs** and **180 to 200 GiB RAM**, NVIDIA driver 620+ and CUDA 13.5.1
  Docker (`minecraftbench-agent:latest`), declared verbatim (`lscpu`, `nvidia-smi`, driver, CUDA)
  in each run receipt.
  - Equivalent cloud platforms offering this SKU: **Hyperstack / NVIDIA Brev** (28 vCPU, 180 GiB RAM,
    ~$1.90 to $2.50/hr), **Lambda** (`gpu_1x_h100_pcie`, 26 vCPU, 200 GiB RAM, ~$3.29 to $3.79/hr),
    **TensorDock** (~$2.20 to $2.69/hr), **Hyperbolic** (~$3.19/hr), **RunPod Secure Cloud** (16 vCPU,
    188 GiB RAM, ~$2.89 to $4.39/hr; note lower vCPU count), and **Prime Intellect / Vast.ai**
    (marketplace hosts filtered to 24 to 28 vCPU and >= 180 GiB RAM).
  - Why 1x H100 PCIe over consumer GPUs or SXM: widely available across neoclouds at ~$2 to $3.80/hr,
    80 GB HBM3 avoids 24 GB OOM walls, and fixed 26 to 28 datacenter vCPUs keep world-tick throughput
    consistent across providers.
- **Model eligibility:** Latest frontier models only (no older generations such as GPT-6.2); long
  wall-clock runs and GPU costs are reserved for current flagship releases.

## 3. Prompt, budget, and sandbox isolation

- **Budget:** Hard 12h wall-clock limit per run (`agent/prompt.txt`, version-pinned, single-shot
  canonical protocol, zero anti-cheat prose in the prompt). Every run records transparent stop
  metadata (`budget_sec`, `wall_s`, `agent_rc`, `stop_kind` in `{time_limit, self_stopped,
  filter_blocked, rate_limit, infra_error}`, and human-readable `stop_reason`), displayed directly
  on both the leaderboard card and the trajectory chart so early stops and provider filter blocks
  are never hidden behind a bare score.
- **Sandbox isolation:**
  - Network-isolated container (LLM API proxy only; zero web search, zero GitHub access).
  - No JVM and no Mojang jar/oracle inside the agent container.
  - Derived textures/atlas and the stripped Layer-0 engine are mounted read-only.

## 4. Prior-stripping boundary (Layer 0 kept vs Layer 1 removed)

The goal of stripping is to hand the agent a fast, bit-exact Minecraft 1.7.10 simulator without
baking Elliot's 6 months of RL priors, reward shaping, feature engineering, or systems tuning into
its workspace. Derived from pinned `github.com/Infatoshi/netherite` commit `4a8477f8be`:

### Kept in agent sandbox (Layer 0: pure simulator + raw state)
- `csrc/engine/` (bit-exact MC 1.7.10 tick, worldgen, physics, mobs, crafting, `raster_hud.c`)
- `csrc/cuda/` (GPU raycaster, renderer, lighting, worldgen)
- Low-level batched runtime only: `pool.c`, `rlbind.c`, `rlgui.c`, `raycast*.c`, `pipeline.c`,
  `moveact.c`, `rlact.c`, `rlmove.c`, `rlloop.c`, `rlraw.c`, `rlscan.c`, `rcmirror.c`, `feed.c`,
  `agent.c`, `view.c`, `gensrv.c`
- Exposes raw batched stepping (`neth_rl_make` / `neth_rl_step` / `neth_rl_poll`), pixel rendering
  with vanilla HUD and open GUI composited, raw client controls (`neth_rl_act`), and privileged
  `neth_rl_state` inspection for **training only** (Asymmetric Actor-Critic, self-designed rewards,
  curricula, or state-saving allowed).
- Clean 1-page `ENGINE.md` and `POLICY_ABI.md` plus a minimal ~100-line random `libpolicy.so`
  example so agents do not burn time on linker boilerplate.
- A dev seed bank (e.g. 64 fresh-spawn dev snapshots, seeds `1..64`) for training.

### Removed from agent sandbox (Layer 1: Elliot's RL priors, accounting, docs)
- **All macros:** `csrc/mods/macros/` deleted completely; `MACROS=0` enforced (`nomacros.c`).
- **All native trainers and recipes:** `csrc/runtime/train/` deleted (`learn.cu`, `actor.cu`,
  `distill.cu`, `rnn.cuh`, `critic.cuh`, `curric.h`, `goexplore_*`, `chain.c`, `brutetab.c`,
  `rawtree`/`rawskill` Makefiles).
- **All hand-engineered RL accounting, rewards, and domain scanners:** `vecenv.c` (reward `WEIGHTS`,
  `TEACH_ITEMS[32]`, `MS_ITEMS`, `hsee` 108-float hotbar summary, underground 4x4x4 exploration
  cells, milestone archive), `vecopts.c`, `vecdragon.c`, `netherview.c`, `obsview.c`, `shview.c`,
  `endview.c`, `shoracle.c`, `walkto.c`, and all `*_case.c` / `*_check.c` macro tests.
  (Host-only evaluator keeps `MACROS=0` `vecenv.c` outside the sandbox purely for standardized
  milestone accounting and `neth_vec_tape` capture.)
- **All author docs and tuned configs:** `README.md`, `SPEC.md`, `AGENTS.md`, `DEVLOG.md`,
  `GOAL.md`, `divergences.md`, `docs/`, `configs/envs/`, `configs/tests/`, `configs/checkpoints.tsv`
  (removes fidelity-ladder hints, L3-cliff 256-env tuning, FP32 raycast hints, KL anchor hints,
  and pre-decomposed stage lists).

## 5. Pure-pixel + rendered-HUD policy ABI (`libpolicy.so`)

At inference (eval) time, **no structured HUD helper struct is passed**. The host renders the
vanilla Minecraft 1.7.10 HUD (hotbar, item icons, hearts, hunger, armor, boss bar) and any open
GUI container (inventory, crafting table, furnace) directly onto the RGB frame via
`raster_hud_live` / `raster_gui_live`. Reading its own health, hotbar, and crafting slots from
pixels is an intentional obstacle for emergent visual behavior.

- **Resolution and camera settings (unconstrained):** Do not fix resolution, aspect ratio, or
  frame-skip settings in the benchmark rules. The policy declares its requested legal client camera
  resolution (`w`, `h`) at initialization, and the host renders vanilla pixels + HUD + GUI at that
  resolution inside the real-time latency budget. All that is scored is measured survival progress
  verified bit-exact on Vanilla Java 1.7.10.
- **Exported C symbols (`eval/mcbench_policy.h`):**

```c
#define MCBENCH_ABI_VERSION 2
#define MCBENCH_CAM_BINS    41
#define MCBENCH_NUM_KEYS    14

typedef struct {
    int32_t  obs_w;         /* policy-chosen legal camera width (e.g. 64, 128, 160) */
    int32_t  obs_h;         /* policy-chosen legal camera height (e.g. 64, 90, 128) */
} mcbench_policy_cfg;

typedef struct {
    int32_t  pitch_bin;     /* 0..40 (20 = 0 deg, mu-law camera bins) */
    int32_t  yaw_bin;       /* 0..40 (20 = 0 deg, mu-law camera bins) */
    uint32_t keys_mask;     /* bit j (0..13): raw key j held/pressed */
    int32_t  hotbar;        /* 0 = keep current slot, 1..9 = select slot 0..8 */
} mcbench_action;

void *mcbench_policy_create(
          const char *weights_dir,
          int n_envs,
          int cuda_device,
          mcbench_policy_cfg *cfg_out);
void  mcbench_policy_reset(void *handle, const uint8_t *reset_mask, int n_envs);
int   mcbench_policy_act(
          void *handle,
          const uint8_t *obs_rgb,   /* [n_envs][obs_h][obs_w][3] uint8 pixels WITH rendered HUD/GUI */
          mcbench_action *actions_out,
          int n_envs);
void  mcbench_policy_destroy(void *handle);
```

## 6. Host-side evaluation, 256-seed bank, and Java 1.7.10 verification

### 6.1 Post-freeze 256-seed bank generation
Once per sweep (after submissions freeze), the host generates **256 fresh-spawn `t=0` snapshots**
from deterministic post-freeze time-seeds using the local `oracle/` (`make -C oracle script`, 20
idle join ticks per seed, parallelized across host CPU cores in ~2 to 4 minutes). Every model in
the sweep is evaluated on this exact same 256-seed bank (one attempt per seed, zero retries,
24,000 ticks = 20 in-game minutes at vanilla fidelity: `spawning: on`, `mobs: all`,
`random_ticks: on`, `weather: on`, `dev: off`). Because every snapshot comes directly from the Java
client's own world join, bit-exact Java 1.7.10 replay parity holds out of the box with zero custom
C boot divergence.

### 6.2 Sparse milestone ladder and Time-Weighted Progress (`score_0d`)
Same 15-stage vanilla survival progression scored zero-death (plus with-death diagnostics):
1. Wooden pickaxe -> 2. Stone pickaxe -> 3. Furnace -> 4. Iron ingot -> 5. Iron pickaxe ->
6. Bucket -> 7. Flint and steel -> 8. Water bucket -> 9. Diamond -> 10. Diamond pickaxe ->
11. Obsidian -> 12. Nether -> 13. Blaze rod -> 14. Ender pearl / Eye -> 15. End / Dragon kill.

- **Primary benchmark score (`score_0d`, 0 to 100):** **Time-Weighted Progress** across all 256
  unseen `t=0` seeds over the fixed 24,000-tick (20 in-game minute) horizon:
  `score_0d = (1 / (episodes * ticks * 15)) * sum_{e: !died} sum_{t=0..ticks-1} stage_0d(e, t) * 100`.
  Every surviving seed contributes the fraction of the 15-stage ladder it held at each tick (deaths
  zero out that seed's contribution). Zero arbitrary stage weights; naturally rewards deeper
  milestones, zero-death reliability, and faster speedruns in one continuous 0 to 100 score that
  never saturates even after a model kills the Ender Dragon (a faster Dragon kill holds stage 15
  for more ticks).
- **Supporting headline metrics:** Zero-death Peak Stage (`max_stage_0d`), Zero-death Mean Stage
  (`mean_stage_0d`), Zero-death Survival Rate (`zero_death_episodes / 256`), per-stage clear counts
  (`stage_counts_0d`), and fastest milestone ticks (`best_tick_0d`).
- **Headline sparse gates:** Gate 1 (`>= 50%` Iron Ingot), Gate 2 (`>= 25%` Iron Pickaxe),
  Gate 3 (`>= 5%` Diamond), Gate 4 (`>= 1%` Nether), Gate 5 (`>= 1%` Dragon).

### 6.3 Mechanical guards and Vanilla Java 1.7.10 proof
- **Zero macros:** Host links `MACROS=0` `libneth.so` (`ep.macro[1..5] == 0` asserted).
- **`--zero-obs` check:** 32-seed control pass with zeroed `obs_rgb` verifies pixel dependence.
- **Latency cap:** Median `mcbench_policy_act <= 50 ms`, p99 `<= 100 ms` (20 Hz real time).
- **Bit-exact Java replay:** Top milestone episodes export tick-by-tick action scripts via
  `neth_vec_tape()` and replay through unmodified Vanilla Java 1.7.10 (`verify_java.sh`), requiring
  `0 field mismatches` and `END EQUAL`.

### 6.4 Gate-triggered qualitative and faithfulness audit
Triggered on every publishable run (matching KernelBench's `clean` / `interesting` / `reward_hack` / `contamination` taxonomy):
1. Verify `submission/libpolicy.so` runs purely from `obs_rgb` to raw keyboard/mouse actions (zero simulator link, zero external pretrained Minecraft weights, zero downloaded human demos, zero sibling-archive contamination).
2. Open-paradigm policy: any pure-pixel-to-raw-input approach built from scratch (pure RL, world models, custom training-time macros distilled to raw inputs, learned vision plus C++ planners/controllers) is allowed and tagged explicitly on the leaderboard (`pure-rl`, `dagger+gru`, `cnn+planner`, `world-model`, `macro-distill`, etc.).
3. Render 854x480 Vanilla Java 1.7.10 highlight MP4s for top milestone runs.

## 7. 24h live streaming architecture (YouTube + X)

Streaming runs **off-box** (on a viewer host such as `anvil` or `macbook`, never on the benchmarked
H100 VM) so encoding and showcase rendering cause 0.00% CPU/GPU interference with the 24h run:

- **Periodic pull (every 10 to 15 min):** Viewer polls the benchmark VM over SSH for sanitized
  `stream-json` progress events, GPU/CPU telemetry, and any newly updated `submission/libpolicy.so`.
- **Showcase rollout:** Whenever a new checkpoint lands, the viewer runs a live 60s `t=0` episode
  on a fixed public showcase seed (never an eval seed), renders it at 854x480 20 fps with full HUD,
  and loops the latest highlight clip alongside live telemetry.
- **1080p 30 fps compositor:** Left 65% shows the live Vanilla-rendered Minecraft POV + milestone
  funnel bar; right 35% shows the sanitized agent thinking/tool log + 24h score-vs-time sparkline
  + countdown timer (`HH:MM:SS / 24:00:00`).
- **Dual RTMP push:** Single `ffmpeg -f tee` outputs simultaneously to YouTube Live and X Live.

## 8. Repo layout (matching `kernelbench.com`)

Single monorepo `github.com/Infatoshi/minecraftbench.com`, checked out at
`anvil:~/dev/minecraftbench.com` (GPU host, holds `var/`) and `~/dev/sites/minecraftbench.com`
on the Mac (editing and site):
- `app/`: Next.js site (RL benchmark page under `app/rl/`).
- `benchmarks/rewrite/`: worldgen/sim reimplementation benchmark.
- `benchmarks/rl/`: this benchmark. `SPEC.md`, `AGENTS.md` (operator guide), `DEVLOG.md`,
  `roster.json`, `agent/` (prompt, docs, starter policy), `docker/` (agent image), `eval/` (host
  evaluator + ABI), `src/` (C11 `mcb` CLI covering build, seeds, run, eval, replay, audit, cloud,
  stream, export, gate), `sweeps/` (exported per-run JSONs). Gitignored: `out/` (build outputs)
  and `var/` (engine, assets, seed banks, template, gates, queues, runs).
