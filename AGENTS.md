# minecraftbench.com (AGENTS.md)

<!-- machine: anvil, path: ~/dev/minecraftbench.com (Mac editing checkout: ~/dev/sites/minecraftbench.com) -->

Two checkouts of one repo, public remote `github.com/Infatoshi/minecraftbench.com` (Vercel
auto-deploys master). CLAUDE.md symlinks here.
- Mac `~/dev/sites/minecraftbench.com`: git checkout for editing and the website.
- anvil `~/dev/minecraftbench.com`: GPU host checkout. It also holds the untracked RL state
  (`benchmarks/rl/var/`, ~77 GB) that never leaves the box except through `mcb cloud sync`.
Sync tracked files between the two with rsync, excluding `var/`, `out/`, `node_modules/`, `.next/`.
The older `anvil:~/minecraftbench.com` clone is stale; do not edit there.

## Layout (kernelbench.com shape)

| Path | Purpose |
|---|---|
| `app/` | Next.js site, reads benchmark data at build time |
| `public/` | Site static assets |
| `benchmarks/rl/` | Pixels-to-raw-input survival agent bench |

`benchmarks/rl/`: an agent gets a stripped Minecraft 1.7.10 C/CUDA simulator (netherite Layer 0)
and a wall-clock budget, and must train from scratch a policy that maps rendered RGB pixels to
raw keyboard and mouse input. Scored on 256 unseen fresh-spawn seeds, top episodes replayed
bit-exact on Vanilla Java 1.7.10. Driven by the C11 `mcb` CLI. Read `benchmarks/rl/SPEC.md`
(design of record) and `benchmarks/rl/AGENTS.md` (operator guide) before any RL work; log
milestones in `benchmarks/rl/DEVLOG.md`.

Folders inside `benchmarks/rl/`:
- `agent/`: what the agent sees: `prompt.txt`, `docs/` (simulator and policy ABI), `starter/`
  (random `libpolicy.so` example). Copied into every run's template workspace.
- `docker/`: `Dockerfile.agent` for `minecraftbench-agent:latest` (CUDA 13.5.1, ubuntu24.04).
  All engine, evaluator, and template builds happen inside this image.
- `eval/`: host evaluator `mcbench_eval.c`, the policy ABI header `mcbench_policy.h`, the raw
  engine API `rlraw_api.h`, and the eval config.
- `src/`: C11 source of `mcb` (one file per verb family, shared `mcb.h`).
- `sweeps/`: exported per-run summary JSONs (`mcb export`) that feed the site. No weights.
- `roster.json`: every runnable model preset (slug, driver, model id, effort, endpoint).
- `out/` (gitignored): build outputs `mcb`, `mcbench_eval`, `libbaseline_random.so`.
- `var/` (gitignored, anvil and cloud only): built engine, Mojang-derived assets, seed banks,
  template workspace, gate receipts, queues, runs with weights and transcripts, manifest.

## Hard rules
- NEVER commit anything from `benchmarks/rl/var/` (weights, assets, banks, runs, jars, engine
  builds) or anything from `~/dev/netherite`. The repo is public. `*.o`, `*.so`, `var/`, `out/`,
  and `public/preview-icons/` are gitignored; keep it that way.
- Exception, decided by Elliot on 2026-12-22: the site draws with real Minecraft 1.7.10 block and item textures. Only the
  files `media/extract_textures.py` writes to `public/textures/` are tracked. Jars and every other asset stay out.
- NEVER vendor, quote, or copy anything from `~/dev/minecraft/mc-1.11.2-env` into this repo or
  into agent-visible context: it bundles decompiled Mojang source (illegal to redistribute) and
  this repo + its traces are PUBLIC. Only derived data crosses over (block grids, state CSVs,
  frames, scores).
- Eval integrity is mechanical, never prompt language. Do not add anti-cheat wording to task
  prompts; fix the harness instead (`benchmarks/rl/SPEC.md` section 6.3). Stating the
  success BAR is task definition and allowed; anti-cheat threats/warnings are not.
- Model eligibility: latest frontier models only. No older generations (no GPT-6.2); long runs
  and GPU spend are reserved for current flagships.
- NO claude-fable-5 runs on this benchmark (user directive 2026-07-08). Plan-billed claude
  harness runs (opus etc.) only when the user explicitly asks - Max credits are scarce.
- GPU work on anvil targets its RTX 3090 (sm_86). Check `nvidia-smi` first - shared box.
- Prompts are versioned. Scores from different prompt versions never compare. The prompt hash
  is stamped in every run manifest (`prompt_sha256`).

## Official RL hardware SKU (cloud-agnostic)
1x NVIDIA H100 80GB PCIe (sm_90), 26-28 vCPU, 180-200 GiB RAM, NVIDIA driver 620+, CUDA 13.5.1
Docker (`nvidia/cuda:13.5.1-devel-ubuntu24.04`). Equivalent providers: Hyperstack / NVIDIA Brev
(28 vCPU, 180 GiB), Lambda `gpu_1x_h100_pcie` (26 vCPU, 200 GiB), TensorDock, Hyperbolic, RunPod
(16 vCPU, 188 GiB; low vCPU), Prime Intellect / Vast.ai (filter to 24-28 vCPU, >= 180 GiB).
Every run receipt declares the host. anvil (RTX 3090, driver 620.70.06) is dev and smoke only.

## Runbook: "Benchmark <model> on MinecraftBench (high thinking)"
When Elliot asks to benchmark a model on MinecraftBench (default effort `high`, budget `12h` or `24h`), execute this exact sequence:
1. **Roster & gate on free `anvil` first:** Check `mcb gate list` on `anvil`. If the model is not in `benchmarks/rl/roster.json`, add one entry using one of the 3 drivers (`codex`, `agy`, or generic `claude` with optional `base_url` + `api_key_env` + `subagent_model`). Run `mcb gate preflight SLUG` on `anvil` and confirm `PASS` (`tool_ok=1`, `leak=0`) before spending cloud GPU money. (For Claude Code inside Docker on `anvil`, pass a single `sk-ant-oat01-...` setup token via `CLAUDE_CODE_OAUTH_TOKEN` since `cswap-private` on `127.0.0.1:41871` is outside Docker's bridge network.)
2. **Confirm hardware spend (hard gate):** Provision a cloud **1x NVIDIA H100 80GB PCIe (26-28 vCPU, 180-200 GiB RAM)** instance only with Elliot's explicit go (`mcb cloud up` on Lambda, or any SSH-accessible H100 PCIe host on Hyperstack/Brev/TensorDock/RunPod). Authorize `anvil`'s `~/.ssh/id_ed25519.pub` on the remote host.
3. **Sync, upgrade driver 620+, and build:** Run `mcb cloud sync user@host` from `anvil`. This automatically upgrades NVIDIA driver < 620 to `nvidia-driver-620-server-open` (620.70.06) + reboots, syncs source/assets/64-dev/256-eval banks, compiles `mcb`, and runs CUDA 13.5.1 `mcb build` remotely.
4. **Transfer ONLY the single active driver's coding-plan/login auth (always prefer coding-plan/subscription billing over pay-per-token API keys; never copy host rules or full `~/.env_vars`):**
   - `codex`: `rsync ~/.bun/` + `scp ~/.codex/auth.json` (0600, ChatGPT Pro coding-plan login; zero `AGENTS.md`/`config.toml`, never `OPENAI_API_KEY`).
   - `agy`: `scp ~/.local/bin/agy` + copy only `antigravity-oauth-token`, `accounts`, `builtin`, `bin`, `installation_id`, `settings.json` into `~/.gemini/antigravity-cli/` (Google OAuth login, never `GEMINI_API_KEY`).
   - `claude` (native): export a Claude Max/Business coding-plan `claude setup-token` (`sk-ant-oat01-...`, bills the subscription) via `CLAUDE_CODE_OAUTH_TOKEN` (never copy `~/.claude/.credentials.json` between machines or refresh tokens will log out Mac/anvil; never fall back to pay-per-token `ANTHROPIC_API_KEY`).
   - `claude` (Anthropic-compat / OpenRouter): prefer coding-plan endpoints (`QWEN_API_KEY` token-plan, etc.) over pay-as-you-go API keys, writing ONLY that entry's single `api_key_env` into remote `~/.env_vars` (0600).
5. **Preflight on cloud & launch detached:** Run `mcb gate preflight SLUG` on the cloud host, then launch detached with `--skip-java` (Java 1.7.10 oracle lives on `anvil`, not on cloud VMs):
   `nohup ~/.local/bin/mcb run SLUG --budget 12h --episodes 256 --ticks 24000 --skip-java --run-id RUN_ID > ~/RUN_ID.log 2>&1 < /dev/null &`
   Wait ~30s and confirm the Docker container is up, `transcript.jsonl` is growing, and `stderr.log` has zero fatal errors.
6. **Pull, verify Vanilla Java on `anvil`, audit, and terminate:** Once `done.marker` appears on the cloud host, run `mcb cloud pull user@host RUN_ID` on `anvil` (writes SHA-256 `verified.sha256`), also rsync `workspace/` source (excluding `engine`, `csrc`, `out`, `*.o`, `*.a`) for qualitative code audit, run `mcb replay RUN_ID` on `anvil` (`0 field mismatches, END EQUAL`), inspect `audit.json` + workspace code for qualitative verdict (`clean`/`interesting`/`reward_hack`/`contamination`), run `mcb export RUN_ID --out sweeps/RUN_ID.json`, and immediately terminate the cloud VM (`mcb cloud down INSTANCE_ID --verified-run RUN_ID` and confirm `lambda running` empty).
7. **Publish:** Update `benchmarks/rl/DEVLOG.md` with primary receipt numbers only, verify `bun run build` on Mac, and ask Elliot before pushing `master` (auto-deploys Vercel).

## RL runs (benchmarks/rl/)
- Build and install the CLI on a GPU host: `make -C ~/dev/minecraftbench.com/benchmarks/rl mcb install`
  (installs `~/.local/bin/mcb`, root compiled in). Then `mcb status`, `mcb gate list`, `mcb build`.
- New roster entry: `mcb gate preflight SLUG` must PASS before any long run.
- Full verb list and the run lifecycle are in `benchmarks/rl/AGENTS.md`.

## Site
- `bun install && bun run dev`. Build check: `bun run build`. Push to master = deploy.
- Homepage `/` is an index of many runs, never one model's essay: a compact hero, one clickable tile per entry
  in `MODELS` (`RunTile.tsx`), then one comparison section (`ComparisonSection.tsx`: score and wall clock rows,
  then `HomeComparisonBoard.tsx`, one curve per model). A new model is one new entry in `MODELS`. After a
  layout change, check it with 1 and 3+ entries in a scratch copy. Each run page at `app/runs/<slug>/page.tsx` opens with
  its model story, then the deep dive: a `RunStory` object (chapters, phases, trace marks, replays, accent) and the pieces
  in `RunStoryParts.tsx`. `/rl` redirects to `/`.
- Model story (`app/_components/story/ModelStory.tsx`): the format for every benchmark run, chosen by Elliot. One
  scroll-driven component for both the run page and the X card, drawn with real game textures, never lookalikes.
  `/embed/<slug>` is what X loads in a post, `/card/<slug>` is the link to post. Never fork it per surface: size everything
  in `--u` and check 360x360, 480x480, 390x844 and 1440x900. Pass it a slug, not an entry.
- New model, in order: `MODELS` entry; `COPY` entry and `FEATURED` in `app/_lib/story-data.ts`; per-world results with
  `benchmarks/rl/tools/export_worlds.py` (all models in one call, it checks itself against the sweep JSONs);
  `media/render_cards.py` for the preview still; a post in `media/posts/model-story/posts.md`.
- Task board: each task is counted only over worlds that got as far as starting it, and a model only reads as behind
  when the gap clears a two-proportion z of 1.96. Do not write a claim the board does not show.
- Site numbers, verbatim quotes and trace line numbers live in `app/_lib/benchmark-data.ts`. Clips stream from
  `public/replays/` (gitignored) through `app/api/replay/[seed]/route.ts`, which redirects to Hugging Face
  when the local file is missing (Vercel). Posters are tracked in `public/posters/`; images in
  `public/replays/` do not deploy.
- Guide arrows: `InkGuide` joins the `InkPoint` waypoints that share a `stroke` name and draws them with scroll.
  Move an arrow by moving its points; hide points per breakpoint to reroute it.
- Nothing floats over Minecraft footage: no pills, badges or circles on a video or thumbnail.

## Model entries and X posts (permanent rule)
Every model entry on the site (`ModelEntry` in `app/_lib/benchmark-data.ts`, rendered by `ModelName`)
and every X post about a run must have:
1. The model name with its effort in italics (`high`, `xhigh`, `max`, and so on): GPT-6.3 Astra *high*.
2. A small muted mode hint such as `persistent`, only if the run used an extra mode. Most have none.
3. One punchy one-line signature behavior hook that the trace supports. For GPT-6.3 Astra:
   "Abandoned neural nets in the first 10 minutes."
4. A live Hugging Face link to that run's trace file, verified (HTTP 200) before publishing.
5. `score0d`: the eval JSON's `score_0d`, or `null` (renders "pending re-eval") until measured. Never estimate it.
6. `stop`: wall seconds, budget seconds, `stop_kind` and reason from the sweep JSON. It draws the stop flag
   next to the model name and on the 0h to 12h run clock. `completed` draws a green tick instead of a flag.

## Style
Handwriting is Playpen Sans (`font-display`): titles, big figures, short captions, diagram and chart labels. Long
trace quotes and everything small are Inter. Elliot likes handwriting but found Caveat too rough to read; no slanted or thin scripts, no pixel fonts.
No emojis, no em dashes. Minimal changes. UV only for Python. Tests/build must pass before done.
