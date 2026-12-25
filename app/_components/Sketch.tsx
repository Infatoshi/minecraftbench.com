"use client"

import type { CSSProperties, ReactNode } from "react"
import { arrowHead, iso, roughRect, type Pt } from "../_lib/sketch"
import { useInView } from "../_lib/use-in-view"

export const INK = "#e8e8ea"
export const GREEN = "#8fd320"
export const BLUE = "#6cb0ff"
export const ROSE = "#fb7185"
export const AMBER = "#fbbf24"
export const DIM = "#8b8b94"

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties

/** SVG canvas whose children draw themselves in once scrolled into view. */
export function SketchFigure({
  width,
  height,
  top = 0,
  label,
  interactive = false,
  children,
}: {
  width: number
  height: number
  top?: number
  label: string
  interactive?: boolean
  children: ReactNode
}) {
  const [ref, inView] = useInView<SVGSVGElement>("0px 0px -25% 0px")
  return (
    <svg
      ref={ref}
      viewBox={`0 ${top} ${width} ${height}`}
      role={interactive ? "group" : "img"}
      aria-label={label}
      data-visible={inView}
      className="sketch block h-auto w-full"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export function Stroke({
  d,
  color = INK,
  width = 2,
  at = 0,
}: {
  d: string
  color?: string
  width?: number
  at?: number
}) {
  return (
    <path className="sk-draw" d={d} pathLength={1} stroke={color} strokeWidth={width} style={delay(at)} />
  )
}

export function Fade({ at = 0, children }: { at?: number; children: ReactNode }) {
  return (
    <g className="sk-fade" style={delay(at)}>
      {children}
    </g>
  )
}

export function Note({
  x,
  y,
  size = 32,
  color = INK,
  anchor = "middle",
  at = 0,
  children,
}: {
  x: number
  y: number
  size?: number
  color?: string
  anchor?: "start" | "middle" | "end"
  at?: number
  children: ReactNode
}) {
  return (
    <text
      x={x}
      y={y}
      className="sk-fade font-display"
      fontSize={size}
      fontWeight={600}
      fill={color}
      textAnchor={anchor}
      style={delay(at)}
    >
      {children}
    </text>
  )
}

export function SketchBox({
  x,
  y,
  w,
  h,
  seed,
  color = INK,
  at = 0,
}: {
  x: number
  y: number
  w: number
  h: number
  seed: number
  color?: string
  at?: number
}) {
  return (
    <>
      <Fade at={at}>
        <rect x={x} y={y} width={w} height={h} rx={4} fill={color} fillOpacity={0.045} />
      </Fade>
      <Stroke d={roughRect(x, y, w, h, seed)} color={color} at={at} />
    </>
  )
}

/** Curved arrow with a dashed pulse travelling along it. */
export function SketchArrow({
  from,
  via,
  to,
  seed,
  color = GREEN,
  at = 0,
}: {
  from: Pt
  via: Pt
  to: Pt
  seed: number
  color?: string
  at?: number
}) {
  const d = `M${from[0]} ${from[1]}Q${via[0]} ${via[1]} ${to[0]} ${to[1]}`
  return (
    <>
      <Flow d={d} color={color} at={at} />
      <Stroke d={arrowHead(to, via, seed)} color={color} width={2.6} at={at + 350} />
    </>
  )
}

export function Flow({ d, color = GREEN, at = 0 }: { d: string; color?: string; at?: number }) {
  return (
    <Fade at={at}>
      <path d={d} stroke={color} strokeWidth={2} strokeOpacity={0.3} />
      <path className="sk-flow" d={d} stroke={color} strokeWidth={3} />
    </Fade>
  )
}

const poly = (pts: Pt[]) => pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")

/** One isometric block. Draw a pile back to front. */
export function Voxel({
  origin,
  size,
  at: [x, y, z],
  color,
}: {
  origin: Pt
  size: number
  at: readonly [number, number, number]
  color: string
}) {
  const p = (dx: number, dy: number, dz: number) => iso(origin, size, x + dx, y + dy, z + dz)
  const top = [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)]
  const left = [p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0)]
  const right = [p(1, 0, 1), p(1, 1, 1), p(1, 1, 0), p(1, 0, 0)]
  return (
    <g stroke={INK} strokeWidth={1.4} fill={color}>
      {/* opaque backing, so hidden edges stay hidden */}
      {[left, right, top].map((face, i) => (
        <polygon key={i} points={poly(face)} fill="#0f1013" />
      ))}
      <polygon points={poly(left)} fillOpacity={0.4} />
      <polygon points={poly(right)} fillOpacity={0.22} />
      <polygon points={poly(top)} fillOpacity={0.7} />
    </g>
  )
}
