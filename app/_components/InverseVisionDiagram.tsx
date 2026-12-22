import { roughLine, starburst } from "../_lib/sketch"
import {
  AMBER,
  DIM,
  Fade,
  GREEN,
  Note,
  SketchArrow,
  SketchBox,
  SketchFigure,
  Stroke,
  Voxel,
} from "./Sketch"

// Diamond-ore face as an 8x8 texel pattern: 0 stone, 1 light stone, 2 ore, 3 bright ore.
const ORE = [
  "00010000",
  "02300120",
  "01200010",
  "00001230",
  "03200120",
  "01000000",
  "00023010",
  "00100200",
]
const DARK = ["#17181b", "#1d1f22", "#152a2d", "#1b3437"]
const LIT = ["#74777c", "#8d9095", "#3fc7cf", "#9df4f2"]

function OreFace({ x, y, size, colors }: { x: number; y: number; size: number; colors: string[] }) {
  const t = size / 8
  return ORE.flatMap((row, r) =>
    [...row].map((c, i) => (
      <rect
        key={`${r}-${i}`}
        x={x + i * t}
        y={y + r * t}
        width={t + 0.4}
        height={t + 0.4}
        fill={colors[Number(c)]}
      />
    )),
  )
}

const ATLAS = [
  "#7b5a38", "#5f8f3a", "#83868b", "#3fc7cf", "#c9b27c",
  "#a88254", "#2b2140", "#9a9da2", "#d9a066", "#d0502c",
  "#54585e", "#8c6a3f", "#6b7076", "#e8c84a", "#3b5fc4",
]

const VOXELS: { at: [number, number, number]; color: string }[] = [
  { at: [0, 0, 0], color: "#83868b" },
  { at: [1, 0, 0], color: "#83868b" },
  { at: [0, 1, 0], color: "#83868b" },
  { at: [2, 0, 0], color: "#83868b" },
  { at: [1, 1, 0], color: "#83868b" },
  { at: [0, 2, 0], color: "#83868b" },
  { at: [0, 0, 1], color: "#3fc7cf" },
  { at: [1, 0, 1], color: "#83868b" },
  { at: [0, 1, 1], color: "#83868b" },
]

export function InverseVisionDiagram() {
  return (
    <SketchFigure
      width={820}
      height={960}
      label="Inverse vision pipeline: a raw 427 by 240 RGB frame has its lighting divided out, is matched against the 16 by 16 texture atlas and 312 GUI icons, and becomes a local 3D voxel grid. Zero bytes of weights, 0.27 milliseconds median."
    >
      {/* 1. raw frame */}
      <SketchBox x={30} y={30} w={330} h={270} seed={1} />
      <Fade at={200}>
        <rect x={75} y={58} width={240} height={135} fill="#0a0b0c" />
        <OreFace x={141} y={72} size={108} colors={DARK} />
        <path d="M195 119v14M188 126h14" stroke="#fff" strokeWidth={2} />
      </Fade>
      <Note x={195} y={238} size={38} at={250}>
        raw RGB frame
      </Note>
      <Note x={195} y={276} size={30} color={DIM} at={300}>
        427x240
      </Note>

      <SketchArrow from={[374, 150]} via={[412, 100]} to={[452, 146]} seed={11} at={500} />

      {/* 2. divide lighting */}
      <SketchBox x={466} y={30} w={330} h={270} seed={2} at={700} />
      <Fade at={900}>
        <OreFace x={484} y={86} size={76} colors={DARK} />
        <rect x={593} y={86} width={76} height={76} fill="#26272b" />
        <OreFace x={702} y={86} size={76} colors={LIT} />
        <circle cx={576.5} cy={112} r={3} fill={AMBER} />
        <circle cx={576.5} cy={136} r={3} fill={AMBER} />
      </Fade>
      <Stroke d={roughLine([[567, 124], [586, 124]], 21, 1)} color={AMBER} width={3} at={1000} />
      <Stroke d={roughLine([[676, 118], [695, 118]], 22, 1)} color={AMBER} width={3} at={1000} />
      <Stroke d={roughLine([[676, 130], [695, 130]], 23, 1)} color={AMBER} width={3} at={1000} />
      <Note x={631} y={70} size={24} color={AMBER} at={1000}>
        face light
      </Note>
      <Note x={631} y={238} size={38} at={950}>
        divide out the light
      </Note>
      <Note x={631} y={276} size={30} color={DIM} at={1000}>
        pitch black, 0 torches
      </Note>

      <SketchArrow from={[700, 316]} via={[762, 366]} to={[704, 414]} seed={12} at={1200} />

      {/* 3. texture atlas */}
      <SketchBox x={466} y={430} w={330} h={270} seed={3} at={1400} />
      <Fade at={1600}>
        {ATLAS.map((c, i) => (
          <rect
            key={c + i}
            x={524 + (i % 5) * 44}
            y={458 + Math.floor(i / 5) * 44}
            width={36}
            height={36}
            fill={c}
            fillOpacity={0.85}
          />
        ))}
      </Fade>
      <Stroke
        d={roughLine([[651, 453], [698, 453], [698, 499], [651, 499], [651, 453]], 31, 2)}
        color={GREEN}
        width={3}
        at={1900}
      />
      <Note x={631} y={638} size={38} at={1650}>
        match 16x16 textures
      </Note>
      <Note x={631} y={676} size={30} color={DIM} at={1700}>
        + 312 GUI icons
      </Note>

      <SketchArrow from={[452, 560]} via={[412, 610]} to={[374, 564]} seed={13} at={2000} />

      {/* 4. voxel grid */}
      <SketchBox x={30} y={430} w={330} h={270} seed={4} at={2200} />
      <Fade at={2400}>
        <g transform="translate(-11 -48)">
          {VOXELS.map((v) => (
            <Voxel key={v.at.join()} origin={[206, 592]} size={34} {...v} />
          ))}
        </g>
      </Fade>
      <Note x={195} y={676} size={38} at={2450}>
        local 3D voxel grid
      </Note>

      <SketchArrow from={[195, 716]} via={[206, 800]} to={[268, 826]} seed={14} at={2700} />

      {/* payoff */}
      <Fade at={2900}>
        <path d={starburst(470, 842, 214, 100, 17, 5)} fill={GREEN} fillOpacity={0.12} />
      </Fade>
      <Stroke d={starburst(470, 842, 214, 100, 17, 5)} color={GREEN} width={2.6} at={2900} />
      <Note x={470} y={842} size={50} color="#ffffff" at={3100}>
        0 B weights
      </Note>
      <Note x={470} y={882} size={34} color={GREEN} at={3200}>
        0.27 ms p50
      </Note>
    </SketchFigure>
  )
}
