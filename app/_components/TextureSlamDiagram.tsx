import { arrowHead, iso, roughLine, starburst, type Pt } from "../_lib/sketch"
import {
  AMBER,
  BLUE,
  DIM,
  Fade,
  Flow,
  GREEN,
  INK,
  Note,
  SketchArrow,
  SketchBox,
  SketchFigure,
  Stroke,
  Voxel,
} from "./Sketch"

// Stone face as an 8x8 texel pattern, and two block faces it does not match.
const STONE = ["01101120", "12011011", "01120110", "20110211", "11011101", "01201120", "11012011", "20110110"]
const DIRT = ["02120312", "13021203", "20312021", "03120213", "21302130", "12031202", "30212031", "02130213"]
const COAL = ["11011011", "13301101", "11330011", "01101331", "10011330", "13301101", "01330110", "11011011"]
const STONE_COLORS = ["#6b6e73", "#7d8085", "#8f9297"]
const DIRT_COLORS = ["#6b4a2e", "#7b5a38", "#8f6b45", "#5a3d26"]
const COAL_COLORS = ["#6b6e73", "#83868b", "#8f9297", "#1c1d20"]

function Face({ rows, x, y, size, colors }: { rows: string[]; x: number; y: number; size: number; colors: string[] }) {
  const t = size / 8
  return rows.flatMap((row, r) =>
    [...row].map((c, i) => (
      <rect key={`${r}-${i}`} x={x + i * t} y={y + r * t} width={t + 0.4} height={t + 0.4} fill={colors[Number(c)]} />
    )),
  )
}

const EYE: Pt = [84, 208]
const HITS: Pt[] = [
  [228, 84],
  [262, 118],
  [228, 152],
]

const MAP_AT: Pt = [631, 566]
const MAP_SIZE = 32
const MAP: [number, number, number][] = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0],
  [2, 0, 0],
  [1, 1, 0],
  [0, 2, 0],
  [0, 0, 1],
  [1, 0, 1],
  [0, 0, 2],
]

/** Collision box of the player: 0.6 wide, 1.8 tall, standing on the map. */
function PlayerBox() {
  const p = (x: number, y: number, z: number) => iso(MAP_AT, MAP_SIZE, 1.2 + x * 0.6, 1.2 + y * 0.6, 1 + z * 1.8)
  const [a, b, c, d] = [p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), p(0, 1, 1)]
  const [e, f, g] = [p(1, 1, 1), p(1, 0, 1), p(0, 0, 1)]
  const hull = [a, b, c, f, g, d].map((q) => q.map((n) => n.toFixed(1)).join(",")).join(" ")
  return (
    <>
      <Fade at={2000}>
        <polygon points={hull} fill={AMBER} fillOpacity={0.3} />
      </Fade>
      <Stroke d={roughLine([a, b, c, f, g, d, a], 141, 0.8)} color={AMBER} width={2.4} at={2000} />
      <Stroke d={roughLine([d, e, f], 142, 0.8)} color={AMBER} width={2.4} at={2100} />
      <Stroke d={roughLine([e, b], 143, 0.8)} color={AMBER} width={2.4} at={2100} />
    </>
  )
}

const PATH_AT: Pt = [172, 534]
const PATH_SIZE = 24
// A staircase down to the ore, back to front.
const STEPS: { at: [number, number, number]; color: string }[] = [
  { at: [-1, 0, 2], color: "#83868b" },
  { at: [0, 0, 1], color: "#83868b" },
  { at: [1, 0, 0], color: "#83868b" },
  { at: [2, 0, -1], color: "#83868b" },
  { at: [3, 0, -2], color: "#3fc7cf" },
]

export function TextureSlamDiagram() {
  const route = STEPS.map(({ at: [x, y, z] }) => iso(PATH_AT, PATH_SIZE, x + 0.5, y + 0.5, z + 1))
  const goal = route[route.length - 1]

  return (
    <SketchFigure
      width={820}
      height={960}
      label="Texture SLAM pipeline: a ray through every pixel of a 427 by 240 frame is matched against known block textures, the hits build a 3D block map with the player's collision box inside it, and a 3D A-star search plans the path that becomes the next raw input. Zero neural nets, 1.3 megabytes of lookup tables."
    >
      {/* 1. rays through the frame */}
      <SketchBox x={30} y={30} w={330} h={270} seed={101} />
      <Fade at={200}>
        <Face rows={STONE} x={210} y={62} size={112} colors={STONE_COLORS} />
      </Fade>
      <Stroke d={roughLine([[EYE[0] - 26, 150], [EYE[0], 134], [EYE[0] + 26, 150], [EYE[0], 166], [EYE[0] - 26, 150]], 111, 1.2)} at={300} />
      <Fade at={400}>
        <circle cx={EYE[0]} cy={150} r={7} fill={INK} />
      </Fade>
      {HITS.map((h, i) => (
        <g key={i}>
          <Stroke d={roughLine([[EYE[0] + 32, 150], h], 112 + i, 0.8, 1)} color={GREEN} width={2.4} at={500 + i * 120} />
          <Fade at={700 + i * 120}>
            <circle cx={h[0]} cy={h[1]} r={5} fill={GREEN} />
          </Fade>
        </g>
      ))}
      <Note x={195} y={238} size={38} at={250}>
        a ray per pixel
      </Note>
      <Note x={195} y={276} size={30} color={DIM} at={300}>
        427x240 RGB
      </Note>

      <SketchArrow from={[374, 150]} via={[412, 100]} to={[452, 146]} seed={121} at={800} />

      {/* 2. texture match */}
      <SketchBox x={466} y={30} w={330} h={270} seed={102} at={1000} />
      <Fade at={1150}>
        <Face rows={DIRT} x={492} y={82} size={78} colors={DIRT_COLORS} />
        <Face rows={STONE} x={592} y={82} size={78} colors={STONE_COLORS} />
        <Face rows={COAL} x={692} y={82} size={78} colors={COAL_COLORS} />
      </Fade>
      <Stroke
        d={roughLine([[585, 75], [677, 75], [677, 167], [585, 167], [585, 75]], 131, 2)}
        color={GREEN}
        width={3.4}
        at={1400}
      />
      <Note x={631} y={238} size={38} at={1200}>
        match the texture
      </Note>
      <Note x={631} y={276} size={30} color={DIM} at={1250}>
        blocks + menu icons
      </Note>

      <SketchArrow from={[700, 316]} via={[762, 366]} to={[704, 414]} seed={122} at={1500} />

      {/* 3. map and body */}
      <SketchBox x={466} y={430} w={330} h={270} seed={103} at={1700} />
      <Fade at={1850}>
        {MAP.map((at) => (
          <Voxel key={at.join()} origin={MAP_AT} size={MAP_SIZE} at={at} color="#83868b" />
        ))}
      </Fade>
      <PlayerBox />
      <Note x={631} y={678} size={38} at={1900}>
        3D map + body box
      </Note>

      <SketchArrow from={[452, 560]} via={[412, 610]} to={[374, 564]} seed={123} at={2300} />

      {/* 4. planner */}
      <SketchBox x={30} y={430} w={330} h={270} seed={104} at={2500} />
      <Fade at={2650}>
        {STEPS.map((v) => (
          <Voxel key={v.at.join()} origin={PATH_AT} size={PATH_SIZE} {...v} />
        ))}
      </Fade>
      <Flow d={`M${route.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}`} color={GREEN} at={2900} />
      <Stroke d={arrowHead(goal, route[route.length - 2], 151, 13)} color={GREEN} width={2.8} at={3000} />
      <Note x={195} y={678} size={38} at={2700}>
        3D A* path
      </Note>

      {/* one input a tick, then a new frame */}
      <SketchArrow from={[140, 416]} via={[104, 366]} to={[140, 316]} seed={124} color={BLUE} at={3100} />
      <Note x={164} y={376} size={32} color={BLUE} anchor="start" at={3200}>
        one raw input a tick
      </Note>

      {/* payoff */}
      <SketchArrow from={[195, 716]} via={[206, 800]} to={[268, 826]} seed={125} at={3200} />
      <Fade at={3400}>
        <path d={starburst(490, 842, 226, 104, 17, 6)} fill={AMBER} fillOpacity={0.12} />
      </Fade>
      <Stroke d={starburst(490, 842, 226, 104, 17, 6)} color={AMBER} width={2.6} at={3400} />
      <Note x={490} y={842} size={48} color="#ffffff" at={3600}>
        0 neural nets
      </Note>
      <Note x={490} y={882} size={32} color={AMBER} at={3700}>
        1.3 MB of tables
      </Note>
    </SketchFigure>
  )
}
