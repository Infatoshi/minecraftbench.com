import { roughEllipse, roughLine, starburst, type Pt } from "../_lib/sketch"
import { AMBER, BLUE, DIM, Fade, GREEN, INK, Note, SketchArrow, SketchBox, SketchFigure, Stroke } from "./Sketch"

// A little cave scene, and the same scene as block classes: 0 stone, 1 ore, 2 grass, 3 sky.
const SCENE = ["333333333333", "332233333322", "222222332222", "000022222000", "010000220000", "000001000010", "001000000000"]
const RGB = ["#6b6e73", "#a8794f", "#5f8f3a", "#7fa7e0"]
const CLASSES = ["#3b3f8f", "#f59e0b", "#22c55e", "#0ea5e9"]

function Scene({ x, y, size, colors }: { x: number; y: number; size: number; colors: string[] }) {
  return SCENE.flatMap((row, r) =>
    [...row].map((c, i) => (
      <rect
        key={`${r}-${i}`}
        x={x + i * size}
        y={y + r * size}
        width={size + 0.4}
        height={size + 0.4}
        fill={colors[Number(c)]}
      />
    )),
  )
}

/** Feature maps shrinking down the backbone, then growing back up the pyramid. */
const DOWN = [84, 62, 42, 26]
const UP = [42, 62, 84]

const SKILLS = ["wood", "table", "stairs", "vein"]
const SKILL_X = (i: number) => 130 + i * 187
const SKILL_Y = 1010

export function NeuralPipelineDiagram() {
  return (
    <SketchFigure
      width={820}
      height={1330}
      label="Neon's pipeline: rollouts in dev worlds give frames and block labels, VisNet trains on the H100, and the new policy's own mistakes go back into the data, which is DAgger. The trained VisNet, a ResNet with a feature pyramid, and GuiSlotNet, a small slot classifier, both run in 541 lines of CUDA and cuBLAS. Their output drives a state machine of 20 skills in C that sends raw input. 4.89 milliseconds median."
    >
      {/* 1. rollouts with labels */}
      <SketchBox x={30} y={30} w={310} h={250} seed={201} />
      <Fade at={200}>
        <Scene x={56} y={78} size={10} colors={RGB} />
        <Scene x={194} y={78} size={10} colors={CLASSES} />
      </Fade>
      <Note x={185} y={206} size={38} at={250}>
        play dev worlds
      </Note>
      <Note x={185} y={246} size={30} color={DIM} at={300}>
        frames + labels
      </Note>

      {/* 2. training */}
      <SketchBox x={486} y={30} w={310} h={250} seed={202} at={700} />
      <Stroke d={roughLine([[548, 60], [548, 160], [740, 160]], 211, 1.3)} color={DIM} at={850} />
      <Stroke d="M556 70C574 128 604 146 732 150" color={BLUE} width={3.6} at={1000} />
      <Note x={672} y={104} size={28} color={BLUE} at={1100}>
        loss
      </Note>
      <Note x={641} y={206} size={38} at={900}>
        train on the H100
      </Note>
      <Note x={641} y={246} size={30} color={DIM} at={950}>
        PyTorch
      </Note>

      <SketchArrow from={[354, 116]} via={[413, 74]} to={[472, 112]} seed={221} at={500} />
      <SketchArrow from={[472, 206]} via={[413, 250]} to={[354, 210]} seed={222} color={AMBER} at={1200} />
      <Note x={413} y={276} size={34} color={AMBER} at={1300}>
        DAgger
      </Note>
      <Note x={413} y={310} size={28} color={DIM} at={1350}>
        its own mistakes
      </Note>

      <SketchArrow from={[560, 294]} via={[470, 380]} to={[330, 396]} seed={223} at={1500} />
      <SketchArrow from={[700, 294]} via={[728, 346]} to={[700, 398]} seed={224} at={1500} />

      {/* 3a. VisNet */}
      <SketchBox x={30} y={412} w={420} h={250} seed={203} at={1700} />
      {DOWN.map((h, i) => (
        <g key={i}>
          <Fade at={1850 + i * 80}>
            <rect x={62 + i * 36} y={494 - h / 2} width={20} height={h} fill={BLUE} fillOpacity={0.18 + i * 0.14} />
          </Fade>
          <Stroke
            d={roughLine([[62 + i * 36, 494 - h / 2], [82 + i * 36, 494 - h / 2], [82 + i * 36, 494 + h / 2], [62 + i * 36, 494 + h / 2], [62 + i * 36, 494 - h / 2]], 231 + i, 0.9, 1)}
            color={BLUE}
            at={1850 + i * 80}
          />
        </g>
      ))}
      {UP.map((h, i) => (
        <g key={i}>
          <Fade at={2200 + i * 80}>
            <rect x={206 + i * 36} y={494 - h / 2} width={20} height={h} fill={GREEN} fillOpacity={0.4 - i * 0.1} />
          </Fade>
          <Stroke
            d={roughLine([[206 + i * 36, 494 - h / 2], [226 + i * 36, 494 - h / 2], [226 + i * 36, 494 + h / 2], [206 + i * 36, 494 + h / 2], [206 + i * 36, 494 - h / 2]], 241 + i, 0.9, 1)}
            color={GREEN}
            at={2200 + i * 80}
          />
        </g>
      ))}
      <Fade at={2450}>
        <Scene x={326} y={459} size={8} colors={CLASSES} />
      </Fade>
      <Note x={240} y={592} size={38} at={1800}>
        VisNet, ResNet-FPN
      </Note>
      <Note x={240} y={632} size={30} color={DIM} at={1850}>
        blocks + depth
      </Note>

      {/* 3b. GuiSlotNet */}
      <SketchBox x={496} y={412} w={300} h={250} seed={204} at={1700} />
      <Fade at={1900}>
        {[0, 1, 2].flatMap((r) =>
          [0, 1, 2].map((c) => (
            <rect
              key={`${r}-${c}`}
              x={540 + c * 34}
              y={444 + r * 34}
              width={30}
              height={30}
              fill={r === 0 ? "#c9b27c" : "#54585e"}
              fillOpacity={r === 0 ? 0.85 : 0.5}
            />
          )),
        )}
      </Fade>
      <Stroke d={roughLine([[536, 440], [574, 440], [574, 478], [536, 478], [536, 440]], 251, 1.4)} color={AMBER} width={3} at={2100} />
      <Note x={712} y={492} size={30} color={AMBER} at={2200}>
        plank
      </Note>
      <Note x={712} y={526} size={30} color={AMBER} at={2250}>
        x3
      </Note>
      <Note x={646} y={592} size={38} at={1800}>
        GuiSlotNet
      </Note>
      <Note x={646} y={632} size={30} color={DIM} at={1850}>
        item + count
      </Note>

      <SketchArrow from={[240, 676]} via={[246, 716]} to={[300, 744]} seed={225} at={2500} />
      <SketchArrow from={[646, 676]} via={[640, 716]} to={[560, 744]} seed={226} at={2500} />

      {/* 4. inference */}
      <SketchBox x={180} y={760} w={460} h={110} seed={205} color={GREEN} at={2700} />
      <Note x={410} y={810} size={42} color="#ffffff" at={2800}>
        CUDA + cuBLAS
      </Note>
      <Note x={410} y={850} size={30} color={DIM} at={2850}>
        541 lines, no PyTorch
      </Note>

      <SketchArrow from={[410, 884]} via={[424, 906]} to={[410, 930]} seed={227} at={3000} />

      {/* 5. skill machine */}
      <SketchBox x={30} y={944} w={766} h={180} seed={206} at={3200} />
      {SKILLS.map((s, i) => (
        <g key={s}>
          <Stroke d={roughEllipse(SKILL_X(i), SKILL_Y, 62, 36, 261 + i)} color={i === 3 ? GREEN : INK} at={3300 + i * 120} />
          <Note x={SKILL_X(i)} y={SKILL_Y + 10} size={32} color={i === 3 ? GREEN : INK} at={3350 + i * 120}>
            {s}
          </Note>
          {i < SKILLS.length - 1 && (
            <SketchArrow
              from={[SKILL_X(i) + 72, SKILL_Y - 6] as Pt}
              via={[SKILL_X(i) + 93, SKILL_Y - 24]}
              to={[SKILL_X(i) + 116, SKILL_Y - 4]}
              seed={271 + i}
              at={3400 + i * 120}
            />
          )}
        </g>
      ))}
      <Note x={413} y={1098} size={38} at={3700}>
        20 skills in C, raw input out
      </Note>

      {/* payoff */}
      <SketchArrow from={[150, 1138]} via={[150, 1218]} to={[236, 1232]} seed={228} at={3900} />
      <Fade at={4000}>
        <path d={starburst(470, 1232, 222, 90, 17, 7)} fill={BLUE} fillOpacity={0.14} />
      </Fade>
      <Stroke d={starburst(470, 1232, 222, 90, 17, 7)} color={BLUE} width={2.6} at={4000} />
      <Note x={470} y={1232} size={46} color="#ffffff" at={4200}>
        17.9 MB of CNNs
      </Note>
      <Note x={470} y={1270} size={32} color={BLUE} at={4300}>
        4.89 ms p50
      </Note>
    </SketchFigure>
  )
}
