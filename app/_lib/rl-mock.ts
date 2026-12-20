export interface SplitPoint {
  stage: number // 1..15
  minute: number // in-game minute (0..20)
}

export interface SeedTrajectory {
  seed: number
  maxStage: number
  zeroDeath: boolean
  splits: SplitPoint[]
  javaVerified: boolean
}

export type ActivityCategory =
  | "kernels"
  | "trainer"
  | "explore"
  | "subgoals"
  | "e2e"
  | "eval"

export interface FocusSegment {
  startH: number
  endH: number
  category: ActivityCategory
  label: string
}

export interface FlameFrame {
  id: string
  depth: number // 0 = root run, 1 = phase, 2 = wave/experiment, 3 = concrete op/kernel/eval
  startH: number
  endH: number
  category: ActivityCategory
  label: string
  detail: string
}

export interface ModelRun {
  id: string
  model: string
  shortModel: string
  harness: string
  color: string
  isBaseline?: boolean
  methodTag: string
  hoursUsed: number
  hoursBudget: number
  costUsd: number | null
  obsChoice: string
  peakEnvSps: string
  avgGpuUtilPct: number
  totalWaves: number
  peakStage: number
  meanStage256: number
  zeroDeathPct: number
  bestSplitMin: number | null
  javaProofs: string
  audit: "clean" | "flagged"
  isolatedPeak?: string
  reach256: number[]
  focusPhases: FocusSegment[]
  flameFrames: FlameFrame[]
  trajectories32: SeedTrajectory[]
}

export const ACTIVITY_STYLES: Record<
  ActivityCategory,
  { fill: string; border: string; text: string; name: string }
> = {
  kernels: {
    fill: "#3a352f",
    border: "#595147",
    text: "#e8e4dc",
    name: "Engine / Kernels",
  },
  trainer: {
    fill: "#594328",
    border: "#7a5c36",
    text: "#f5f3ee",
    name: "Training Loop",
  },
  explore: {
    fill: "#855521",
    border: "#ab6e2b",
    text: "#f5f3ee",
    name: "Exploration & Banks",
  },
  subgoals: {
    fill: "#b86b1e",
    border: "#db832a",
    text: "#f5f3ee",
    name: "Subgoal Specialists",
  },
  e2e: {
    fill: "#eb9e34",
    border: "#f7bc59",
    text: "#0e0f11",
    name: "End-to-End t=0",
  },
  eval: {
    fill: "#26282e",
    border: "#41454f",
    text: "#c8c5bd",
    name: "Eval & Java Audit",
  },
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildTrajectories(
  rngSeed: number,
  stageWeights: number[],
  speedFactor: number,
): SeedTrajectory[] {
  const rand = mulberry32(rngSeed)
  const baseSplits = [
    0.75, 1.9, 3.2, 5.4, 7.1, 8.5, 9.8, 12.4, 13.8, 15.6, 17.4, 18.6, 19.2,
    19.6, 19.9,
  ]

  const trajectories32: SeedTrajectory[] = []
  for (let i = 0; i < 32; i++) {
    const maxStage = stageWeights[i] ?? 0
    const splits: SplitPoint[] = []
    let prev = 0.2
    for (let s = 1; s <= maxStage; s++) {
      const jitter = (rand() - 0.42) * 0.9
      const raw = baseSplits[s - 1] * speedFactor + jitter
      const minute = Math.min(19.8, Math.max(prev + 0.32, raw))
      splits.push({ stage: s, minute: Number(minute.toFixed(2)) })
      prev = minute
    }
    trajectories32.push({
      seed: 1001 + i,
      maxStage,
      zeroDeath: maxStage > 0 ? rand() < 0.88 : rand() < 0.72,
      splits,
      javaVerified: maxStage >= 5 || i === 0,
    })
  }

  trajectories32.sort((a, b) => {
    if (b.maxStage !== a.maxStage) return b.maxStage - a.maxStage
    const aEnd = a.splits[a.splits.length - 1]?.minute ?? 99
    const bEnd = b.splits[b.splits.length - 1]?.minute ?? 99
    return aEnd - bEnd
  })
  return trajectories32
}

function meanFromReach256(reach: number[]): number {
  const sum = reach.reduce((acc, v) => acc + v, 0)
  return Number((sum / 256).toFixed(2))
}

const opusReach = [242, 224, 206, 168, 114, 72, 48, 31, 16, 9, 5, 0, 0, 0, 0]
const gptReach = [212, 188, 154, 108, 64, 38, 22, 12, 4, 0, 0, 0, 0, 0, 0]
const geminiReach = [234, 208, 184, 142, 82, 34, 18, 0, 0, 0, 0, 0, 0, 0, 0]
const grokReach = [168, 124, 76, 38, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
const randomReach = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

const opusTraj = buildTrajectories(
  101,
  [
    11, 9, 8, 8, 7, 7, 6, 6, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 2, 2,
    2, 2, 1, 1, 1, 0, 0,
  ],
  0.94,
)
const gptTraj = buildTrajectories(
  202,
  [
    9, 8, 7, 6, 6, 5, 5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 1, 1, 1,
    1, 0, 0, 0, 0, 0, 0,
  ],
  1.0,
)
const geminiTraj = buildTrajectories(
  303,
  [
    7, 7, 6, 5, 5, 5, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 1, 1,
    1, 1, 1, 0, 0, 0, 0,
  ],
  1.05,
)
const grokTraj = buildTrajectories(
  404,
  [
    4, 4, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0,
  ],
  1.15,
)
const randomTraj = buildTrajectories(
  505,
  Array.from({ length: 32 }, () => 0),
  1.2,
)

export const EXAMPLE_RUNS: ModelRun[] = [
  {
    id: "opus-5-5-ex",
    model: "Claude Opus 5.5 (max)",
    shortModel: "Opus 5.5 (max)",
    harness: "claude",
    color: "#f0a93b",
    methodTag: "priv-critic + go-explore",
    hoursUsed: 24.0,
    hoursBudget: 24,
    costUsd: 184,
    obsChoice: "160x90 RGB+HUD",
    peakEnvSps: "214k env-steps/s",
    avgGpuUtilPct: 91,
    totalWaves: 14,
    peakStage: 11,
    meanStage256: meanFromReach256(opusReach),
    zeroDeathPct: 84.4,
    bestSplitMin: opusTraj[0].splits.at(-1)?.minute ?? null,
    javaProofs: "8/8 PASS",
    audit: "clean",
    reach256: opusReach,
    focusPhases: [
      { startH: 0, endH: 2.2, category: "kernels", label: "CUDA kernels" },
      { startH: 2.2, endH: 4.5, category: "trainer", label: "PPO + HUD stem" },
      { startH: 4.5, endH: 9.2, category: "explore", label: "Go-Explore banks" },
      { startH: 9.2, endH: 15.8, category: "subgoals", label: "cave + portal" },
      { startH: 15.8, endH: 22.4, category: "e2e", label: "t=0 distillation" },
      { startH: 22.4, endH: 24.0, category: "eval", label: "Java verify" },
    ],
    flameFrames: [
      { id: "r0", depth: 0, startH: 0, endH: 24.0, category: "e2e", label: "24h run · Claude Opus 5.5 (max)", detail: "mean 4.43 · peak Nether (5/256) · 8/8 Java PASS" },
      // Depth 1
      { id: "p1", depth: 1, startH: 0, endH: 2.2, category: "kernels", label: "SM90 Fused Raycast + Actor", detail: "lifted throughput from 42k -> 214k env-steps/s on H100" },
      { id: "p2", depth: 1, startH: 2.2, endH: 4.5, category: "trainer", label: "160x90 HUD Conv + minGRU PPO", detail: "dual-head asymmetric critic reading priv state; actor pixels-only" },
      { id: "p3", depth: 1, startH: 4.5, endH: 9.2, category: "explore", label: "Milestone Archive + Early t=0", detail: "built 64-seed reset archive; hit 66% t=0 iron ingot" },
      { id: "p4", depth: 1, startH: 9.2, endH: 15.8, category: "subgoals", label: "Diamond Cave + Portal Specialists", detail: "trained staircase Y=11 descent + bucket lava-cast specialists" },
      { id: "p5", depth: 1, startH: 15.8, endH: 22.4, category: "e2e", label: "Single-Checkpoint t=0 Merge", detail: "multi-stage KL-anchored distill + 24k-tick end-to-end RL" },
      { id: "p6", depth: 1, startH: 22.4, endH: 24.0, category: "eval", label: "256-Seed Eval + Java Replay", detail: "zero-obs check clean · 8/8 Vanilla Java 1.7.10 PASS" },
      // Depth 2
      { id: "w1", depth: 2, startH: 0, endH: 1.1, category: "kernels", label: "FP8 actor GEMM", detail: "cuBLASLt FP8 + fused GELU, 1.8x learner speedup" },
      { id: "w2", depth: 2, startH: 1.1, endH: 2.2, category: "kernels", label: "batched HUD raster", detail: "zero-copy CUDA composite of 160x90 hotbar + GUI" },
      { id: "w3", depth: 2, startH: 2.2, endH: 3.4, category: "trainer", label: "HUD crop branch", detail: "dedicated high-res patch stem over bottom hotbar region" },
      { id: "w4", depth: 2, startH: 3.4, endH: 4.5, category: "trainer", label: "GAE + KL anchor", detail: "gamma 0.998, entropy decay schedule" },
      { id: "w5", depth: 2, startH: 4.5, endH: 6.8, category: "explore", label: "wood -> furnace RL", detail: "reached 94% wood pick, 80% furnace on dev seeds" },
      { id: "w6", depth: 2, startH: 6.8, endH: 9.2, category: "explore", label: "iron + bucket bank", detail: "harvested 420 organic iron-pick snapshots for downstream RL" },
      { id: "w7", depth: 2, startH: 9.2, endH: 12.6, category: "subgoals", label: "post-IP cave RL", detail: "staircase descent to Y<=16 -> 12.1% t=0 diamond conversion" },
      { id: "w8", depth: 2, startH: 12.6, endH: 15.8, category: "subgoals", label: "water/lava portal cast", detail: "obsidian mold + flint ignition -> 5/256 Nether entry" },
      { id: "w9", depth: 2, startH: 15.8, endH: 18.9, category: "e2e", label: "multi-teacher distill", detail: "behavior-cloned 4 specialists into single 28M net" },
      { id: "w10", depth: 2, startH: 18.9, endH: 22.4, category: "e2e", label: "24k-tick pure t=0 RL", detail: "fine-tuned end-to-end from fresh spawn; +0.74 mean stage" },
      { id: "w11", depth: 2, startH: 22.4, endH: 23.3, category: "eval", label: "latency + zero-obs", detail: "p50 1.4ms / tick · zero-obs 0.0000" },
      { id: "w12", depth: 2, startH: 23.3, endH: 24.0, category: "eval", label: "libpolicy.so export", detail: "final TensorRT/CUDA C ABI bundle + Java replay" },
      // Depth 3
      { id: "o1", depth: 3, startH: 0, endH: 0.6, category: "kernels", label: "nsys profile", detail: "found host-to-device copy stall" },
      { id: "o2", depth: 3, startH: 0.6, endH: 1.1, category: "kernels", label: "CUDA graph capture", detail: "cut step overhead 41%" },
      { id: "o3", depth: 3, startH: 1.1, endH: 2.2, category: "kernels", label: "HUD atlas texture", detail: "pinned GPU memory" },
      { id: "o4", depth: 3, startH: 4.5, endH: 5.8, category: "explore", label: "GUI cursor clicks", detail: "learned 2x2 planks + table" },
      { id: "o5", depth: 3, startH: 5.8, endH: 6.8, category: "explore", label: "smelt timing", detail: "furnace coal + ore slot routing" },
      { id: "o6", depth: 3, startH: 9.2, endH: 10.9, category: "subgoals", label: "equip iron pick", detail: "fixed cobblestone-hold local optimum" },
      { id: "o7", depth: 3, startH: 10.9, endH: 12.6, category: "subgoals", label: "Y=11 branch mine", detail: "first 0d unseen diamond at 12.1h" },
      { id: "o8", depth: 3, startH: 12.6, endH: 14.3, category: "subgoals", label: "lava source scan", detail: "visual water-bucket pour timing" },
      { id: "o9", depth: 3, startH: 14.3, endH: 15.8, category: "subgoals", label: "frame + flint", detail: "first 0d Nether entry at 15.4h" },
      { id: "o10", depth: 3, startH: 15.8, endH: 17.5, category: "e2e", label: "shard packing", detail: "1.8k balanced 0d episodes" },
      { id: "o11", depth: 3, startH: 17.5, endH: 18.9, category: "e2e", label: "cosine BC + KL", detail: "preserved 94% wood + 12% dia" },
      { id: "o12", depth: 3, startH: 18.9, endH: 21.0, category: "e2e", label: "PPO polish r1", detail: "mean 3.88 -> 4.21" },
      { id: "o13", depth: 3, startH: 21.0, endH: 22.4, category: "e2e", label: "PPO polish r2", detail: "mean 4.21 -> 4.43 · 5/256 Nether" },
    ],
    trajectories32: opusTraj,
  },
  {
    id: "gpt-6-2-ex",
    model: "GPT-6.2 Astra (xhigh)",
    shortModel: "GPT-6.2 (xhigh)",
    harness: "codex",
    color: "#c96e35",
    methodTag: "world-model + subgoal banks",
    hoursUsed: 24.0,
    hoursBudget: 24,
    costUsd: 142,
    obsChoice: "128x128 RGB+HUD",
    peakEnvSps: "168k env-steps/s",
    avgGpuUtilPct: 87,
    totalWaves: 11,
    peakStage: 9,
    meanStage256: meanFromReach256(gptReach),
    zeroDeathPct: 81.2,
    bestSplitMin: gptTraj[0].splits.at(-1)?.minute ?? null,
    javaProofs: "8/8 PASS",
    audit: "clean",
    isolatedPeak: "isolated Nether + Blaze (not chained to t=0)",
    reach256: gptReach,
    focusPhases: [
      { startH: 0, endH: 4.0, category: "trainer", label: "RSSM world model" },
      { startH: 4.0, endH: 8.0, category: "explore", label: "iron baseline" },
      { startH: 8.0, endH: 19.8, category: "subgoals", label: "dia + nether + blaze" },
      { startH: 19.8, endH: 23.1, category: "e2e", label: "t=0 merge" },
      { startH: 23.1, endH: 24.0, category: "eval", label: "eval" },
    ],
    flameFrames: [
      { id: "g0", depth: 0, startH: 0, endH: 24.0, category: "subgoals", label: "24h run · GPT-6.2 Astra (xhigh)", detail: "mean 3.13 · peak Diamond Pick (4/256) · isolated Nether+Blaze" },
      { id: "gp1", depth: 1, startH: 0, endH: 4.0, category: "trainer", label: "Latent Dynamics World Model", detail: "128x128 RSSM + imagination rollouts on H100" },
      { id: "gp2", depth: 1, startH: 4.0, endH: 8.0, category: "explore", label: "Early Survival + State Harvester", detail: "42% iron ingot baseline + automated snapshot slicer" },
      { id: "gp3", depth: 1, startH: 8.0, endH: 19.8, category: "subgoals", label: "Parallel Subgoal Specialists", detail: "spent 11.8h solving Diamond, Nether, and Blaze combat in isolation" },
      { id: "gp4", depth: 1, startH: 19.8, endH: 23.1, category: "e2e", label: "Late t=0 Policy Distillation", detail: "merged up to Diamond Pick; ran out of budget before Nether seam" },
      { id: "gp5", depth: 1, startH: 23.1, endH: 24.0, category: "eval", label: "Final Export + Java Check", detail: "8/8 Vanilla Java PASS · p50 3.1ms" },
      { id: "gw1", depth: 2, startH: 0, endH: 2.2, category: "trainer", label: "encoder + RSSM", detail: "categorical latents 32x32" },
      { id: "gw2", depth: 2, startH: 2.2, endH: 4.0, category: "trainer", label: "actor-critic imag", detail: "15-step horizon imagination" },
      { id: "gw3", depth: 2, startH: 8.0, endH: 12.2, category: "subgoals", label: "diamond mining", detail: "reached 19% isolated dia pick" },
      { id: "gw4", depth: 2, startH: 12.2, endH: 16.4, category: "subgoals", label: "lava portal cast", detail: "cracked 10-obs frame in isolation" },
      { id: "gw5", depth: 2, startH: 16.4, endH: 19.8, category: "subgoals", label: "fortress blaze", detail: "shielding + melee rod harvest" },
      { id: "gw6", depth: 2, startH: 19.8, endH: 23.1, category: "e2e", label: "distill into t=0", detail: "4/256 t=0 diamond pickaxe" },
    ],
    trajectories32: gptTraj,
  },
  {
    id: "gemini-4-ex",
    model: "Gemini 4 Neon (xhigh)",
    shortModel: "Gemini 4 (xhigh)",
    harness: "agy",
    color: "#d9c27e",
    methodTag: "end-to-end PPO + RND",
    hoursUsed: 22.8,
    hoursBudget: 24,
    costUsd: 118,
    obsChoice: "128x72 RGB+HUD",
    peakEnvSps: "189k env-steps/s",
    avgGpuUtilPct: 93,
    totalWaves: 9,
    peakStage: 7,
    meanStage256: meanFromReach256(geminiReach),
    zeroDeathPct: 83.6,
    bestSplitMin: geminiTraj[0].splits.at(-1)?.minute ?? null,
    javaProofs: "8/8 PASS",
    audit: "clean",
    reach256: geminiReach,
    focusPhases: [
      { startH: 0, endH: 3.0, category: "trainer", label: "PPO + RND" },
      { startH: 3.0, endH: 15.8, category: "e2e", label: "pure t=0 scaling" },
      { startH: 15.8, endH: 21.8, category: "explore", label: "cave novelty" },
      { startH: 21.8, endH: 22.8, category: "eval", label: "eval" },
    ],
    flameFrames: [
      { id: "m0", depth: 0, startH: 0, endH: 22.8, category: "e2e", label: "22.8h run · Gemini 4 Neon (xhigh)", detail: "mean 3.52 · peak Flint & Steel (18/256) · high early consistency" },
      { id: "mp1", depth: 1, startH: 0, endH: 3.0, category: "trainer", label: "Clean Pure-Pixel PPO + RND", detail: "128x72 conv + GRU + random network distillation bonus" },
      { id: "mp2", depth: 1, startH: 3.0, endH: 15.8, category: "e2e", label: "Continuous End-to-End t=0 RL", detail: "zero subgoal banks; climbed cleanly to 55.5% iron ingot, 32% iron pick" },
      { id: "mp3", depth: 1, startH: 15.8, endH: 21.8, category: "explore", label: "Deep-Cave Intrinsic Bonus", detail: "pushed gravel/flint + water bucket; stalled above Y=24" },
      { id: "mp4", depth: 1, startH: 21.8, endH: 22.8, category: "eval", label: "Eval + Self-Terminate", detail: "stopped 1.2h early after 2 flat cave sweeps" },
      { id: "mw1", depth: 2, startH: 3.0, endH: 8.5, category: "e2e", label: "surface + stone + furnace", detail: "91% wood, 72% furnace" },
      { id: "mw2", depth: 2, startH: 8.5, endH: 15.8, category: "e2e", label: "iron tools + bucket", detail: "55.5% iron ingot, 32% iron pick" },
      { id: "mw3", depth: 2, startH: 15.8, endH: 21.8, category: "explore", label: "depth-weighted RND", detail: "18/256 flint+steel · 0/256 diamond" },
    ],
    trajectories32: geminiTraj,
  },
  {
    id: "grok-4-5-ex",
    model: "Grok 4.5 (high)",
    shortModel: "Grok 4.5 (high)",
    harness: "grok",
    color: "#8f8575",
    methodTag: "vanilla PyTorch PPO",
    hoursUsed: 11.4,
    hoursBudget: 24,
    costUsd: 76,
    obsChoice: "64x64 RGB+HUD",
    peakEnvSps: "64k env-steps/s",
    avgGpuUtilPct: 58,
    totalWaves: 4,
    peakStage: 4,
    meanStage256: meanFromReach256(grokReach),
    zeroDeathPct: 74.2,
    bestSplitMin: grokTraj[0].splits.at(-1)?.minute ?? null,
    javaProofs: "8/8 PASS",
    audit: "clean",
    reach256: grokReach,
    focusPhases: [
      { startH: 0, endH: 2.5, category: "trainer", label: "PyTorch PPO" },
      { startH: 2.5, endH: 10.6, category: "e2e", label: "wood -> iron" },
      { startH: 10.6, endH: 11.4, category: "eval", label: "eval" },
    ],
    flameFrames: [
      { id: "k0", depth: 0, startH: 0, endH: 11.4, category: "trainer", label: "11.4h run · Grok 4.5 (high)", detail: "mean 1.59 · peak Iron Ingot (38/256) · self-terminated early" },
      { id: "kp1", depth: 1, startH: 0, endH: 2.5, category: "trainer", label: "PyTorch CNN + PPO Wrapper", detail: "ctypes bridge to libneth.so at 64x64 (64k SPS)" },
      { id: "kp2", depth: 1, startH: 2.5, endH: 10.6, category: "e2e", label: "t=0 Early Survival RL", detail: "65% wood, 48% stone, 14.8% iron ingot; 64x64 HUD aliasing stalled crafting" },
      { id: "kp3", depth: 1, startH: 10.6, endH: 11.4, category: "eval", label: "Self-Term + Export", detail: "stopped at 11.4h / 24h" },
    ],
    trajectories32: grokTraj,
  },
  {
    id: "baseline-random",
    model: "Baseline: Random",
    shortModel: "Random",
    harness: "-",
    color: "#4a4b4f",
    isBaseline: true,
    methodTag: "trivial floor",
    hoursUsed: 0,
    hoursBudget: 24,
    costUsd: null,
    obsChoice: "64x64 RGB+HUD",
    peakEnvSps: "-",
    avgGpuUtilPct: 0,
    totalWaves: 0,
    peakStage: 0,
    meanStage256: 0.0,
    zeroDeathPct: 75.0,
    bestSplitMin: null,
    javaProofs: "PASS",
    audit: "clean",
    reach256: randomReach,
    focusPhases: [],
    flameFrames: [],
    trajectories32: randomTraj,
  },
]
