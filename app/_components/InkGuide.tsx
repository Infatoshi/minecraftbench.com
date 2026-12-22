"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { arrowHead, inkSpline, type Pt } from "../_lib/sketch"
import { prefersReducedMotion } from "../_lib/use-in-view"

/** Turns waypoints into pen points, curling around the direction of travel at each loop. */
function curl(marks: { at: Pt; loop: number }[]): Pt[] {
  return marks.flatMap(({ at: [x, y], loop }, i) => {
    if (!loop) return [[x, y] as Pt]
    const a = (marks[i - 1] ?? marks[i]).at
    const b = (marks[i + 1] ?? marks[i]).at
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    const r = Math.abs(loop)
    const side = Math.sign(loop)
    return Array.from({ length: 9 }, (_, k): Pt => {
      const t = (k / 8) * Math.PI * 2
      const along = r * Math.sin(t) + (k / 8 - 0.5) * r * 0.9
      const out = side * r * (1 - Math.cos(t))
      return [x + ux * along - uy * out, y + uy * along + ux * out]
    })
  })
}

const GOLD = "#f5b84c"
/** The pen sits this far down the viewport. */
const PEN = 0.74
/** Seconds for the pen to close most of the gap to where the scroll wants it. */
const LAG = 0.16

/**
 * One waypoint of an ink stroke. Points sharing a `stroke` name are joined in
 * DOM order and the last one gets the arrowhead. Position them with classes;
 * a point hidden at some breakpoint is left out of the route there.
 */
export function InkPoint({
  stroke,
  color,
  loop,
  className = "",
}: {
  stroke: string
  /** Read from the first visible point of the stroke. */
  color?: string
  /** Curl radius in px. The sign picks the side; heading down, positive is left. */
  loop?: number
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      data-ink={stroke}
      data-ink-color={color}
      data-ink-loop={loop}
      className={`pointer-events-none h-px w-px ${className}`}
    />
  )
}

interface Route {
  name: string
  color: string
  d: string
  ghost: string
  head: string
}

interface Pen {
  /** Page-relative y the pen has to pass to have drawn sample i. */
  reach: number[]
  now: number
}

/**
 * Hand-drawn arrows behind the page content that draw themselves as the reader
 * scrolls, and undraw on the way back up. Geometry is measured from InkPoints;
 * every frame writes straight to the DOM, so scrolling never re-renders.
 */
export function InkGuide({ children, className = "" }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement | null>(null)
  const svg = useRef<SVGSVGElement | null>(null)
  const pens = useRef(new Map<string, Pen>())
  const [routes, setRoutes] = useState<Route[]>([])

  // Measure the waypoints and build the strokes.
  useEffect(() => {
    const el = root.current
    if (!el) return
    let raf = 0
    const measure = () => {
      raf = 0
      const box = el.getBoundingClientRect()
      const groups = new Map<string, { marks: { at: Pt; loop: number }[]; color: string }>()
      el.querySelectorAll<HTMLElement>("[data-ink]").forEach((m) => {
        if (!m.getClientRects().length) return
        const r = m.getBoundingClientRect()
        const [x, y] = [r.left - box.left, r.top - box.top]
        const name = m.dataset.ink as string
        const g = groups.get(name) ?? { marks: [], color: m.dataset.inkColor ?? GOLD }
        groups.set(name, g)
        g.marks.push({ at: [x, y], loop: Number(m.dataset.inkLoop ?? 0) })
      })
      const next: Route[] = []
      let seed = 700
      for (const [name, { marks, color }] of groups) {
        const pts = curl(marks)
        seed += 10
        if (pts.length < 2) continue
        const main = inkSpline(pts, seed, 0)
        next.push({
          name,
          color,
          d: main.d,
          ghost: inkSpline(pts, seed + 1, 2.4).d,
          head: arrowHead(pts[pts.length - 1], main.into, seed + 2, 20),
        })
      }
      setRoutes(next)
    }
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(measure)
    }
    const ro = new ResizeObserver(queue)
    ro.observe(el)
    document.fonts.ready.then(queue)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [])

  // Follow the scroll.
  useEffect(() => {
    const el = root.current
    const canvas = svg.current
    if (!el || !canvas || !routes.length) return
    const still = prefersReducedMotion()

    const strokes = [...canvas.querySelectorAll<SVGGElement>("g[data-route]")].map((g) => {
      const name = g.dataset.route as string
      const [ghost, line, head] = g.querySelectorAll("path")
      const total = line.getTotalLength()
      const ys = Array.from({ length: 61 }, (_, i) => line.getPointAtLength((i / 60) * total).y)
      const end = Math.max(ys[0] + 1, ...ys)
      let deepest = ys[0]
      const pen: Pen = {
        // Half pen height, half distance: level and looping stretches still take some scroll.
        reach: ys.map((y, i) => {
          deepest = Math.max(deepest, y)
          return (deepest + ys[0] + (i / 60) * (end - ys[0])) / 2
        }),
        now: pens.current.get(name)?.now ?? 0,
      }
      pens.current.set(name, pen)
      return { pen, ghost, line, head }
    })

    let raf = 0
    let last = 0
    const frame = (time: number) => {
      raf = 0
      const dt = last ? Math.min(0.05, (time - last) / 1000) : 1 / 60
      const vh = window.innerHeight
      const left = document.documentElement.scrollHeight - vh - window.scrollY
      // Over the last half screen the pen drops to the very bottom, so every stroke can finish.
      const drop = Math.max(0, 1 - left / (vh * 0.5)) * (1 - PEN)
      const at = vh * (PEN + drop) - el.getBoundingClientRect().top
      let moving = false
      for (const { pen, ghost, line, head } of strokes) {
        let i = 0
        while (i < 60 && pen.reach[i + 1] <= at) i++
        const part = i < 60 ? Math.max(0, Math.min(1, (at - pen.reach[i]) / (pen.reach[i + 1] - pen.reach[i] || 1))) : 0
        const target = still ? 1 : (i + part) / 60
        const gap = target - pen.now
        if (still || Math.abs(gap) < 0.0008) pen.now = target
        else {
          pen.now += gap * (1 - Math.exp(-dt / LAG))
          moving = true
        }
        const shown = pen.now > 0.002 ? "visible" : "hidden"
        for (const p of [ghost, line]) {
          p.style.strokeDashoffset = String(1 - pen.now)
          p.style.visibility = shown
        }
        head.style.strokeDashoffset = pen.now > 0.965 ? "0" : "1.02"
        head.style.visibility = shown
      }
      last = moving ? time : 0
      if (moving) raf = requestAnimationFrame(frame)
    }
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame)
    }
    wake()
    window.addEventListener("scroll", wake, { passive: true })
    window.addEventListener("resize", wake)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("scroll", wake)
      window.removeEventListener("resize", wake)
    }
  }, [routes])

  return (
    <div ref={root} className={`relative isolate ${className}`}>
      <svg
        ref={svg}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full overflow-hidden"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {routes.map((r) => (
          <g key={r.name} data-route={r.name} stroke={r.color}>
            <path className="ink" d={r.ghost} pathLength={1} strokeWidth={1.4} strokeOpacity={0.4} />
            <path className="ink" d={r.d} pathLength={1} strokeWidth={3} />
            <path className="ink ink-head" d={r.head} pathLength={1} strokeWidth={3} />
          </g>
        ))}
      </svg>
      {children}
    </div>
  )
}
