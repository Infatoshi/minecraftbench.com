import { RANKED, type ModelEntry } from "../../_lib/benchmark-data"
import { TASKS, nick, taskResults } from "../../_lib/story-data"
import { ModelName } from "../ModelName"
import { texUrl, type Tex } from "./pixels"

const ICONS: Record<string, Tex> = { alive: "heart", tools: "wood_pickaxe", iron: "iron_pickaxe", diamonds: "diamond" }

/**
 * Which model is good at what. A bright bar is level with the best one; a faded
 * bar is measurably behind it. Sizes are in em, so the caller sets the scale.
 */
export function TaskBoard({ focus }: { focus?: ModelEntry }) {
  return (
    <ul className="flex flex-col gap-[0.75em]">
      {TASKS.map((task) => (
        <li key={task.id}>
          <p className="flex items-baseline justify-between gap-[1em]">
            <span className="flex items-center gap-[0.4em] text-[1.15em] font-semibold leading-[1.25] text-white">
              <img src={texUrl(ICONS[task.id])} alt="" className="h-[1.15em] w-[1.15em] [image-rendering:pixelated]" />
              {task.label}
            </span>
            <span className="text-[0.95em] text-zinc-300">{task.among}</span>
          </p>
          <ul className="mt-[0.25em] flex flex-col gap-[0.18em]">
            {taskResults(task).map((r) => (
              <li key={r.entry.href} className="flex items-center gap-[0.7em]">
                <span className="relative h-[0.85em] flex-1 bg-white/[0.07]">
                  <span
                    className="absolute inset-y-0 left-0"
                    style={{ width: `${r.rate * 100}%`, backgroundColor: r.entry.color, opacity: r.level ? 1 : 0.32 }}
                  />
                </span>
                <span
                  className={`w-[2.6em] text-right leading-none tabular-nums ${r.level ? "font-semibold text-white" : "text-zinc-400"} ${
                    focus === r.entry ? "underline decoration-2 underline-offset-[0.2em]" : ""
                  }`}
                  style={{ textDecorationColor: r.entry.color }}
                >
                  <span className="sr-only">{`${r.entry.model}, ${r.hit} of ${r.of}, `}</span>
                  {Math.round(r.rate * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}

export function ModelKey({ short = false }: { short?: boolean }) {
  return (
    <ul className="flex flex-wrap gap-x-[1.2em] gap-y-[0.3em]">
      {RANKED.map((m) => (
        <li key={m.href} className="flex items-center gap-[0.45em] whitespace-nowrap text-zinc-200">
          <span aria-hidden="true" className="h-[0.75em] w-[0.75em]" style={{ backgroundColor: m.color }} />
          {short ? nick(m) : <ModelName entry={m} />}
        </li>
      ))}
    </ul>
  )
}
