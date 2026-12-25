/** Drawing with the real Minecraft 1.7.10 textures in public/textures (media/extract_textures.py). */

export type Tex =
  | "grass_top" | "grass_side" | "dirt" | "stone" | "gravel" | "cobblestone"
  | "coal_ore" | "iron_ore" | "gold_ore" | "redstone_ore" | "lapis_ore" | "diamond_ore"
  | "obsidian" | "bedrock" | "planks_oak" | "log_oak" | "sand" | "gold_block" | "torch_on"
  | "wood_pickaxe" | "iron_pickaxe" | "flint_and_steel" | "diamond" | "heart"

export const texUrl = (name: Tex) => `/textures/${name}.png`

const loaded = new Map<Tex, Promise<HTMLImageElement>>()
function load(name: Tex): Promise<HTMLImageElement> {
  let p = loaded.get(name)
  if (!p) {
    p = new Promise((done, fail) => {
      const im = new Image()
      im.onload = () => done(im)
      im.onerror = fail
      im.src = texUrl(name)
    })
    loaded.set(name, p)
  }
  return p
}

/** Cheap repeatable noise in 0..1. */
export function noise(x: number, y: number, seed = 0): number {
  let h = Math.imul(x + 101, 374761393) ^ Math.imul(y + 57, 668265263) ^ Math.imul(seed + 7, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Where each ore starts, as a share of the way down, and how much of the rock it takes. */
const ORES: [Tex, number, number][] = [
  ["diamond_ore", 0.62, 0.05],
  ["redstone_ore", 0.58, 0.06],
  ["lapis_ore", 0.5, 0.04],
  ["gold_ore", 0.42, 0.05],
  ["iron_ore", 0.18, 0.08],
  ["coal_ore", 0.14, 0.09],
  ["gravel", 0.14, 0.05],
]

function blockAt(bx: number, by: number, rows: number): Tex {
  if (by === 0) return "grass_side"
  const depth = by / rows
  const rough = depth + (noise(bx, by, 5) - 0.5) * 0.04
  if (rough < 0.1) return "dirt"
  if (rough > 0.965) return "bedrock"
  // Veins: neighbors in the same 2x2 patch mostly share an ore.
  const [vx, vy] = [Math.floor((bx + (by >> 2)) / 2), by >> 1]
  let pick = noise(vx, vy, 9)
  if (noise(bx, by, 11) < 0.75)
    for (const [ore, from, share] of ORES) {
      if (depth > from && pick < share) return ore
      pick -= share
      if (pick < 0) break
    }
  return "stone"
}

/**
 * The column of ground behind the whole story, one canvas pixel per texel, with
 * a shaft dug down the middle for the words. Torches light the rock beside it.
 */
export async function drawGround(
  canvas: HTMLCanvasElement,
  { cols, rows, shaft, screen }: { cols: number; rows: number; shaft: [left: number, right: number]; screen: number },
  stale: () => boolean,
) {
  const names: Tex[] = ["grass_side", "dirt", "stone", "bedrock", "torch_on", ...ORES.map(([n]) => n)]
  const tiles = new Map(await Promise.all(names.map(async (n) => [n, await load(n)] as const)))
  if (stale()) return
  canvas.width = cols
  canvas.height = rows
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  // Blocks line up with the left wall of the shaft, not with the canvas edge.
  const x0 = (Math.round(shaft[0]) % 16) - 16
  const [left, right] = shaft.map((x) => Math.round((x - x0) / 16))
  const [across, down] = [Math.ceil((cols - x0) / 16), Math.ceil(rows / 16)]
  const torches: [number, number][] = []
  for (let i = 0; i * 0.5 * screen < rows; i++) {
    torches.push([i % 2 ? left - 6 : right + 2, Math.round(((i + 0.55) * 0.5 * screen) / 16)])
  }
  for (let by = 0; by < down; by++)
    for (let bx = 0; bx < across; bx++) {
      const wall = bx < left ? left - bx : bx >= right ? bx - right + 1 : 0
      const [x, y] = [x0 + bx * 16, by * 16]
      const torch = torches.some(([a, b]) => a === bx && b === by)
      ctx.drawImage(tiles.get(blockAt(bx, by, down))!, x, y, 16, 16)
      let light = 0.09
      if (wall) {
        light = Math.max(0.3, 0.72 - (wall - 1) * 0.07)
        for (const [a, b] of torches) {
          const d = Math.hypot(a - bx, b - by)
          if (d < 7) light = Math.max(light, 1 - d * 0.11)
        }
      }
      ctx.fillStyle = `rgb(6 4 3 / ${(1 - light).toFixed(3)})`
      ctx.fillRect(x, y, 16, 16)
      if (torch) ctx.drawImage(tiles.get("torch_on")!, x, y, 16, 16)
    }
}

/** 16x16 faces for the wall of worlds, one per step, then dim stone and an empty hole. */
export async function wallTiles(): Promise<HTMLCanvasElement[]> {
  const paint = async (name: Tex, dark = 0, boost = 0) => {
    const im = await load(name)
    const c = document.createElement("canvas")
    c.width = c.height = 16
    const ctx = c.getContext("2d")
    if (!ctx) return c
    ctx.drawImage(im, 0, 0)
    // Obsidian is nearly black, so on a dark wall it needs its own light added on top.
    ctx.globalCompositeOperation = "lighter"
    for (let i = 0; i < boost; i++) ctx.drawImage(im, 0, 0)
    ctx.globalCompositeOperation = "source-over"
    ctx.fillStyle = `rgb(6 4 3 / ${dark})`
    ctx.fillRect(0, 0, 16, 16)
    return c
  }
  return Promise.all([
    paint("grass_top"),
    paint("grass_top"),
    paint("planks_oak"),
    paint("iron_ore"),
    paint("diamond_ore"),
    paint("obsidian", 0, 3),
    paint("stone", 0.76),
    paint("stone", 0.96),
  ])
}
