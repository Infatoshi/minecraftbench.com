"use client"

import { useEffect, useState } from "react"
import type { ModelEntry } from "../_lib/benchmark-data"
import { prefersReducedMotion, useInView } from "../_lib/use-in-view"
import { JumpToLine } from "./JumpToLine"
import { ModelName } from "./ModelName"

const CHARS_PER_SECOND = 70

/**
 * Types a verbatim agent message once it scrolls into view. The untyped tail
 * stays in the DOM (transparent), so layout never shifts and screen readers
 * always get the whole sentence.
 */
export function TypingQuote({
  entry,
  text,
  line,
  tone = "leaf",
}: {
  entry: ModelEntry
  text: string
  line: number
  tone?: "leaf" | "rose"
}) {
  const [ref, inView] = useInView<HTMLElement>("0px 0px -25% 0px")
  const [typed, setTyped] = useState(0)

  useEffect(() => {
    if (!inView) return
    if (prefersReducedMotion()) {
      setTyped(text.length)
      return
    }
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const n = Math.min(text.length, Math.floor(((now - start) / 1000) * CHARS_PER_SECOND))
      setTyped(n)
      if (n < text.length) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [inView, text])

  return (
    <figure ref={ref} className="mx-auto max-w-3xl py-4 text-center">
      <blockquote className="text-balance text-xl font-medium leading-snug tracking-tight text-white sm:text-[1.7rem]">
        “{text.slice(0, typed)}
        <span aria-hidden="true" className="relative">
          <span
            className={`caret absolute left-0.5 top-[0.12em] h-[1em] w-[2px] ${
              tone === "rose" ? "bg-rose" : "bg-(--accent)"
            }`}
          />
        </span>
        <span className={typed < text.length ? "opacity-0" : undefined}>{text.slice(typed)}”</span>
      </blockquote>
      <figcaption className="mt-5 flex items-center justify-center gap-3 text-xs text-mute">
        <span>
          <ModelName entry={entry} />
        </span>
        <JumpToLine line={line} />
      </figcaption>
    </figure>
  )
}
