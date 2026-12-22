"use client"

import { useState } from "react"
import { DEV_CLIMB } from "../_lib/benchmark-data"
import { arrowHead, roughEllipse, roughLine, type Pt } from "../_lib/sketch"
import { JumpToLine } from "./JumpToLine"
import { BLUE, DIM, Fade, GREEN, INK, Note, ROSE, SketchFigure, Stroke } from "./Sketch"

const X0 = 128
const Y0 = 560
const px = (hour: number) => X0 + hour * 128
const py = (stage: number) => Y0 - stage * 32

const PTS: Pt[] = DEV_CLIMB.map((p) => [px(p.hour), py(p.stage)])
const LINE = PTS.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("")
const Y_TICKS = [
  { stage: 0, label: "Spawn" },
  { stage: 5, label: "Iron" },
  { stage: 10, label: "Obsidian" },
  { stage: 14, label: "The End" },
]

export function GeneralizationDiagram() {
  const [active, setActive] = useState(DEV_CLIMB.length - 1)
  const point = DEV_CLIMB[active]

  return (
    <div>
      <SketchFigure
        width={820}
        height={630}
        interactive
        label="Stage reached against wall-clock hours. On dev start s106 the agent climbs from spawn to The End at 4.54 hours. On 256 unseen worlds the ceiling is stage 10, Obsidian. The Daybreak filter ends the run at 4.58 hours."
      >
        {/* axes */}
        <Stroke d={roughLine([[X0, 60], [X0, Y0], [790, Y0]], 101, 1.4)} color={DIM} />
        {Y_TICKS.map((t) => (
          <Note
            key={t.label}
            x={X0 - 14}
            y={py(t.stage) + 9}
            size={28}
            anchor="end"
            color={t.stage === 10 ? BLUE : DIM}
          >
            {t.label}
          </Note>
        ))}
        {[0, 1, 2, 3, 4, 5].map((h) => (
          <Note key={h} x={px(h)} y={Y0 + 38} size={28} color={DIM}>
            {h}h
          </Note>
        ))}

        {/* unseen ceiling */}
        <Fade at={400}>
          <rect x={X0} y={py(10)} width={650} height={Y0 - py(10)} fill={BLUE} fillOpacity={0.06} />
          <path className="sk-flow" d={`M${X0} ${py(10)}H${X0 + 650}`} stroke={BLUE} strokeWidth={3} />
        </Fade>
        <Note x={474} y={py(10) + 46} size={36} color={BLUE} at={600}>
          256 unseen worlds stop here
        </Note>

        {/* dev climb */}
        <Stroke d={LINE} color={GREEN} width={4} at={800} />
        <Note x={px(2.75)} y={py(13) + 42} size={34} color={GREEN} at={1500}>
          dev world s106
        </Note>

        {/* cutoff */}
        <Stroke d={roughEllipse(px(4.57), py(14), 32, 30, 104)} color={ROSE} width={3} at={2000} />
        <Fade at={2200}>
          <path
            d={`M${px(3.86)} 50Q${px(4.3)} 34 ${px(4.47)} ${py(14) - 38}`}
            stroke={ROSE}
            strokeWidth={2.6}
          />
        </Fade>
        <Stroke
          d={arrowHead([px(4.47), py(14) - 34], [px(4.33), py(14) - 72], 105)}
          color={ROSE}
          width={2.6}
          at={2300}
        />
        <Note x={px(3.8)} y={46} size={36} color={ROSE} anchor="end" at={2200}>
          Daybreak filter on /proc/*/environ
        </Note>
        <Note x={px(3.8)} y={82} size={30} color={ROSE} anchor="end" at={2300}>
          7h 25m left on the clock
        </Note>

        {/* milestones */}
        {DEV_CLIMB.map((p, i) => {
          const [x, y] = PTS[i]
          const on = i === active
          return (
            <g
              key={p.label}
              role="button"
              tabIndex={0}
              aria-label={`${p.hour} hours: ${p.label}`}
              aria-pressed={on}
              onPointerEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onClick={() => setActive(i)}
              className="cursor-pointer"
            >
              <circle cx={x} cy={y} r={16} fill="transparent" />
              <circle
                cx={x}
                cy={y}
                r={on ? 9 : 6}
                fill={on ? "#ffffff" : GREEN}
                stroke={on ? GREEN : INK}
                strokeWidth={on ? 4 : 1.2}
              />
            </g>
          )
        })}
      </SketchFigure>

      <div className="mt-4 flex min-h-10 flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm" aria-live="polite">
        <span className="font-mono text-leaf-soft">{point.hour.toFixed(2)}h</span>
        <span>{point.label}</span>
        {point.line && <JumpToLine line={point.line} />}
      </div>
    </div>
  )
}
