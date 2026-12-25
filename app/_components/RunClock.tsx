import { MODELS, fmtHm, type ModelEntry } from "../_lib/benchmark-data"
import { roughLine } from "../_lib/sketch"
import { DIM, Fade, INK, Note, SketchFigure, Stroke } from "./Sketch"
import { PENNANT, POLE, STOP_COLOR, TICK } from "./StopFlag"

/** Wall clock of one run: ink for time spent, a flag where it was cut off or a tick where it finished, dashes for budget never used. */
export function RunClock({ entry }: { entry: ModelEntry }) {
  return (
    <>
      <div className="hidden sm:block">
        <Clock entry={entry} width={1160} />
      </div>
      <div className="sm:hidden">
        <Clock entry={entry} width={400} />
      </div>
      {entry.clockNote && <p className="mt-1 text-sm text-mute">{entry.clockNote}</p>}
    </>
  )
}

function Clock({ entry, width }: { entry: ModelEntry; width: number }) {
  const { stop, color } = entry
  const narrow = width < 600
  const [x0, x1, y] = [16, width - 24, 136]
  const text = narrow ? 23 : 29
  const x = (sec: number) => x0 + (Math.min(sec, stop.budgetSec) / stop.budgetSec) * (x1 - x0)
  const end = x(stop.wallSec)
  const unspent = stop.budgetSec - stop.wallSec
  const done = stop.kind === "completed"
  const full = done || stop.kind === "time_limit"
  const flag = STOP_COLOR[stop.kind]
  // A flag planted late in the run carries its label on the left.
  const left = end > width * 0.55
  const lx = left ? end - (done ? 28 : 14) : end + (narrow ? 52 : 60)
  const anchor = left ? "end" : "start"
  const hours = stop.budgetSec / 3600
  const marks = (entry.clockMarks ?? []).filter((m) => !narrow || m.major)
  const what = done ? stop.reason : full ? "Full clock used" : `Stopped: ${stop.reason}`

  return (
    <SketchFigure
      width={width}
      height={236}
      label={`${entry.model} ${entry.effort}: ran ${fmtHm(stop.wallSec)} of a ${fmtHm(stop.budgetSec)} budget. ${what}. ${
        unspent > 0 ? `${fmtHm(unspent)} never used.` : ""
      }`}
    >
      {unspent > 60 && x1 - end > 28 && (
        <>
          <Fade at={1300}>
            <path d={`M${end + 14} ${y}L${x1} ${y}`} stroke={DIM} strokeWidth={3} strokeDasharray="5 13" />
          </Fade>
          {x1 - end > 140 && (
            <Note x={(end + x1) / 2} y={y + 38} size={text} color={DIM} at={1400}>
              {fmtHm(unspent)} unspent
            </Note>
          )}
        </>
      )}

      {Array.from({ length: hours + 1 }, (_, h) => {
        const major = h % (narrow ? 6 : 3) === 0
        return (
          <g key={h}>
            <Stroke
              d={roughLine([[x(h * 3600), y - (major ? 10 : 5)], [x(h * 3600), y + (major ? 10 : 5)]], 820 + h, 0.8, 1)}
              color={DIM}
              at={h * 40}
            />
            {major && (
              <Note
                x={h === 0 ? x0 - 8 : h === hours ? x1 + 16 : x(h * 3600)}
                y={y + 88}
                size={text}
                color={DIM}
                anchor={h === 0 ? "start" : h === hours ? "end" : "middle"}
                at={h * 40}
              >
                {h}h
              </Note>
            )}
          </g>
        )
      })}

      <Stroke d={roughLine([[x0, y], [end, y]], 811, 1.8)} color={color} width={6} at={200} />

      {marks.map((m, i) => (
        <g key={m.label}>
          <Stroke d={roughLine([[x(m.hour * 3600), y], [x(m.hour * 3600), y + 18]], 850 + i, 1, 1)} color={color} at={700 + i * 150} />
          <Note x={x(m.hour * 3600)} y={y + 40} size={text - 2} color={INK} at={750 + i * 150}>
            {m.label}
          </Note>
        </g>
      ))}

      {done ? (
        <g transform={`translate(${end} ${y - 34})`}>
          <Stroke d={TICK} color={flag} width={5} at={1000} />
        </g>
      ) : (
        <g transform={`translate(${end} ${y - 2}) scale(1.35)`}>
          <Stroke d={POLE} color={flag} width={2.6} at={1000} />
          <Fade at={1250}>
            <path d={PENNANT} fill={flag} fillOpacity={0.28} />
          </Fade>
          <Stroke d={PENNANT} color={flag} width={2.4} at={1200} />
        </g>
      )}
      <Note x={lx + (left ? 0 : 12)} y={64} size={narrow ? 25 : 36} color={flag} anchor={anchor} at={1300}>
        {narrow && !full ? "Stopped:" : what}
      </Note>
      <Note x={lx + (left ? 0 : 12)} y={96} size={narrow ? 22 : 29} color={narrow && !full ? flag : DIM} anchor={anchor} at={1350}>
        {narrow && !full ? stop.reason : `${fmtHm(stop.wallSec)} of ${fmtHm(stop.budgetSec)}`}
      </Note>
    </SketchFigure>
  )
}

/** All rows of the home page stack share one time axis, long enough for the biggest budget. */
const AXIS_SEC = Math.max(...MODELS.map((m) => m.stop.budgetSec))
const AXIS_STEP = AXIS_SEC > 12 * 3600 ? 6 : 3
const AXIS_HOURS = Array.from({ length: Math.floor(AXIS_SEC / 3600 / AXIS_STEP) + 1 }, (_, i) => i * AXIS_STEP)
const WIDE = 760
const NARROW = 360
const ROW_H = 84
const axisX = (sec: number, width: number) => 10 + (sec / AXIS_SEC) * (width - 44)

/** One model on the shared axis. Rows stack without gaps, so the hour lines run through all of them. */
export function ClockRow({ entry }: { entry: ModelEntry }) {
  return (
    <>
      <div className="hidden sm:block">
        <Row entry={entry} width={WIDE} />
      </div>
      <div className="sm:hidden">
        <Row entry={entry} width={NARROW} />
      </div>
    </>
  )
}

export function ClockAxis() {
  return [WIDE, NARROW].map((width) => (
    <svg
      key={width}
      viewBox={`0 0 ${width} 30`}
      aria-hidden="true"
      className={`h-auto w-full font-display ${width === WIDE ? "hidden sm:block" : "sm:hidden"}`}
    >
      {AXIS_HOURS.map((h) => (
        <text key={h} x={axisX(h * 3600, width)} y={22} fontSize={22} fontWeight={600} fill={DIM} textAnchor="middle">
          {h}h
        </text>
      ))}
    </svg>
  ))
}

function Row({ entry, width }: { entry: ModelEntry; width: number }) {
  const { stop, color } = entry
  const y = 66
  const start = axisX(0, width)
  const end = axisX(Math.min(stop.wallSec, stop.budgetSec), width)
  const budget = axisX(stop.budgetSec, width)
  const flag = STOP_COLOR[stop.kind]
  // The label goes on whichever side of the flag has more room.
  const left = end > width / 2
  const done = stop.kind === "completed"
  const what = stop.kind === "time_limit" ? "full clock" : stop.reason

  return (
    <SketchFigure
      width={width}
      height={ROW_H}
      label={`${entry.model} ${entry.effort}: ran ${fmtHm(stop.wallSec)} of a ${fmtHm(stop.budgetSec)} budget, ${what}.`}
    >
      {AXIS_HOURS.map((h) => (
        <path key={h} d={`M${axisX(h * 3600, width)} 0V${ROW_H}`} stroke={INK} strokeOpacity={0.08} strokeWidth={1.5} />
      ))}
      {budget - end > 16 && (
        <Fade at={900}>
          <path d={`M${end + 12} ${y}H${budget}`} stroke={DIM} strokeWidth={2.5} strokeDasharray="4 11" />
        </Fade>
      )}
      <Stroke d={roughLine([[start, y], [end, y]], 811, 1.4)} color={color} width={6} at={100} />
      {done ? (
        <g transform={`translate(${end + 4} ${y - 26}) scale(0.8)`}>
          <Stroke d={TICK} color={flag} width={5} at={700} />
        </g>
      ) : (
        <g transform={`translate(${end} ${y - 1}) scale(0.66)`}>
          <Stroke d={POLE} color={flag} width={3.4} at={700} />
          <Fade at={900}>
            <path d={PENNANT} fill={flag} fillOpacity={0.28} />
          </Fade>
          <Stroke d={PENNANT} color={flag} width={3} at={850} />
        </g>
      )}
      <Note x={left ? end - (done ? 24 : 12) : end + 40} y={43} size={25} color={flag} anchor={left ? "end" : "start"} at={950}>
        {fmtHm(stop.wallSec)}
        {width === WIDE && <tspan fill={INK}> · {what}</tspan>}
      </Note>
    </SketchFigure>
  )
}
