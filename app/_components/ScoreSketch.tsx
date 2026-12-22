"use client"

import { roughLine, type Pt } from "../_lib/sketch"
import { AMBER, DIM, Fade, GREEN, Note, ROSE, SketchFigure, Stroke } from "./Sketch"

const SLOW: Pt[] = [[70, 230], [128, 230], [128, 204], [190, 204], [190, 172], [272, 172], [272, 138], [390, 138]]
const FAST: Pt[] = [[70, 230], [96, 230], [96, 204], [126, 204], [126, 172], [170, 172], [170, 138], [226, 138], [226, 98], [300, 98], [300, 66], [390, 66]]
const DEAD: Pt[] = [[480, 230], [506, 230], [506, 204], [540, 204], [540, 172], [574, 172]]

const area = (pts: Pt[]) => `M${pts.map((p) => p.join(" ")).join("L")}L${pts[pts.length - 1][0]} 230Z`

/** What score_0d measures, in one picture: area under the stage curve, zero for a death. */
export function ScoreSketch() {
  return (
    <SketchFigure
      width={660}
      height={278}
      label="How one world scores: the area under its stage curve over 20 minutes. Climbing faster fills more area. Dying scores zero."
    >
      <defs>
        <pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
          <path d="M0 0V9" stroke={GREEN} strokeWidth="2.4" />
        </pattern>
      </defs>
      <Fade at={700}>
        <path d={area(FAST)} fill="url(#hatch)" fillOpacity={0.3} />
        <path d={area(SLOW)} fill="url(#hatch)" fillOpacity={0.75} />
      </Fade>
      <Stroke d={roughLine([[70, 34], [70, 230], [402, 230]], 901, 1.3)} color={DIM} />
      <Stroke d={roughLine(SLOW, 902, 1.2, 1)} color={GREEN} width={3} at={300} />
      <Stroke d={roughLine(FAST, 903, 1.2, 1)} color={AMBER} width={3} at={900} />
      <Note x={58} y={48} size={25} color={DIM} anchor="end">
        15
      </Note>
      <Note x={58} y={238} size={25} color={DIM} anchor="end">
        0
      </Note>
      <Note x={396} y={262} size={25} color={DIM} anchor="end">
        20 min
      </Note>
      <Note x={82} y={262} size={25} color={DIM} anchor="start">
        stage over time
      </Note>
      <Note x={214} y={58} size={30} color={AMBER} at={1100}>
        faster = more
      </Note>

      <Stroke d={roughLine([[480, 134], [480, 230], [640, 230]], 904, 1.3)} color={DIM} at={1000} />
      <Stroke d={roughLine(DEAD, 905, 1.2, 1)} color={DIM} width={3} at={1100} />
      <Stroke d={roughLine([[564, 160], [588, 184]], 906, 1.4)} color={ROSE} width={3.4} at={1400} />
      <Stroke d={roughLine([[588, 160], [564, 184]], 907, 1.4)} color={ROSE} width={3.4} at={1450} />
      <Note x={562} y={120} size={34} color={ROSE} at={1500}>
        death = 0
      </Note>
    </SketchFigure>
  )
}
