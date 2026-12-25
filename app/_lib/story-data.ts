import { NEON, OPUS, RANKED, RUN, fmtHm, type ModelEntry } from "./benchmark-data"
import worlds from "./worlds.json"

/** The newest release. /card and /embed show it. Change this line on launch day. */
export const FEATURED: ModelEntry = OPUS

export const slugOf = (e: ModelEntry) => e.href.replace("/runs/", "")
export const bySlug = (slug: string) => RANKED.find((e) => slugOf(e) === slug)
/** The short name people say: Opus, Neon, Astra. */
export const nick = (e: ModelEntry) => e.model.match(/[A-Za-z]+(?=( [\d.]+)?$)/)?.[0] ?? e.model
export const wasStopped = (e: ModelEntry) => e.stop.kind !== "completed" && e.stop.kind !== "time_limit"

/**
 * Zero-death stage per unseen world, -1 where the agent died, in the same seed
 * order for every model. Written by benchmarks/rl/tools/export_worlds.py, which
 * checks it against the sweep JSONs.
 */
export const worldStages = (e: ModelEntry): number[] => (worlds.stages as Record<string, number[]>)[slugOf(e)]

const reached = (e: ModelEntry, stage: number) => worldStages(e).filter((s) => s >= stage).length

/** The wall of 256 worlds loses blocks at each of these steps. */
export const WALL_STEPS: { stage: number; line: string }[] = [
  { stage: -1, line: "worlds it had never seen" },
  { stage: 0, line: "worlds survived" },
  { stage: 1, line: "made a wooden pickaxe" },
  { stage: 5, line: "made an iron pickaxe" },
  { stage: 8, line: "found diamonds" },
  { stage: 10, line: "mined obsidian" },
]
export const wallCount = reached

/**
 * Each task only counts the worlds that got as far as starting it, so a model
 * that dies early is not also marked down for every task after that.
 */
export const TASKS: { id: string; label: string; among: string; from: number; to: number }[] = [
  { id: "alive", label: "Stay alive", among: "of all 256 worlds", from: -1, to: 0 },
  { id: "tools", label: "Get first tools", among: "of worlds it survived", from: 0, to: 1 },
  { id: "iron", label: "Make iron tools", among: "of worlds with a wooden pickaxe", from: 1, to: 5 },
  { id: "diamonds", label: "Find diamonds", among: "of worlds with an iron pickaxe", from: 5, to: 8 },
]

export interface TaskResult {
  entry: ModelEntry
  hit: number
  of: number
  rate: number
  /** Not measurably below the best rate: two-proportion z under 1.96. */
  level: boolean
}

export function taskResults(task: (typeof TASKS)[number]): TaskResult[] {
  const rows = RANKED.map((entry) => {
    const hit = reached(entry, task.to)
    const of = reached(entry, task.from)
    return { entry, hit, of, rate: of ? hit / of : 0 }
  })
  const best = rows.reduce((a, b) => (b.rate > a.rate ? b : a))
  return rows.map((r) => {
    const pool = (r.hit + best.hit) / (r.of + best.of || 1)
    const se = Math.sqrt(pool * (1 - pool) * (1 / (r.of || 1) + 1 / (best.of || 1)))
    return { ...r, level: r === best || (se > 0 && (best.rate - r.rate) / se < 1.96) }
  })
}

export type Visual = "map" | "train" | "light"

export interface StoryCopy {
  /** The breakthrough, in one short line. */
  headline: string
  /** What to compare it with. */
  sub: string
  approach: string
  steps: [string, string, string]
  visual: Visual
  /** The approach in one sentence, for the scene that puts all models together. */
  oneLine: string
  carries: string
  /** What the task board shows about this model. */
  verdict: string
  hardware: string
}

const others = (e: ModelEntry) => RANKED.filter((m) => m !== e)

const COPY: Record<string, StoryCopy> = {
  [OPUS.href]: {
    headline: `Diamonds in ${reached(OPUS, 8)} unseen worlds.`,
    sub: `The next best model managed ${Math.max(...others(OPUS).map((m) => reached(m, 8)))}.`,
    approach: "It draws itself a map.",
    steps: ["Match each pixel to a block texture", "Build a 3D map from the matches", "Plan a path to what it needs"],
    visual: "map",
    oneLine: "Matches textures, maps the world in 3D, plans a path.",
    carries: "1.3 MB of tables",
    verdict: "Never behind.",
    hardware: "H100 SXM5",
  },
  [NEON.href]: {
    headline: "It taught itself to see.",
    sub: "The only model here that trained neural nets.",
    approach: "It trained its own eyes.",
    steps: ["Play, and label every frame", "Train a net to name each block", "Let hand-written skills act on it"],
    visual: "train",
    oneLine: "Trains neural nets to name every block, then runs hand-written skills.",
    carries: "17.9 MB of neural nets",
    verdict: "Level until iron.",
    hardware: "H100 PCIe",
  },
  [RUN.href]: {
    headline: "It gave up on neural nets in 10 minutes.",
    sub: `Then it mined obsidian in ${reached(RUN, 10)} unseen worlds. Nobody has gone deeper.`,
    approach: "It deletes the dark.",
    steps: ["Divide the light out of the frame", "Match what is left to a texture", "Save good runs, then branch 12 tries"],
    visual: "light",
    oneLine: "Divides out the light, matches textures, practices from its own save points.",
    carries: "0 bytes of weights",
    verdict: "Mines well, dies often.",
    hardware: "H100 PCIe",
  },
}

export const storyOf = (e: ModelEntry): StoryCopy => COPY[e.href]

/** How the score compares, in words that stay true when a new model lands. */
export function scoreLine(e: ModelEntry): string {
  const rank = RANKED.indexOf(e)
  if (e.score0d === null) return "Score pending."
  const next = RANKED[1]?.score0d
  if (rank === 0) return next ? `${(e.score0d / next).toFixed(1)}x the next best.` : "The first score."
  const nth = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"][rank] ?? `Number ${rank + 1}`
  if (wasStopped(e)) return `${nth}, on ${Math.round((e.stop.wallSec / e.stop.budgetSec) * 100)}% of the clock.`
  return `${nth} of ${["zero", "one", "two", "three", "four", "five", "six"][RANKED.length] ?? RANKED.length}.`
}

export const stopLine = (e: ModelEntry) => `Stopped at ${fmtHm(e.stop.wallSec)} by ${e.stop.reason}`
