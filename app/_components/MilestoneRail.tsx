"use client"

import { useEffect, useRef, useState } from "react"
import type { RunStory } from "../_lib/benchmark-data"
import { ModelName } from "./ModelName"

/**
 * Chapter navigation: a sticky rail on large screens, a slim bar under the nav
 * on small ones. The observer picks the active chapter; the scroll handler only
 * writes the fill amount to a CSS variable, so scrolling never re-renders.
 */
export function MilestoneRail({ story }: { story: RunStory }) {
  const { entry, chapters } = story
  const [active, setActive] = useState(0)
  const root = useRef<HTMLElement | null>(null)
  const pills = useRef<HTMLOListElement | null>(null)

  useEffect(() => {
    const sections = chapters.map((c) => document.getElementById(c.id)).filter(
      (el): el is HTMLElement => el !== null,
    )

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(sections.indexOf(e.target as HTMLElement))
        }
      },
      { rootMargin: "-45% 0px -54% 0px" },
    )
    sections.forEach((s) => io.observe(s))

    let raf = 0
    const paint = () => {
      raf = 0
      const mid = window.innerHeight * 0.45
      let at = 0
      sections.forEach((s, i) => {
        const r = s.getBoundingClientRect()
        if (r.top <= mid) at = i + Math.min(1, (mid - r.top) / r.height)
      })
      root.current?.style.setProperty("--fill", String(Math.min(1, at / (sections.length - 1))))
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(paint)
    }
    paint()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
    }
  }, [chapters])

  // Keep the active pill centered on small screens without moving the page.
  useEffect(() => {
    const list = pills.current
    const pill = list?.children[active] as HTMLElement | undefined
    if (list && pill) {
      list.scrollTo({
        left: pill.offsetLeft - (list.clientWidth - pill.offsetWidth) / 2,
        behavior: "smooth",
      })
    }
  }, [active])

  return (
    <nav
      ref={root}
      aria-label="Chapters"
      className="sticky top-14 z-40 -mx-4 self-start sm:-mx-6 lg:top-24 lg:mx-0"
    >
      {/* small screens */}
      <div className="border-b border-white/[0.07] bg-void/85 backdrop-blur-xl lg:hidden">
        <ol ref={pills} className="relative flex gap-1 overflow-x-auto px-4 py-2 [scrollbar-width:none]">
          {chapters.map((c, i) => (
            <li key={c.id} className="shrink-0">
              <a
                href={`#${c.id}`}
                aria-current={i === active ? "step" : undefined}
                className={`block rounded-full px-3 py-1.5 text-xs transition-colors ${
                  i === active ? "bg-white text-black" : "text-mute"
                }`}
              >
                {c.title}
              </a>
            </li>
          ))}
        </ol>
        <div className="h-0.5 origin-left bg-(--accent)" style={{ transform: "scaleX(var(--fill, 0))" }} />
      </div>

      <p className="mb-3 hidden text-[15px] font-semibold tracking-tight lg:block">
        <ModelName entry={entry} />
      </p>

      {/* large screens: dots sit at the center of equal-height rows */}
      <div className="relative hidden lg:block">
        <div className="absolute bottom-7 left-[7px] top-7 w-0.5 rounded-full bg-white/10">
          <div
            className="h-full w-full origin-top rounded-full bg-(--accent) shadow-[0_0_14px_2px_color-mix(in_srgb,var(--accent)_55%,transparent)]"
            style={{ transform: "scaleY(var(--fill, 0))" }}
          />
        </div>
        <ol>
          {chapters.map((c, i) => {
            const on = i === active
            const past = i <= active
            return (
              <li key={c.id}>
                <a
                  href={`#${c.id}`}
                  aria-current={on ? "step" : undefined}
                  className="group flex h-14 items-center gap-5"
                >
                  <span
                    className={`relative h-4 w-4 shrink-0 rounded-full border-2 transition-all duration-300 ${
                      past
                        ? c.danger
                          ? "border-rose bg-rose"
                          : "border-(--accent) bg-(--accent)"
                        : "border-zinc-700 bg-void group-hover:border-zinc-400"
                    } ${on ? "scale-125 ring-4 ring-white/10" : ""}`}
                  />
                  <span className={`min-w-0 transition-opacity ${on ? "" : "opacity-55 group-hover:opacity-100"}`}>
                    <span className="flex items-baseline gap-2">
                      <span className="truncate text-[13px] font-medium">{c.title}</span>
                    </span>
                    <span className="block truncate text-[11px] text-mute">
                      <span className="font-mono">{c.time}</span> · {c.sub}
                    </span>
                  </span>
                </a>
              </li>
            )
          })}
        </ol>
      </div>
    </nav>
  )
}
