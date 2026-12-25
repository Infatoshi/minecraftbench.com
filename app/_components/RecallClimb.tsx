"use client"

import type { CSSProperties } from "react"
import type { NetVersion } from "../_lib/benchmark-data"
import { useInView } from "../_lib/use-in-view"
import { JumpToLine } from "./JumpToLine"

/** One bar per trained network: mean class recall on validation frames, from zero. */
export function RecallClimb({ versions }: { versions: NetVersion[] }) {
  const [ref, inView] = useInView<HTMLDivElement>()
  return (
    <div ref={ref} data-visible={inView}>
      <p className="mb-4 text-sm text-mute">Mean class recall on validation frames, by VisNet version</p>
      <ol className="flex flex-col gap-4">
        {versions.map((v, i) => (
          <li key={v.name} className="grid grid-cols-[3rem_minmax(0,1fr)_4.5rem] items-center gap-3">
            <span className="font-display text-3xl font-bold leading-none">{v.name}</span>
            <div className="h-8 overflow-hidden rounded-[4px] bg-white/[0.05]">
              <div
                className="grow h-full rounded-r-[4px] bg-(--accent)"
                style={{ width: `${v.recall}%`, "--d": `${i * 140}ms` } as CSSProperties}
              />
            </div>
            <span className="text-right font-mono tabular-nums">{v.recall.toFixed(1)}%</span>
            <span className="col-start-2 -mt-2 flex flex-wrap items-center gap-3 text-xs text-mute">
              {v.frames && <span>{v.frames.toLocaleString("en-US")} training frames</span>}
              <JumpToLine line={v.line} />
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
