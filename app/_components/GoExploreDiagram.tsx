import { arrowHead, roughEllipse, roughLine, type Pt } from "../_lib/sketch"
import {
  AMBER,
  DIM,
  Fade,
  Flow,
  GREEN,
  INK,
  Note,
  ROSE,
  SketchArrow,
  SketchBox,
  SketchFigure,
  Stroke,
} from "./Sketch"

const BRANCHES = 12
const WINNER = 7
const BANK: Pt = [555, 268]

// Dead ends stop at different depths; the winner runs the full length.
const DEPTH = [520, 560, 500, 575, 535, 565, 510, 600, 545, 505, 570, 525]

const branchX = (i: number) => 170 + i * 55

function branch(i: number) {
  const end: Pt = [branchX(i), DEPTH[i]]
  const via: Pt = [BANK[0] + (end[0] - BANK[0]) * 0.72, BANK[1] + 96]
  return { end, via, d: `M${BANK[0]} ${BANK[1]}Q${via[0]} ${via[1]} ${end[0]} ${end[1]}` }
}

function Cross({ at: [x, y], seed, delay }: { at: Pt; seed: number; delay: number }) {
  return (
    <>
      <Stroke d={roughLine([[x - 10, y + 6], [x + 10, y + 26]], seed, 1.2)} color={ROSE} width={2.6} at={delay} />
      <Stroke d={roughLine([[x + 10, y + 6], [x - 10, y + 26]], seed + 40, 1.2)} color={ROSE} width={2.6} at={delay} />
    </>
  )
}

export function GoExploreDiagram() {
  const win = branch(WINNER)
  const [wx, wy] = win.end
  const loop = `M${wx} ${wy + 66}C${wx} ${wy + 170} 76 ${wy + 170} 76 ${wy - 60}L76 292`

  return (
    <SketchFigure
      width={820}
      top={90}
      height={710}
      label="Go-Explore loop: a recorded input tape from a fresh spawn is saved into an in-memory checkpoint bank, which fans out into 12 parallel CPU-pinned rollouts. Eleven hit dead ends, one breaks through, and that one is re-verified from tick zero before shipping."
    >
      {/* fresh spawn */}
      <SketchBox x={30} y={110} w={236} h={158} seed={51} />
      <Fade at={200}>
        <g stroke={INK} strokeWidth={1.4}>
          <polygon points="148,132 178,146 148,160 118,146" fill="#5f8f3a" fillOpacity={0.75} />
          <polygon points="118,146 148,160 148,190 118,176" fill="#7b5a38" fillOpacity={0.6} />
          <polygon points="178,146 148,160 148,190 178,176" fill="#7b5a38" fillOpacity={0.4} />
        </g>
      </Fade>
      <Note x={148} y={222} size={36} at={250}>
        fresh spawn
      </Note>
      <Note x={148} y={254} size={28} color={DIM} at={300}>
        t = 0
      </Note>

      <Note x={350} y={130} size={30} color={GREEN} at={600}>
        input tape
      </Note>
      <SketchArrow from={[280, 186]} via={[350, 142]} to={[424, 184]} seed={61} at={500} />

      {/* bank */}
      <SketchBox x={438} y={110} w={234} h={158} seed={52} color={AMBER} at={800} />
      <Fade at={950}>
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            x={496 + i * 42}
            y={136}
            width={34}
            height={34}
            fill={AMBER}
            fillOpacity={0.18 + i * 0.2}
            stroke={AMBER}
            strokeWidth={1.6}
          />
        ))}
      </Fade>
      <Note x={555} y={214} size={38} at={1000}>
        build/bank
      </Note>
      <Note x={555} y={248} size={28} color={DIM} at={1050}>
        in-memory save
      </Note>

      {/* fan */}
      {Array.from({ length: BRANCHES }, (_, i) => {
        if (i === WINNER) return null
        const b = branch(i)
        return (
          <g key={i}>
            <Flow d={b.d} color={DIM} at={1300 + i * 70} />
            <Cross at={b.end} seed={70 + i} delay={1700 + i * 70} />
          </g>
        )
      })}
      <Flow d={win.d} at={2300} />
      <Stroke d={arrowHead(win.end, win.via, 90)} color={GREEN} width={2.6} at={2500} />
      <Stroke d={roughEllipse(wx, wy + 34, 27, 27, 91)} color={GREEN} at={2600} />
      <Stroke
        d={roughLine([[wx - 11, wy + 34], [wx - 3, wy + 44], [wx + 13, wy + 22]], 92, 1)}
        color={GREEN}
        width={4}
        at={2800}
      />

      <Note x={222} y={344} size={36} at={1400}>
        12 rollouts
      </Note>
      <Note x={222} y={376} size={28} color={DIM} at={1450}>
        pinned CPUs
      </Note>

      {/* loop back */}
      <Flow d={loop} at={3000} />
      <Stroke d={arrowHead([76, 284], [76, 340], 93, 17)} color={GREEN} width={2.8} at={3300} />
      <Note x={440} y={774} size={38} color="#ffffff" at={3300}>
        re-verify from t = 0, then ship libpolicy.so
      </Note>
    </SketchFigure>
  )
}
