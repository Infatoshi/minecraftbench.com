"use client"

import { useRef, useState } from "react"
import type { Replay } from "../_lib/benchmark-data"
import { AutoPlayVideo } from "./AutoPlayVideo"

/** Unseen-world replays: one reel at real time, longer runs at 20x. */
export function ReplayTheater({ replays }: { replays: Replay[] }) {
  const video = useRef<HTMLVideoElement | null>(null)
  const [active, setActive] = useState(replays[0])

  function seek(sec: number) {
    const v = video.current
    if (!v) return
    const go = () => {
      v.currentTime = sec
      v.play().catch(() => {})
    }
    if (v.readyState >= 1) go()
    else {
      v.addEventListener("loadedmetadata", go, { once: true })
      v.load()
    }
  }

  return (
    <div>
      <AutoPlayVideo
        key={active.id}
        videoRef={video}
        src={active.src}
        poster={active.poster}
        label={`Vanilla Java replay, ${active.label}`}
        className="rounded-md"
      />
      <div className="flex flex-col gap-4 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Replay" className="flex rounded-full bg-white/[0.06] p-1">
            {replays.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={r.id === active.id}
                onClick={() => setActive(r)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors sm:px-4 ${
                  r.id === active.id ? "bg-white text-black" : "text-mute hover:text-white"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <p className="font-mono text-[11px] text-mute">{active.proof}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {active.cuts.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => seek(c.sec)}
              className="rounded-full border border-line px-3 py-1.5 text-xs text-mute transition-colors hover:border-leaf hover:text-white"
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
