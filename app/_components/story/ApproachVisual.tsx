import type { CSSProperties, ReactNode } from "react"
import { arrowHead, inkSpline, iso, type Pt } from "../../_lib/sketch"
import { VISNETS } from "../../_lib/benchmark-data"
import type { Visual } from "../../_lib/story-data"
import { noise, texUrl, type Tex } from "./pixels"

const GOLD = "#f5b84c"

/** Goes 0 to 1 while the scene's own progress --t goes from a to b. */
const ramp = (a: number, b: number) => `clamp(0, calc((var(--t) - ${a.toFixed(4)}) / ${(b - a).toFixed(4)}), 1)`
const show = (a: number, b = a + 0.03): CSSProperties => ({ opacity: ramp(a, b) })

/** One third of the scene. Hard cuts between thirds would flash, so they cross over quickly. */
function Phase({ n, children }: { n: 0 | 1 | 2; children: ReactNode }) {
  const from = n / 3
  const to = (n + 1) / 3
  const style: CSSProperties = {
    opacity:
      n === 0
        ? `calc(1 - ${ramp(to - 0.02, to + 0.01)})`
        : n === 2
          ? ramp(from, from + 0.03)
          : `calc(${ramp(from, from + 0.03)} - ${ramp(to - 0.02, to + 0.01)})`,
  }
  return <g style={style}>{children}</g>
}

function Pen({ d, a, b, color = GOLD, width = 3 }: { d: string; a: number; b: number; color?: string; width?: number }) {
  return (
    <path
      d={d}
      pathLength={1}
      stroke={color}
      strokeWidth={width}
      strokeDasharray="1 1.1"
      style={{ strokeDashoffset: `calc(1.02 * (1 - ${ramp(a, b)}))`, opacity: ramp(a, a + 0.005) }}
    />
  )
}

function Label({ x, y, size = 21, color = "#e4e4e7", children, style }: { x: number; y: number; size?: number; color?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={500} fill={color} stroke="none" textAnchor="middle" style={style}>
      {children}
    </text>
  )
}

const mix = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(Math.min(255, c * k))).join(" ")})`
}

/** A real block or item face. `light` under 1 puts it in the dark. */
function Face({ x, y, size, tex, light = 1 }: { x: number; y: number; size: number; tex: Tex; light?: number }) {
  return (
    <>
      <image href={texUrl(tex)} x={x} y={y} width={size + 0.3} height={size + 0.3} style={{ imageRendering: "pixelated" }} />
      {light < 1 && <rect x={x} y={y} width={size + 0.3} height={size + 0.3} stroke="none" fill="#060403" fillOpacity={1 - light} />}
    </>
  )
}

/** One textured block. Draw a pile back to front. */
function Block({ at: [x, y, z], top, side }: { at: [number, number, number]; top: Tex; side: Tex }) {
  const p = (dx: number, dy: number, dz: number) => iso(ORIGIN, CUBE, x + dx, y + dy, z + dz)
  const faces: { tex: Tex; o: Pt; u: Pt; v: Pt; shade: number }[] = [
    { tex: side, o: p(0, 1, 1), u: p(1, 1, 1), v: p(0, 1, 0), shade: 0.22 },
    { tex: side, o: p(1, 1, 1), u: p(1, 0, 1), v: p(1, 1, 0), shade: 0.45 },
    { tex: top, o: p(0, 0, 1), u: p(1, 0, 1), v: p(0, 1, 1), shade: 0 },
  ]
  return faces.map(({ tex, o, u, v, shade }, i) => (
    <g key={i} transform={`matrix(${[u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1]].map((n) => (n / 16).toFixed(4)).join(" ")} ${o[0].toFixed(2)} ${o[1].toFixed(2)})`}>
      <image href={texUrl(tex)} width={16.2} height={16.2} style={{ imageRendering: "pixelated" }} />
      {shade > 0 && <rect width={16.2} height={16.2} stroke="none" fill="#000" fillOpacity={shade} />}
    </g>
  ))
}

// The little cave every model looks at: 0 stone, 1 diamond, 2 dirt, 3 sky.
const CAVE = [
  "3333333333333333",
  "2333333333333322",
  "2222333333322222",
  "0022223332222000",
  "0000002222000000",
  "0000000000000110",
  "0001000000000100",
  "0000000000000000",
]
const PHOTO: (Tex | null)[] = ["stone", "diamond_ore", "dirt", null]
const SKY = "#7ba4ff"
const NAMES = ["#5b61c9", "#f59e0b", "#2fb863", "#1597d1"]

/** The cave as the game draws it. */
function Photo({ x, y, cell }: { x: number; y: number; cell: number }) {
  return CAVE.flatMap((row, r) =>
    [...row].map((c, k) => {
      const tex = c === "2" && (r === 0 || CAVE[r - 1][k] === "3") ? "grass_side" : PHOTO[Number(c)]
      const at = { x: x + k * cell, y: y + r * cell }
      return tex ? (
        <Face key={`${r}-${k}`} {...at} size={cell} tex={tex} />
      ) : (
        <rect key={`${r}-${k}`} {...at} width={cell + 0.3} height={cell + 0.3} stroke="none" fill={SKY} />
      )
    }),
  )
}

/** The same cave as labels, one flat color per kind of block. */
function Cave({ x, y, cell, colors, wrong, style }: { x: number; y: number; cell: number; colors: string[]; wrong?: (i: number) => string | undefined; style?: (i: number) => CSSProperties }) {
  return CAVE.flatMap((row, r) =>
    [...row].map((c, k) => {
      const i = r * 16 + k
      return (
        <rect
          key={i}
          x={x + k * cell}
          y={y + r * cell}
          width={cell + 0.3}
          height={cell + 0.3}
          stroke="none"
          fill={wrong?.(i) ?? mix(colors[Number(c)], 0.86 + noise(k, r, 5) * 0.28)}
          style={style?.(i)}
        />
      )
    }),
  )
}

/* Opus: textures, then a 3D map, then a path. */

const MATCHES: { tex: Tex; name: string }[] = [
  { tex: "dirt", name: "dirt" },
  { tex: "stone", name: "stone" },
  { tex: "diamond_ore", name: "diamond" },
]

const ORIGIN: Pt = [285, 168]
const CUBE = 34
/** A hillside cut open: heights fall toward the diamond. */
const HILL = [
  [3, 3, 3, 2, 2],
  [3, 3, 2, 2, 1],
  [3, 2, 2, 1, 1],
  [2, 2, 1, 1, 0],
]
const BLOCKS = HILL.flatMap((row, y) => row.flatMap((h, x) => Array.from({ length: h + 1 }, (_, z) => ({ x, y, z, top: z === h }))))
  .sort((a, b) => a.x + a.y - (b.x + b.y) || a.z - b.z)
/** Grass on the hilltop, dirt under it, rock below, and the diamond at the foot. */
function facesOf({ x, y, z, top }: (typeof BLOCKS)[number]): { top: Tex; side: Tex } {
  if (x === 4 && y === 3) return { top: "diamond_ore", side: "diamond_ore" }
  if (z >= 2) return top ? { top: "grass_top", side: "grass_side" } : { top: "dirt", side: "dirt" }
  const r = noise(x, y, z + 50)
  const rock: Tex = r > 0.88 ? "iron_ore" : r > 0.76 ? "coal_ore" : "stone"
  return { top: rock, side: rock }
}
const TRAIL: Pt[] = [
  [0, 0],
  [1, 1],
  [2, 2],
  [3, 2],
  [4, 3],
].map(([x, y]) => iso(ORIGIN, CUBE, x + 0.5, y + 0.5, HILL[y][x] + 1))

function MapVisual() {
  const path = inkSpline(TRAIL, 31, 0)
  return (
    <>
      <Phase n={0}>
        {MATCHES.map((m, i) => {
          const x = 45 + i * 180
          const a = 0.03 + i * 0.09
          return (
            <g key={m.name}>
              <Face x={x} y={70} size={150} tex={m.tex} light={0.35} />
              <g style={show(a, a + 0.05)}>
                <Face x={x} y={70} size={150} tex={m.tex} />
              </g>
              <Pen d={`M${x - 7} 63h164v164h-164z`} a={a} b={a + 0.06} />
              <Label x={x + 75} y={268} size={27} style={show(a + 0.04)}>
                {m.name}
              </Label>
            </g>
          )
        })}
      </Phase>
      <g style={{ opacity: ramp(1 / 3, 0.36) }}>
        {BLOCKS.map((b, i) => {
          const a = 0.35 + (i / BLOCKS.length) * 0.27
          return (
            <g key={`${b.x}${b.y}${b.z}`} style={{ opacity: ramp(a, a + 0.012), transform: `translateY(calc((1 - ${ramp(a, a + 0.03)}) * -26px))` }}>
              <Block at={[b.x, b.y, b.z]} {...facesOf(b)} />
            </g>
          )
        })}
        <Pen d={path.d} a={0.7} b={0.93} width={6} />
        <Pen d={arrowHead(TRAIL[TRAIL.length - 1], path.into, 32, 17)} a={0.93} b={0.97} width={6} />
      </g>
    </>
  )
}

/* Neon: labelled frames, a net that gets better, then skills. */

const SKILLS: Tex[] = ["wood_pickaxe", "iron_pickaxe", "flint_and_steel", "diamond"]

function TrainVisual() {
  const span = 1 / 3 / VISNETS.length
  return (
    <>
      <Phase n={0}>
        <Photo x={44} y={64} cell={15.5} />
        <Photo x={308} y={64} cell={15.5} />
        <Cave x={308} y={64} cell={15.5} colors={NAMES} style={(i) => show(0.03 + ((i % 16) / 16) * 0.2 + ((i >> 4) / 8) * 0.03, 0.06 + ((i % 16) / 16) * 0.2 + ((i >> 4) / 8) * 0.03)} />
        <Label x={168} y={226} size={25}>what it sees</Label>
        <Label x={432} y={226} size={25}>what each block is</Label>
      </Phase>
      <Phase n={1}>
        {VISNETS.map((v, n) => {
          const a = 1 / 3 + n * span
          const last = n === VISNETS.length - 1
          return (
            <g key={v.name} style={{ opacity: last ? ramp(a, a + 0.01) : `calc(${ramp(a, a + 0.01)} - ${ramp(a + span, a + span + 0.01)})` }}>
              {/* The share of wrong cells is the share of blocks that version still misses. */}
              <Cave
                x={156}
                y={44}
                cell={18}
                colors={NAMES}
                wrong={(i) => (noise(i, 3, 90) > v.recall / 100 ? NAMES[(i * 7 + 1) % 4] : undefined)}
              />
              <Label x={300} y={266} size={46} color="#ffffff">{`${v.recall.toFixed(1)}%`}</Label>
              <Label x={300} y={296} size={22} color="#a1a1aa">{`average recall per block type, net ${v.name}`}</Label>
            </g>
          )
        })}
      </Phase>
      <Phase n={2}>
        {SKILLS.map((tex, i) => {
          const x = 36 + i * 142
          const a = 0.69 + i * 0.065
          return (
            <g key={i}>
              <g style={{ opacity: `calc(0.22 + 0.78 * ${ramp(a, a + 0.03)})` }}>
                <Face x={x} y={100} size={102} tex={tex} />
              </g>
              {i > 0 && <Pen d={`M${x - 36} 153Q${x - 20} 143 ${x - 5} 152M${x - 16} 143L${x - 4} 152L${x - 17} 161`} a={a - 0.03} b={a} width={4} />}
            </g>
          )
        })}
        <Label x={300} y={262} size={25}>20 skills, written by hand</Label>
      </Phase>
    </>
  )
}

/* Astra: relight the frame, match it, then branch from save points. */

const ATLAS: Tex[] = [
  "dirt", "stone", "planks_oak", "coal_ore", "grass_top", "iron_ore",
  "sand", "log_oak", "diamond_ore", "obsidian", "gravel", "gold_ore",
]
const ROOT: Pt = [96, 170]
const TRIES = Array.from({ length: 12 }, (_, i): Pt => [330 + noise(i, 2, 14) * 90, 24 + i * 26.5])
const KEEP = 4
const NEXT = Array.from({ length: 6 }, (_, i): Pt => [540, 40 + i * 32])

function LightVisual() {
  const kept = TRIES[KEEP]
  return (
    <>
      <Phase n={0}>
        <Face x={200} y={50} size={200} tex="diamond_ore" light={0.1} />
        <g style={{ clipPath: `inset(0 calc(100% - 100% * ${ramp(0.05, 0.24)}) 0 0)` }}>
          <Face x={200} y={50} size={200} tex="diamond_ore" />
        </g>
        <path
          d="M200 38V262"
          stroke={GOLD}
          strokeWidth={5}
          style={{ transform: `translateX(calc(200px * ${ramp(0.05, 0.24)}))` }}
        />
        <Label x={300} y={290} size={25}>the same frame, relit</Label>
      </Phase>
      <Phase n={1}>
        {ATLAS.map((tex, i) => {
          const x = 62 + (i % 6) * 82
          const y = 62 + ((i / 6) | 0) * 82
          const at = 0.35 + i * 0.022
          return (
            <g key={i}>
              <g style={{ opacity: 0.4 }}>
                <Face x={x} y={y} size={70} tex={tex} />
              </g>
              {i <= 8 && (
                <path
                  d={`M${x - 4} ${y - 4}h78v78h-78z`}
                  stroke={GOLD}
                  strokeWidth={4}
                  style={{ opacity: i === 8 ? ramp(at, at + 0.01) : `calc(${ramp(at, at + 0.008)} - ${ramp(at + 0.022, at + 0.03)})` }}
                />
              )}
              {i === 8 && (
                <g style={show(at, at + 0.03)}>
                  <Face x={x} y={y} size={70} tex={tex} />
                </g>
              )}
            </g>
          )
        })}
        <Label x={300} y={272} size={25} style={show(0.55, 0.58)}>diamond ore</Label>
      </Phase>
      <Phase n={2}>
        {TRIES.map(([x, y], i) => (
          <g key={i}>
            <Pen d={`M${ROOT[0] + 26} ${ROOT[1]}C210 ${ROOT[1]} 220 ${y} ${x - 8} ${y}`} a={0.7 + i * 0.004} b={0.79 + i * 0.004} color={i === KEEP ? GOLD : "#77736c"} width={i === KEEP ? 4 : 2.4} />
            <rect x={x - 6} y={y - 6} width={12} height={12} stroke="none" fill={i === KEEP ? GOLD : "#77736c"} style={show(0.79 + i * 0.004)} />
          </g>
        ))}
        {NEXT.map(([x, y], i) => (
          <Pen key={i} d={`M${kept[0] + 12} ${kept[1]}C${kept[0] + 70} ${kept[1]} ${x - 70} ${y} ${x} ${y}`} a={0.87} b={0.95} color={i === 2 ? GOLD : "#77736c"} width={i === 2 ? 4 : 2.4} />
        ))}
        <g style={show(0.67)}>
          <Face x={ROOT[0] - 27} y={ROOT[1] - 27} size={54} tex="gold_block" />
        </g>
        <Label x={ROOT[0]} y={ROOT[1] + 58} size={24} style={show(0.67)}>save point</Label>
      </Phase>
    </>
  )
}

const VISUALS: Record<Visual, { Draw: () => ReactNode; label: string }> = {
  map: { Draw: MapVisual, label: "Block textures are recognized, stacked into a 3D map, and a gold path runs across the map to a diamond." },
  train: { Draw: TrainVisual, label: "Frames get a label per block, a neural net improves from 80.1 to 95.4 percent recall, and a chain of skills uses it." },
  light: { Draw: LightVisual, label: "A dark frame is relit, matched against known textures, and 12 tries branch out of one save point." },
}

/** Scrubbed by --t on an ancestor: scrolling back takes the drawing apart again. */
export function ApproachVisual({ visual }: { visual: Visual }) {
  const { Draw, label } = VISUALS[visual]
  return (
    <svg viewBox="0 0 600 340" role="img" aria-label={label} className="block h-auto w-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <Draw />
    </svg>
  )
}
