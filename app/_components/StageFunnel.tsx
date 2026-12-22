"use client"

import type { CSSProperties } from "react"
import { fmtTicks, type ModelEntry } from "../_lib/benchmark-data"
import { useInView } from "../_lib/use-in-view"

/** Every track is all 256 worlds; the fill is the share that got there alive. */
export function StageFunnel({ entry }: { entry: ModelEntry }) {
  const [ref, inView] = useInView<HTMLDivElement>()
  return (
    <div ref={ref} data-visible={inView}>
      <table className="w-full border-separate border-spacing-y-2 text-sm">
        <thead className="text-left text-xs text-mute">
          <tr>
            <th className="w-24 font-normal sm:w-32">Stage</th>
            <th className="font-normal">Worlds of {entry.episodes}</th>
            <th className="w-20 text-right font-normal">Fastest</th>
          </tr>
        </thead>
        <tbody>
          {entry.stages.map((s, i) => (
            <tr key={s.name}>
              <th scope="row" className="whitespace-nowrap pr-3 text-left text-[13px] font-medium sm:text-sm">
                {s.name}
              </th>
              <td>
                <div className="flex items-center gap-3">
                  <div className="h-6 flex-1 overflow-hidden rounded-[4px] bg-white/[0.05]">
                    <div
                      className="grow h-full rounded-r-[4px] bg-(--accent)"
                      style={
                        {
                          width: `max(3px, ${(s.worlds / entry.episodes) * 100}%)`,
                          "--d": `${i * 70}ms`,
                        } as CSSProperties
                      }
                    />
                  </div>
                  <span className="w-8 text-right font-mono tabular-nums">{s.worlds}</span>
                </div>
              </td>
              <td className="text-right font-mono text-xs tabular-nums text-mute">
                {fmtTicks(s.bestTick)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
