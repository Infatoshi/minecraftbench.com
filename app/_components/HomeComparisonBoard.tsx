"use client"

import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { LADDER, RANKED, fmtTicks, type Checkpoint, type ModelEntry } from "../_lib/benchmark-data"
import { arrowHead, roughEllipse, roughLine, type Pt } from "../_lib/sketch"
import { AutoPlayVideo } from "./AutoPlayVideo"
import { ModelName } from "./ModelName"
import { DIM, Flow, INK, Note, SketchFigure, Stroke } from "./Sketch"

const CANVAS = "#07080a"
const X0 = 168
const Y0 = 702
const RUNG = 44
const PX_PER_MIN = 19.5
const X_END = X0 + 20 * PX_PER_MIN
const COUNT_X = 668
/** Right edge for a checkpoint label, clear of the worlds column. */
const LABEL_END = 628
const LABEL_W = 210

const px = (tick: number) => X0 + (tick / 1200) * PX_PER_MIN
const py = (stage: number) => Y0 - stage * RUNG
const nodeAt = (entry: ModelEntry, c: Checkpoint): Pt => [px(entry.stages[c.stage - 1].bestTick), py(c.stage)]
/**
 * Where a checkpoint label sits: between rungs, clear of its own curve. The curve climbs to the
 * right, so below right is free, and above left once the right side runs out.
 */
function labelAt([x, y]: Pt) {
  const before = x + 16 + LABEL_W > LABEL_END
  return before
    ? { x: x - 26, y: y - 12, before, box: [x - 26 - LABEL_W, x - 26] as const }
    : { x: x + 16, y: y + 33, before, box: [x + 16, x + 16 + LABEL_W] as const }
}

/** Models reach the early stages almost together, so a dot that would sit on another one is dropped. */
const NODE_GAP = 29

/** The selected model keeps every node. The others only keep dots clear of nodes and labels. */
function visibleNodes(sel: Selection): Map<ModelEntry, Checkpoint[]> {
  const placed = sel.entry.checkpoints.map((c) => nodeAt(sel.entry, c))
  const labels = placed.map(labelAt)
  const out = new Map<ModelEntry, Checkpoint[]>([[sel.entry, sel.entry.checkpoints]])
  for (const m of RANKED) {
    if (m === sel.entry) continue
    out.set(
      m,
      m.checkpoints.filter((c) => {
        const [x, y] = nodeAt(m, c)
        const free =
          placed.every(([a, b]) => Math.hypot(a - x, b - y) >= NODE_GAP) &&
          labels.every((l) => x + 14 < l.box[0] || x - 14 > l.box[1] || y + 14 < l.y - 24 || y - 14 > l.y + 8)
        if (free) placed.push([x, y])
        return free
      }),
    )
  }
  return out
}

const topClip = (entry: ModelEntry) => entry.checkpoints[entry.checkpoints.length - 1]

interface Selection {
  entry: ModelEntry
  checkpoint: Checkpoint
  /** Goes up on every click, so picking the same node again restarts the clip. */
  plays: number
}

/**
 * Stage against fastest split, one curve per model. Only the selected model
 * carries labels, world counts and the open route to the Dragon, so the graph
 * stays readable however many curves are on it.
 */
export function HomeComparisonBoard() {
  const [sel, setSel] = useState<Selection>({ entry: RANKED[0], checkpoint: topClip(RANKED[0]), plays: 0 })
  const preview = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    for (const m of RANKED) for (const c of m.checkpoints) new Image().src = c.poster
  }, [])

  function pick(entry: ModelEntry, checkpoint: Checkpoint) {
    setSel((s) => ({ entry, checkpoint, plays: s.plays + 1 }))
  }

  function pickNode(entry: ModelEntry, checkpoint: Checkpoint) {
    pick(entry, checkpoint)
    preview.current?.scrollIntoView({ block: "nearest" })
  }

  const { entry, checkpoint } = sel
  const nodes = visibleNodes(sel)
  const reached = entry.stages.length

  return (
    <>
      <ul className="mb-8 mt-5 flex flex-col gap-y-4 sm:gap-y-2">
        {RANKED.map((m) => (
          <li key={m.href} className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button
              type="button"
              aria-pressed={m === entry}
              onClick={() => pick(m, topClip(m))}
              className={`flex w-64 items-center gap-2.5 py-1.5 text-left text-sm font-medium transition-opacity hover:opacity-100 ${
                m === entry ? "" : "opacity-60"
              }`}
            >
              <svg viewBox="0 0 28 10" aria-hidden="true" className="h-2.5 w-7 shrink-0" fill="none" strokeLinecap="round">
                <path d="M3 6Q14 2 25 5" stroke={m.color} strokeWidth={m === entry ? 5 : 3} />
              </svg>
              <span>
                <ModelName entry={m} />
              </span>
            </button>
            <span className="flex flex-wrap gap-1.5">
              {m.checkpoints.map((c) => {
                const on = m === entry && c === checkpoint
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    aria-label={`Watch ${m.model} ${m.effort}, ${c.label}`}
                    onClick={() => pickNode(m, c)}
                    style={on ? { backgroundColor: m.color, borderColor: m.color } : undefined}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      on ? "text-black" : "border-line text-mute hover:border-zinc-500 hover:text-white"
                    }`}
                  >
                    {c.short}
                  </button>
                )
              })}
            </span>
          </li>
        ))}
        <li className="font-display text-xl text-mute">pick a checkpoint to watch it</li>
      </ul>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:gap-14">
        <SketchFigure
          width={690}
          height={776}
          interactive
          label={`Fastest zero-death time to each of the 15 stages, on ${entry.episodes} unseen worlds. ${RANKED.map(
            (m) => `${m.model} ${m.effort} reaches stage ${m.stages.length}, ${LADDER[m.stages.length - 1]}`,
          ).join(". ")}.`}
        >
          {/* rungs: solid where the selected model has been, dotted on the open frontier */}
          {LADDER.map((name, i) => {
            const stage = i + 1
            const done = stage <= reached
            const y = py(stage)
            return (
              <g key={name}>
                <path
                  d={roughLine([[X0, y], [X_END, y]], 300 + i, 1.2, 1)}
                  stroke={INK}
                  strokeOpacity={done ? 0.09 : 0.2}
                  strokeWidth={1.5}
                  strokeDasharray={done ? undefined : "3 11"}
                />
                <Note x={X0 - 14} y={y + 9} size={27} anchor="end" color={done ? INK : DIM} at={i * 35}>
                  {name}
                </Note>
                {done && (
                  <Note x={COUNT_X} y={y + 9} size={28} anchor="end" color={entry.color} at={300 + i * 35}>
                    {entry.stages[i].worlds}
                  </Note>
                )}
              </g>
            )
          })}
          <Note x={COUNT_X} y={Y0 + 34} size={24} anchor="end" color={DIM}>
            worlds
          </Note>
          <Note x={COUNT_X} y={Y0 + 60} size={24} anchor="end" color={DIM}>
            of {entry.episodes}
          </Note>

          {/* axes */}
          <Stroke d={roughLine([[X0, 10], [X0, Y0], [X_END + 10, Y0]], 201, 1.4)} color={DIM} />
          {[0, 5, 10, 15, 20].map((m) => (
            <Note key={m} x={X0 + m * PX_PER_MIN} y={Y0 + 34} size={26} color={DIM}>
              {m ? `${m}m` : "0"}
            </Note>
          ))}
          <Note x={(X0 + X_END) / 2} y={Y0 + 62} size={24} color={DIM}>
            fastest in-game time, zero deaths
          </Note>

          {/* The selected curve is drawn over the others. Nodes keep their order, so focus survives a pick. */}
          {RANKED.filter((m) => m !== entry).map((m) => (
            <Curve key={m.href} entry={m} on={false} />
          ))}
          <Curve key={entry.href} entry={entry} on />
          {RANKED.map((m, i) => (
            <Nodes key={m.href} entry={m} checkpoints={nodes.get(m) ?? []} seed={400 + i * 40} sel={sel} onPick={pickNode} />
          ))}
          <Labels entry={entry} current={checkpoint} />
        </SketchFigure>

        <div ref={preview} className="flex scroll-my-20 flex-col justify-center">
          <AutoPlayVideo
            key={`${entry.href}-${checkpoint.id}-${sel.plays}`}
            eager={sel.plays > 0}
            src={checkpoint.src}
            poster={checkpoint.poster}
            label={checkpoint.alt}
            className="rounded-md"
          />
          <div className="pt-5" aria-live="polite">
            <p className="text-sm text-mute">
              <ModelName entry={entry} />
            </p>
            <h4 className="mt-1 font-display text-4xl font-bold sm:text-5xl">{checkpoint.label}</h4>
            <dl className="mt-5 grid grid-cols-2 gap-4">
              <div>
                <dt className="text-xs text-mute">Fastest of {entry.episodes} worlds</dt>
                <dd className="mt-1 text-lg font-medium tabular-nums">
                  {fmtTicks(entry.stages[checkpoint.stage - 1].bestTick)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-mute">World in this clip, {checkpoint.world}</dt>
                <dd className="mt-1 text-lg font-medium tabular-nums">{fmtTicks(checkpoint.worldTick)}</dd>
              </div>
            </dl>
            <p className="mt-5 text-xs text-mute">Vanilla Java 1.7.10, real time</p>
          </div>
        </div>
      </div>
    </>
  )
}

function Curve({ entry, on }: { entry: ModelEntry; on: boolean }) {
  const pts: Pt[] = [[X0, Y0], ...entry.stages.map((s, i): Pt => [px(s.bestTick), py(i + 1)])]
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("")
  const [tx, ty] = pts[pts.length - 1]
  const goal: Pt = [X_END - 14, py(LADDER.length) + 12]
  return (
    <g>
      <g opacity={on ? 1 : 0.5}>
        <Stroke d={line} color={entry.color} width={on ? 4.5 : 3} at={500} />
      </g>
      {on && entry.stages.length < LADDER.length && (
        <>
          <Flow
            d={`M${(tx + 20).toFixed(1)} ${ty - 14}Q${goal[0]} ${ty - 50} ${goal[0]} ${goal[1]}`}
            color={entry.color}
            at={1400}
          />
          <Stroke d={arrowHead(goal, [goal[0], goal[1] + 60], 390)} color={entry.color} width={2.6} at={1700} />
        </>
      )}
    </g>
  )
}

/** Clickable checkpoints: full size with a play mark on the selected model, small dots on the rest. */
function Nodes({
  entry,
  checkpoints,
  seed,
  sel,
  onPick,
}: {
  entry: ModelEntry
  checkpoints: Checkpoint[]
  seed: number
  sel: Selection
  onPick: (entry: ModelEntry, checkpoint: Checkpoint) => void
}) {
  const active = sel.entry === entry
  const r = active ? 17 : 10
  return checkpoints.map((c, i) => {
    const [x, y] = nodeAt(entry, c)
    const on = active && sel.checkpoint === c
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return
      e.preventDefault()
      onPick(entry, c)
    }
    return (
      <g
        key={c.id}
        role="button"
        tabIndex={0}
        aria-label={`Watch ${entry.model} ${entry.effort}, ${c.label}, ${fmtTicks(entry.stages[c.stage - 1].bestTick)}`}
        aria-pressed={on}
        onClick={() => onPick(entry, c)}
        onKeyDown={onKeyDown}
        className="group/node cursor-pointer"
      >
        <circle cx={x} cy={y} r={r + 5} fill="transparent" />
        <circle cx={x} cy={y} r={r} fill={on ? entry.color : CANVAS} />
        <circle
          cx={x}
          cy={y}
          r={r}
          fill="#ffffff"
          className="opacity-0 transition-opacity group-hover/node:opacity-100"
        />
        <Stroke
          d={roughEllipse(x, y, r + 1, r + 1, seed + i)}
          color={on ? "#ffffff" : entry.color}
          width={2.6}
          at={900 + i * 150}
        />
        {active && (
          <path
            d={`M${x - 5} ${y - 8}L${x + 9} ${y}L${x - 5} ${y + 8}Z`}
            fill={on ? CANVAS : entry.color}
            className="group-hover/node:fill-[#07080a]"
          />
        )}
      </g>
    )
  })
}

/** Names and times of the selected model's checkpoints, haloed where they cross another curve. */
function Labels({ entry, current }: { entry: ModelEntry; current: Checkpoint }) {
  return (
    <g pointerEvents="none" stroke={CANVAS} strokeWidth={7} style={{ paintOrder: "stroke" }}>
      {entry.checkpoints.map((c, i) => {
        const { x, y, before } = labelAt(nodeAt(entry, c))
        return (
          <Note
            key={`${entry.href}-${c.id}`}
            x={x}
            y={y}
            size={31}
            anchor={before ? "end" : "start"}
            color={c === current ? "#ffffff" : INK}
            at={1000 + i * 150}
          >
            {c.short} <tspan fill={entry.color}>{fmtTicks(entry.stages[c.stage - 1].bestTick)}</tspan>
          </Note>
        )
      })}
    </g>
  )
}
