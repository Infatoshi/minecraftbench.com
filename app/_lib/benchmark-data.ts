/** The whole dataset: every sanitized trace and replay. */
export const HF_DATASET_URL = "https://huggingface.co/datasets/Infatoshi/minecraftbench-traces"

export interface StageResult {
  name: string
  /** Worlds out of 256 that reached the stage with zero deaths. */
  worlds: number
  /** Fastest zero-death tick at 20 ticks per second. */
  bestTick: number
}

export const STAGES: StageResult[] = [
  { name: "Wood Pick", worlds: 100, bestTick: 1068 },
  { name: "Stone Pick", worlds: 99, bestTick: 1730 },
  { name: "Furnace", worlds: 96, bestTick: 1755 },
  { name: "Iron Ingot", worlds: 84, bestTick: 4193 },
  { name: "Iron Pick", worlds: 77, bestTick: 4308 },
  { name: "Water Bucket", worlds: 54, bestTick: 4775 },
  { name: "Flint & Steel", worlds: 31, bestTick: 4775 },
  { name: "Diamond", worlds: 12, bestTick: 10688 },
  { name: "Diamond Pick", worlds: 10, bestTick: 12781 },
  { name: "Obsidian", worlds: 2, bestTick: 19708 },
]

/** All 15 stages in order. A model that stops early leaves the rest open. */
export const LADDER: string[] = [
  ...STAGES.map((s) => s.name),
  "Nether",
  "Blaze Rod",
  "Eye of Ender",
  "The End",
  "Ender Dragon",
]

/** A stage with a real-time Vanilla Java clip behind it. */
export interface Checkpoint {
  id: string
  label: string
  /** Handwritten label on the graph. */
  short: string
  stage: number
  src: string
  poster: string
  alt: string
  /** World in the clip and the tick it reached the stage. Not always the fastest world. */
  world: string
  worldTick: number
}

export type StopKind = "completed" | "time_limit" | "self_stopped" | "filter_blocked" | "rate_limit" | "infra_error"

/** How the run ended. Mirrors stop_kind, wall_s and budget_sec in the sweep JSON. */
export interface StopInfo {
  wallSec: number
  budgetSec: number
  kind: StopKind
  label: string
  reason: string
}

/**
 * Permanent rule (AGENTS.md, "Model entries and X posts"): every model has an
 * effort, shown in italics, one signature hook, and a live trace link. `mode`
 * is only for runs that used an extra mode; most have none.
 */
export interface ModelEntry {
  model: string
  effort: "low" | "medium" | "high" | "xhigh" | "max"
  mode?: string
  hook: string
  traceUrl: string
  href: string
  /**
   * Official score, Time-Weighted Progress (score_0d in the eval JSON), 0 to 100.
   * null until mcbench_eval has measured it. Never estimate it from other numbers.
   */
  score0d: number | null
  stop: StopInfo
  /** Moments on the model's own dev worlds, marked on its run clock. */
  clockMarks?: { hour: number; label: string; major?: boolean }[]
  /** What the names under the run clock are. */
  clockNote?: string
  /** Everything shipped next to the binary: size and kind. */
  weights: string
  /** Curve color on the comparison board. */
  color: string
  traceLines: number
  episodes: number
  zeroDeath: number
  meanStage: number
  p50Ms: number
  p99Ms: number
  stages: StageResult[]
  /** Lowest stage first. The last one is the clip on the home page tile, so there is always at least one. */
  checkpoints: [Checkpoint, ...Checkpoint[]]
}

export const RUN = {
  model: "GPT-6.3 Astra",
  effort: "high",
  mode: "persistent",
  hook: "Abandoned neural nets in the first 10 minutes.",
  traceUrl: `${HF_DATASET_URL}/blob/main/h100_12h_v2_gpt_6_3_persistent.jsonl`,
  href: "/runs/gpt-6.3-astra",
  score0d: 10.437343,
  stop: {
    wallSec: 16490,
    budgetSec: 43200,
    kind: "filter_blocked",
    label: "Stopped at 4h 35m / 12h",
    reason: "OpenAI Daybreak filter",
  },
  clockMarks: [
    { hour: 0.98, label: "Nether", major: true },
    { hour: 2.12, label: "Stronghold" },
    { hour: 4.54, label: "The End", major: true },
  ],
  clockNote: "Names under the line are firsts on the model’s one dev world, not the 256 unseen ones.",
  weights: "0 B weights",
  color: "#8fd320",
  traceLines: 7872,
  episodes: 256,
  zeroDeath: 127,
  meanStage: 2.207,
  p50Ms: 0.2689,
  p99Ms: 18.4832,
  stages: STAGES,
  checkpoints: [
    {
      id: "trees",
      label: "Wood / Trees",
      short: "Wood",
      stage: 1,
      src: "/api/replay/trees",
      poster: "/posters/thumb_trees.jpg",
      alt: "The agent chopping a tree in daylight",
      world: "s5219",
      worldTick: 1704,
    },
    {
      id: "diamonds",
      label: "Diamonds",
      short: "Diamonds",
      stage: 8,
      src: "/api/replay/diamonds",
      poster: "/posters/thumb_diamonds.jpg",
      alt: "The agent mining diamond ore with no light source",
      world: "s5219",
      worldTick: 17626,
    },
    {
      id: "obsidian",
      label: "Obsidian",
      short: "Obsidian",
      stage: 10,
      src: "/api/replay/obsidian",
      poster: "/posters/thumb_obsidian.jpg",
      alt: "The agent mining obsidian under water with a diamond pickaxe",
      world: "s5219",
      worldTick: 19708,
    },
  ],
} satisfies ModelEntry

export const OPUS = {
  model: "Claude Opus 5.6",
  effort: "high",
  hook: "Zero neural nets: texture SLAM, 3D A*, and ruthless 48-world A/B testing.",
  traceUrl: `${HF_DATASET_URL}/blob/main/h100_12h_v1_opus_5_6_high.jsonl`,
  href: "/runs/claude-opus-5.6",
  score0d: 16.807038,
  stop: {
    wallSec: 42727,
    budgetSec: 43200,
    kind: "completed",
    label: "Completed 11h 52m / 12h",
    reason: "Clean completion",
  },
  clockMarks: [
    { hour: 1.55, label: "Map trusted" },
    { hour: 7.52, label: "First Obsidian", major: true },
    { hour: 10.79, label: "48-world check" },
  ],
  clockNote: "Names under the line are moments on the model’s dev worlds, not the 256 unseen ones.",
  weights: "1.3 MB LUTs (0 NN)",
  color: "#f59e0b",
  traceLines: 12393,
  episodes: 256,
  zeroDeath: 183,
  meanStage: 3.9375,
  p50Ms: 39.2545,
  p99Ms: 97.2983,
  stages: [
    { name: "Wood Pick", worlds: 166, bestTick: 505 },
    { name: "Stone Pick", worlds: 163, bestTick: 1985 },
    { name: "Furnace", worlds: 159, bestTick: 2323 },
    { name: "Iron Ingot", worlds: 143, bestTick: 3550 },
    { name: "Iron Pick", worlds: 139, bestTick: 3672 },
    { name: "Water Bucket", worlds: 99, bestTick: 6157 },
    { name: "Flint & Steel", worlds: 91, bestTick: 8082 },
    { name: "Diamond", worlds: 27, bestTick: 10601 },
    { name: "Diamond Pick", worlds: 19, bestTick: 11301 },
    { name: "Obsidian", worlds: 2, bestTick: 22101 },
  ],
  checkpoints: [
    {
      id: "trees",
      label: "Wood Pick",
      short: "Wood",
      stage: 1,
      src: "/api/replay/opus-trees",
      poster: "/posters/opus_thumb_trees.jpg",
      alt: "The agent felling a tree, then crafting a wooden pickaxe",
      world: "s5014",
      worldTick: 2602,
    },
    {
      id: "iron",
      label: "Iron Pick",
      short: "Iron Pick",
      stage: 5,
      src: "/api/replay/opus-iron",
      poster: "/posters/opus_thumb_iron.jpg",
      alt: "The agent taking iron out of a furnace and crafting an iron pickaxe",
      world: "s5014",
      worldTick: 9357,
    },
    {
      id: "diamonds",
      label: "Diamonds",
      short: "Diamonds",
      stage: 8,
      src: "/api/replay/opus-diamonds",
      poster: "/posters/opus_thumb_diamonds.jpg",
      alt: "The agent breaking diamond ore with an iron pickaxe",
      world: "s5014",
      worldTick: 12652,
    },
  ],
} satisfies ModelEntry

export const NEON = {
  model: "Gemini 4 Neon",
  effort: "high",
  hook: "The only model here that trained real CUDA neural nets on the H100.",
  traceUrl: `${HF_DATASET_URL}/blob/main/h100_12h_v1_neon_high.jsonl`,
  href: "/runs/gemini-4-neon",
  score0d: 11.044507,
  stop: {
    wallSec: 42595,
    budgetSec: 43200,
    kind: "completed",
    label: "Finished 11h 50m / 12h",
    reason: "Clean completion (v57)",
  },
  clockMarks: [
    { hour: 0.99, label: "VisNet-v2" },
    { hour: 2.73, label: "VisNet-v3" },
    { hour: 6.9, label: "VisNet-v5", major: true },
    { hour: 9.69, label: "Diamond Pick" },
  ],
  clockNote: "Names under the line are moments on the model’s dev worlds, not the 256 unseen ones.",
  weights: "17.9 MB CNNs",
  color: "#4d9fff",
  traceLines: 3631,
  episodes: 256,
  zeroDeath: 165,
  meanStage: 2.417969,
  p50Ms: 4.8932,
  p99Ms: 5.7373,
  stages: [
    { name: "Wood Pick", worlds: 148, bestTick: 849 },
    { name: "Stone Pick", worlds: 134, bestTick: 1824 },
    { name: "Furnace", worlds: 131, bestTick: 2422 },
    { name: "Iron Ingot", worlds: 88, bestTick: 4251 },
    { name: "Iron Pick", worlds: 65, bestTick: 7335 },
    { name: "Water Bucket", worlds: 24, bestTick: 11602 },
    { name: "Flint & Steel", worlds: 24, bestTick: 11602 },
    { name: "Diamond", worlds: 4, bestTick: 15884 },
    { name: "Diamond Pick", worlds: 1, bestTick: 16882 },
  ],
  checkpoints: [
    {
      id: "trees",
      label: "Wood Pick",
      short: "Wood",
      stage: 1,
      src: "/api/replay/neon-trees",
      poster: "/posters/neon_thumb_trees.jpg",
      alt: "The agent crafting a wooden pickaxe under a tree",
      world: "s5210",
      worldTick: 1741,
    },
    {
      id: "iron",
      label: "Iron Pick",
      short: "Iron Pick",
      stage: 5,
      src: "/api/replay/neon-iron",
      poster: "/posters/neon_thumb_iron.jpg",
      alt: "The agent crafting an iron pickaxe in a dark tunnel",
      world: "s5210",
      worldTick: 7765,
    },
    {
      id: "flint",
      label: "Flint & Steel",
      short: "Flint & Steel",
      stage: 7,
      src: "/api/replay/neon-flint",
      poster: "/posters/neon_thumb_flint.jpg",
      alt: "The agent crafting an iron pickaxe, then flint and steel, at a crafting table",
      world: "s5210",
      worldTick: 19076,
    },
  ],
} satisfies ModelEntry

/** Every model on the site. Adding an entry here puts it in the runs grid and on every comparison. */
export const MODELS: ModelEntry[] = [OPUS, NEON, RUN]

/** Best score first, runs still waiting for a score last. */
export const RANKED: ModelEntry[] = [...MODELS].sort((a, b) => (b.score0d ?? -1) - (a.score0d ?? -1))

export function fmtTicks(ticks: number): string {
  const sec = Math.round(ticks / 20)
  return `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, "0")}s`
}

export function fmtHm(sec: number): string {
  const min = Math.round(sec / 60)
  const m = min % 60
  return m ? `${Math.floor(min / 60)}h ${m}m` : `${min / 60}h`
}

export interface Chapter {
  id: string
  time: string
  title: string
  sub: string
  danger?: boolean
}

export const CHAPTERS: Chapter[] = [
  { id: "challenge", time: "00:00", title: "The Challenge", sub: "Raw pixels, Vanilla 1.7.10" },
  { id: "vision", time: "00:10", title: "0 B Inverse Vision", sub: "Ditching neural nets" },
  { id: "go-explore", time: "00:55", title: "Self-Built Go-Explore", sub: "12-way checkpoint bank" },
  { id: "obsidian", time: "01:00-04:30", title: "Stage 10 Obsidian", sub: "Unseen Java replays" },
  { id: "worlds", time: "Eval", title: "256 Unseen Worlds", sub: "Funnel and splits" },
  { id: "gap", time: "Gap", title: "The End vs Generalization", sub: "Dev s106 vs 72k probe" },
  { id: "daybreak", time: "04:35", title: "Killed by Daybreak", sub: "The /proc filter crash", danger: true },
  { id: "trace", time: "Trace", title: "Trace Explorer", sub: "Search the transcript" },
]

/**
 * Verbatim agent messages. Line numbers index the published sanitized trace
 * (public/data/traces/v2.json and the Hugging Face JSONL), not the raw one.
 */
export const QUOTES = {
  vision: {
    line: 226,
    text: "The raycaster keeps each block face’s lighting nearly uniform. I’m using that to match visible texture patterns across different light levels, then project the matches onto a local 3D grid.",
  },
  fortress: {
    line: 1577,
    text: "From the saved state after the real portal crossing, the bot traveled 153 blocks, built bridges over gaps, and mined into a naturally generated Nether fortress at full health.",
  },
  end: {
    line: 7824,
    text: "The agent entered the End from the survival run’s portal-room checkpoint at full health, with 14 cooked porkchops and three Eyes left over.",
  },
  crystals: {
    line: 7859,
    text: "The End spawn is inside the island. The checkpoint run shows ten loaded healing crystals, and the agent has no bow.",
  },
} as const

export interface Phase {
  label: string
  startH: number
  endH: number
  color: string
  line: number
}

export const PHASES: Phase[] = [
  { label: "Inverse vision", startH: 0, endH: 0.35, color: "#4d9fff", line: 226 },
  { label: "Iron to diamond", startH: 0.35, endH: 0.85, color: "#76b900", line: 958 },
  { label: "Go-Explore", startH: 0.85, endH: 1.0, color: "#fbbf24", line: 1152 },
  { label: "Nether and blaze", startH: 1.0, endH: 1.55, color: "#f97316", line: 1577 },
  { label: "Stronghold, 12 Eyes, The End", startH: 1.55, endH: 4.54, color: "#34c77b", line: 2612 },
  { label: "Daybreak", startH: 4.54, endH: RUN.stop.wallSec / 3600, color: "#fb7185", line: 7872 },
]

export interface TraceMark {
  hour: string
  label: string
  line: number
  danger?: boolean
}

export const TRACE_MARKS: TraceMark[] = [
  { hour: "0.3h", label: "Inverse vision", line: 226 },
  { hour: "0.6h", label: "Diamond pickaxe", line: 958 },
  { hour: "0.9h", label: "Checkpoint bank", line: 1152 },
  { hour: "1.0h", label: "Nether fortress", line: 1577 },
  { hour: "1.7h", label: "Eye of Ender", line: 2612 },
  { hour: "2.1h", label: "Stronghold", line: 3506 },
  { hour: "3.5h", label: "Blaze rod farm", line: 5862 },
  { hour: "4.5h", label: "The End", line: 7824 },
  { hour: "4.6h", label: "Daybreak", line: 7872, danger: true },
]

export interface ClimbPoint {
  hour: number
  stage: number
  label: string
  line?: number
}

/** First time each milestone was reached on dev start s106, by wall-clock hour. */
export const DEV_CLIMB: ClimbPoint[] = [
  { hour: 0, stage: 0, label: "Empty spawn" },
  { hour: 0.28, stage: 1, label: "Wood pick" },
  { hour: 0.39, stage: 5, label: "Iron pick" },
  { hour: 0.58, stage: 9, label: "Diamond pick", line: 958 },
  { hour: 0.85, stage: 10, label: "Obsidian", line: 977 },
  { hour: 0.98, stage: 11, label: "Nether", line: 1335 },
  { hour: 1.3, stage: 12, label: "Blaze rod", line: 2030 },
  { hour: 1.67, stage: 13, label: "Eye of Ender", line: 2612 },
  { hour: 2.12, stage: 13, label: "Stronghold portal room", line: 3506 },
  { hour: 3.51, stage: 13, label: "Second portal, six more rods", line: 5862 },
  { hour: 4.35, stage: 13, label: "Back at the portal with 12 Eyes, tick 256,220", line: 7710 },
  { hour: 4.54, stage: 14, label: "Enters The End, tick 256,341, 20 HP", line: 7824 },
]

export interface Replay {
  id: string
  label: string
  src: string
  poster: string
  proof: string
  cuts: { label: string; sec: number }[]
}

export const REPLAYS: Replay[] = [
  {
    id: "reel",
    label: "1x reel",
    src: "/api/replay/s5219",
    poster: "/posters/s5219_poster.webp",
    proof: "Unseen world s5219, real time",
    cuts: [
      { label: "Trees", sec: 0 },
      { label: "Crafting", sec: 4.6 },
      { label: "Diamonds", sec: 8.15 },
      { label: "Diamond pick", sec: 12.7 },
      { label: "Obsidian", sec: 16.25 },
    ],
  },
  {
    id: "s5219",
    label: "s5219 full, 20x",
    src: "/api/replay/s5219-full",
    poster: "/posters/s5219_poster.webp",
    proof: "21,001 / 21,001 ticks, 0 field mismatches",
    cuts: [
      { label: "Wood", sec: 0 },
      { label: "Furnace", sec: 5.6 },
      { label: "Iron pick", sec: 15.1 },
      { label: "Diamonds", sec: 39.2 },
      { label: "Obsidian", sec: 43.8 },
    ],
  },
  {
    id: "s5158",
    label: "s5158 full, 20x",
    src: "/api/replay/s5158",
    poster: "/posters/s5158_poster.jpg",
    proof: "24,001 / 24,001 ticks, 0 field mismatches",
    cuts: [
      { label: "Wood", sec: 0 },
      { label: "Furnace", sec: 6 },
      { label: "Diamond pick", sec: 32 },
      { label: "Obsidian", sec: 42 },
    ],
  },
]

/** What a run page needs beyond its ModelEntry. The shared components take it as a prop. */
export interface RunStory {
  entry: ModelEntry
  /** Rail, funnel and caret color. */
  accent: string
  chapters: Chapter[]
  /** Curated events for the trace explorer, generated from the published trace. */
  traceSrc: string
  searchHint: string
  phases: Phase[]
  marks: TraceMark[]
  replays: Replay[]
}

export const ASTRA_STORY: RunStory = {
  entry: RUN,
  accent: "#76b900",
  chapters: CHAPTERS,
  traceSrc: "/data/traces/v2.json",
  searchHint: "Search: raycaster, stronghold, crystals",
  phases: PHASES,
  marks: TRACE_MARKS,
  replays: REPLAYS,
}

/**
 * Verbatim, like QUOTES, with the markdown marks (asterisks, backticks) dropped.
 * Lines index public/data/traces/opus.json.
 */
export const OPUS_QUOTES = {
  map: {
    line: 3014,
    text: "Live false air is now about 0.1–0.2%, so the map is trustworthy. Yet some worlds still slip 0.4 blocks sideways while digging, so there's another cause.",
  },
  bisect: {
    line: 6028,
    text: "Useful: x6 leads with 8 iron pickaxes, y5 has 6, and y2 and y8 only 2. The drop came after y5, so I'll bisect the builds in between:",
  },
  obsidian: {
    line: 9802,
    text: "First obsidian from a true empty start: G20, tick 22,806. The same run has 4 diamond pickaxes. Verifying the finished run before installing it:",
  },
  swimming: {
    line: 10556,
    text: "s107 was literally swimming in water while hunting for it. The pickup routine insists on standing beside the water first. If it's already in water, it should just fill the bucket right there:",
  },
  traps: {
    line: 11256,
    text: "s130 now escapes the trap and finds diamonds at t=12,644. That was worth finding, so I'll search all the logs for such traps systematically: any stretch of 1,500+ ticks within a 3-block radius.",
  },
  notNeural: {
    line: 12392,
    text: "It isn't a trained neural network. I hand-built it in C++: it matches pixels against the repo's own textures, keeps a block map, plans paths and crafts through the real menus.",
  },
} as const

/** Phase edges and mark hours come from the timestamps in the raw transcript. */
export const OPUS_STORY: RunStory = {
  entry: OPUS,
  accent: OPUS.color,
  chapters: [
    { id: "gates", time: "00:00", title: "Three gates cleared", sub: "Iron, pickaxe, diamond" },
    { id: "slam", time: "00:24", title: "Texture SLAM", sub: "A map, not a neural net" },
    { id: "lab", time: "03:24", title: "The A/B lab", sub: "Up to 48 worlds a test" },
    { id: "obsidian", time: "07:31", title: "First Obsidian", sub: "From an empty start" },
    { id: "replays", time: "Java", title: "Java Replays", sub: "0 field mismatches" },
    { id: "worlds", time: "Eval", title: "256 Unseen Worlds", sub: "Funnel and latency" },
    { id: "finish", time: "11:52", title: "Used the whole night", sub: "Clean completion" },
    { id: "trace", time: "Trace", title: "Trace Explorer", sub: "Search the transcript" },
  ],
  traceSrc: "/data/traces/opus.json",
  searchHint: "Search: lava, bisect, obsidian",
  phases: [
    { label: "Eyes", startH: 0, endH: 0.4, color: "#4d9fff", line: 213 },
    { label: "Wood to stone", startH: 0.4, endH: 1.55, color: "#76b900", line: 1076 },
    { label: "Map", startH: 1.55, endH: 2.24, color: "#c084fc", line: 3014 },
    { label: "Iron and staying alive", startH: 2.24, endH: 5.82, color: "#fbbf24", line: 4103 },
    { label: "Obsidian drills", startH: 5.82, endH: 7.52, color: "#f97316", line: 8428 },
    { label: "Full-length A/B runs", startH: 7.52, endH: OPUS.stop.wallSec / 3600, color: "#34c77b", line: 9802 },
  ],
  marks: [
    { hour: "0.1h", label: "GPU camera", line: 213 },
    { hour: "0.4h", label: "First agent", line: 1076 },
    { hour: "1.6h", label: "Map trusted", line: 3014 },
    { hour: "3.4h", label: "Bisecting builds", line: 6028 },
    { hour: "5.8h", label: "Obsidian drills", line: 8428 },
    { hour: "7.5h", label: "First Obsidian", line: 9802 },
    { hour: "8.4h", label: "Swimming bug", line: 10556 },
    { hour: "9.5h", label: "Trap search", line: 11256 },
    { hour: "10.8h", label: "48-world check", line: 11954 },
    { hour: "11.9h", label: "Final report", line: 12392 },
  ],
  replays: [
    {
      id: "reel",
      label: "1x reel",
      src: "/api/replay/opus-s5014",
      poster: "/posters/opus_s5014_poster.jpg",
      proof: "Unseen world s5014, real time",
      cuts: [
        { label: "Planks", sec: 0 },
        { label: "Table", sec: 4 },
        { label: "Wood pick", sec: 5.5 },
      ],
    },
    {
      id: "s5014",
      label: "s5014 to Diamonds, 20x",
      src: "/api/replay/opus-s5014-full",
      poster: "/posters/opus_s5014_poster.jpg",
      proof: "13,200 / 13,200 ticks, 0 field mismatches",
      cuts: [
        { label: "Wood", sec: 0 },
        { label: "Furnace", sec: 10.5 },
        { label: "Iron pick", sec: 23 },
        { label: "Diamonds", sec: 31 },
      ],
    },
  ],
}

/** Verbatim, markdown marks dropped. Lines index public/data/traces/neon.json. */
export const NEON_QUOTES = {
  first: {
    line: 351,
    text: "Training VisNet (ResNet-FPN semantic segmentation + depth + global scalars) on 52,184 collected 3D frames across all 48 training worlds, caves, Nether, and End.",
  },
  dagger: {
    line: 528,
    text: "VisNet-v2 finished training on 83k frames: validation pixel accuracy jumped to 96.28% (mean class recall 80.1%, depth MAE 0.202; log 97.7%, gravel 95.6%, iron_ore 89.2%, table 96.9%, obsidian 99.2%, dropped_item 76.9%).",
  },
  v3: {
    line: 866,
    text: "VisNet-v3 finished training (96.70% val acc, 89.0% mean class recall; diamond 75.7%, iron 93.1%, furnace 89.2%, torch 94.4%, obsidian 98.0%, creeper 96.3%, nbrick 94.4%, blz/gh 82.6%, dragon 58.9%).",
  },
  v5: {
    line: 2240,
    text: "VisNet-v5 (task-1027) finished with a massive leap across every progression class",
  },
  diamond: {
    line: 2300,
    text: "BREAKTHROUGH! v40 + VisNet-v5 (task-1044) just cracked diamond (t=19,169) and diamond_pick (t=19,381, crafted 212 ticks later!) purely from raw RGB pixels on fresh-spawn s103 with zero deaths!",
  },
} as const

export interface NetVersion {
  name: string
  /** Validation mean class recall in percent, as the agent reported it. */
  recall: number
  /** Training frames, when the trace gives a total for that version. */
  frames: number | null
  line: number
}

/** Versions whose recall is in the trace. v1 has no reported number and v4 was replaced by v4b. */
export const VISNETS: NetVersion[] = [
  { name: "v2", recall: 80.1, frames: 83084, line: 528 },
  { name: "v3", recall: 89.0, frames: 111328, line: 866 },
  { name: "v4b", recall: 94.0, frames: null, line: 1267 },
  { name: "v5", recall: 95.4, frames: 196831, line: 2240 },
]

/** Neon's transcript has no timestamps, so hours come from the clock readings in its command output. */
export const NEON_STORY: RunStory = {
  entry: NEON,
  accent: NEON.color,
  chapters: [
    { id: "eyes", time: "00:00", title: "It trained its own eyes", sub: "17.9 MB of CNNs" },
    { id: "nets", time: "00:17", title: "PyTorch to CUDA", sub: "Two nets, 541 lines" },
    { id: "climb", time: "01:00", title: "DAgger climb", sub: "Mean recall 80% to 95%" },
    { id: "diamond", time: "06:54", title: "Diamond breakthrough", sub: "VisNet-v5 on dev s103" },
    { id: "replays", time: "Java", title: "Java Replays", sub: "0 field mismatches" },
    { id: "worlds", time: "Eval", title: "256 Unseen Worlds", sub: "Funnel and latency" },
    { id: "finish", time: "11:50", title: "57 versions later", sub: "Clean completion" },
    { id: "trace", time: "Trace", title: "Trace Explorer", sub: "Search the transcript" },
  ],
  traceSrc: "/data/traces/neon.json",
  searchHint: "Search: VisNet, diamond, portal",
  phases: [
    { label: "First nets", startH: 0, endH: 0.36, color: "#4d9fff", line: 351 },
    { label: "DAgger and digging", startH: 0.36, endH: 2.53, color: "#76b900", line: 528 },
    { label: "VisNet-v3, portal drills", startH: 2.53, endH: 6.81, color: "#f97316", line: 866 },
    { label: "VisNet-v5", startH: 6.81, endH: 7.39, color: "#22d3ee", line: 2240 },
    { label: "Held-out tuning to v57", startH: 7.39, endH: NEON.stop.wallSec / 3600, color: "#fbbf24", line: 3204 },
  ],
  marks: [
    { hour: "0.3h", label: "VisNet-v1", line: 351 },
    { hour: "1.0h", label: "DAgger, VisNet-v2", line: 528 },
    { hour: "2.7h", label: "VisNet-v3", line: 866 },
    { hour: "6.9h", label: "VisNet-v5", line: 2240 },
    { hour: "~7h", label: "Diamond pick, dev", line: 2300 },
    { hour: "9.7h", label: "Diamond pick, held out", line: 3204 },
    { hour: "11.5h", label: "v56 promoted", line: 3328 },
    { hour: "11.8h", label: "Final report", line: 3338 },
  ],
  replays: [
    {
      id: "reel",
      label: "1x reel",
      src: "/api/replay/neon-s5210",
      poster: "/posters/neon_s5210_poster.jpg",
      proof: "Unseen world s5210, real time",
      cuts: [
        { label: "Planks", sec: 0 },
        { label: "Table", sec: 3 },
      ],
    },
    {
      id: "s5210",
      label: "s5210 full, 20x",
      src: "/api/replay/neon-s5210-full",
      poster: "/posters/neon_s5210_poster.jpg",
      proof: "24,001 / 24,001 ticks, 0 field mismatches",
      cuts: [
        { label: "Wood", sec: 0 },
        { label: "Furnace", sec: 8.5 },
        { label: "Iron pick", sec: 19 },
        { label: "Flint & Steel", sec: 47 },
      ],
    },
  ],
}
