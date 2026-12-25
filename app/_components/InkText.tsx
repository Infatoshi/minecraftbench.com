"use client"

import { Fragment, type CSSProperties } from "react"
import { useInView } from "../_lib/use-in-view"

/**
 * Text that writes itself, word by word, when scrolled into view. Words are
 * only clipped, so layout never moves and screen readers get plain text.
 */
export function InkText({ text, className = "" }: { text: string; className?: string }) {
  const [ref, inView] = useInView<HTMLSpanElement>("0px 0px -12% 0px")
  const words = text.split(" ")
  let at = 0
  return (
    <span ref={ref} data-visible={inView} className={`ink-text ${className}`}>
      {words.map((w, i) => {
        const start = at
        const ms = 90 + w.length * 26
        at += ms * 0.8
        return (
          <Fragment key={i}>
            {i > 0 && " "}
            <span className="ink-word" style={{ "--d": `${Math.round(start)}ms`, "--t": `${ms}ms` } as CSSProperties}>
              {w}
            </span>
          </Fragment>
        )
      })}
    </span>
  )
}

const HERO = ["12 H100 hours.", "Beat Minecraft."]

/**
 * The headline: each letter is outlined by the pen, then inked in. CSS only, so it starts on first paint.
 * Two lines on small screens, one on large, which keeps the runs above the fold.
 */
export function HeroInk() {
  return (
    <h1>
      <span className="sr-only">{HERO.join(" ")}</span>
      <HeroSheet
        rows={HERO}
        width={1000}
        height={318}
        underline="M118 300C300 284 610 280 886 290C700 291 480 296 330 308"
        className="lg:hidden"
      />
      <HeroSheet
        rows={[HERO.join(" ")]}
        width={1880}
        height={172}
        underline="M180 158C620 142 1220 138 1700 148C1380 149 960 153 660 165"
        className="hidden lg:block"
      />
    </h1>
  )
}

function HeroSheet({
  rows,
  width,
  height,
  underline,
  className,
}: {
  rows: string[]
  width: number
  height: number
  underline: string
  className: string
}) {
  let n = 0
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className={`h-auto w-full overflow-visible font-display ${className}`}
    >
      {rows.map((line, row) => (
        <text key={line} x={width / 2} y={118 + row * 142} textAnchor="middle" fontSize={152} fontWeight={700}>
          {[...line].map((c, i) => (
            <tspan key={i} className="hero-letter" style={{ "--d": `${n++ * 26}ms` } as CSSProperties}>
              {c}
            </tspan>
          ))}
        </text>
      ))}
      <path
        className="hero-line"
        pathLength={1}
        d={underline}
        fill="none"
        stroke="#f5b84c"
        strokeWidth={6}
        strokeLinecap="round"
      />
    </svg>
  )
}
