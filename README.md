# minecraftbench.com

Benchmarks that hand an autonomous AI coding agent one prompt, one GPU machine, and a wall-clock
budget, then measure what it builds. Same monorepo shape as
[kernelbench.com](https://kernelbench.com): the Next.js site reads benchmark results from
`benchmarks/*/` at build time, and every push to master makes Vercel rebuild.

## Benchmark

**`benchmarks/rl/`: pixels to raw input.** The agent gets a stripped, bit-exact Minecraft 1.7.10
C/CUDA simulator (Layer 0 of `netherite`, with all macros, trainers, reward shapers, and author
priors removed) and must train from scratch a policy that reads rendered RGB frames (HUD and open
GUIs drawn on screen) and emits raw keyboard and mouse input in real time. Submissions are scored
on 256 unseen fresh-spawn seeds by zero-death milestone depth (wood, stone, furnace, iron, iron
pickaxe, and on to the dragon), and the best episodes are replayed bit-exact on unmodified Vanilla
Java 1.7.10. Any paradigm built from scratch is allowed and tagged (pure RL, world models,
learned vision plus a planner, distilled macros). Design of record: `benchmarks/rl/SPEC.md`.

## Layout

| Path | Purpose |
|---|---|
| `app/` | Next.js website |
| `public/` | Site static assets |
| `benchmarks/rl/` | RL survival bench |

Inside `benchmarks/rl/`:

| Path | Purpose |
|---|---|
| `SPEC.md` | Design of record |
| `AGENTS.md` | Operator guide |
| `DEVLOG.md` | Verified milestones |
| `roster.json` | Model presets |
| `agent/` | Agent-visible files |
| `docker/` | Agent image |
| `eval/` | Host evaluator + ABI |
| `src/` | `mcb` CLI source |
| `sweeps/` | Exported run summaries |
| `out/` | Build outputs (ignored) |
| `var/` | Host state (ignored) |

- `agent/` holds the task prompt, simulator and policy ABI docs, and a starter random policy.
- `docker/` builds `minecraftbench-agent:latest` on `nvidia/cuda:13.5.1-devel-ubuntu24.04`.
- `eval/` holds the host evaluator, `mcbench_policy.h` (the `libpolicy.so` ABI), and eval config.
- `src/` is the zero-dependency C11 `mcb` CLI: build, seeds, run, queue, eval, replay, audit,
  cloud, watch, stream, export, gate.
- `sweeps/` holds `mcb export` JSONs (scores, gantt timeline). No weights or transcripts.
- `roster.json` lists runnable models across three drivers (codex, claude, agy).
- `out/` and `var/` never enter git. `var/` holds the built engine, Mojang-derived assets, seed
  banks, template workspace, and run directories with weights and transcripts.

## Hardware

Official RL sweeps run on one cloud-agnostic SKU: 1x NVIDIA H100 80GB PCIe, 26-28 vCPU,
180-200 GiB RAM, NVIDIA driver 620+, CUDA 13.5.1 in Docker. Equivalent offerings exist on
Hyperstack / NVIDIA Brev, Lambda, TensorDock, Hyperbolic, RunPod, and Prime Intellect / Vast.ai.
Each run receipt declares its host. Only current frontier models are run (no older generations
such as GPT-6.2).

## Oracles and licensing

The oracles (the real Java games and their bridges) live outside this repo because they bundle
or depend on Mojang code. This repo only contains derived data and harness code: block grids,
state traces, scores, summaries. Seed banks, textures, engine builds, and weights stay in the
gitignored `benchmarks/rl/var/` on the GPU host.

## Running the website locally

```bash
bun install
bun run dev
```

## Running the RL harness (GPU host)

```bash
make -C benchmarks/rl mcb install   # installs ~/.local/bin/mcb
mcb status
mcb build                           # container-first engine, evaluator, template, manifest
mcb gate list
```

See `benchmarks/rl/AGENTS.md` for the full run lifecycle.

## Deploying

Vercel native GitHub integration; every push to `master` auto-deploys. Domain at Porkbun,
nameservers pointed at Vercel (`ns1/ns2.vercel-dns.com`).
