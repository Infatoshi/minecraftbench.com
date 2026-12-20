"use client"

import React, { useMemo, useState } from "react"
import {
  ACTIVITY_STYLES,
  type ActivityCategory,
  type FlameFrame,
} from "@/app/_lib/rl-mock"

function fmtHours(h: number): string {
  const hrs = Math.floor(h)
  const mins = Math.round((h - hrs) * 60)
  return `${hrs}h${mins.toString().padStart(2, "0")}m`
}

interface GanttLane {
  id: string
  label: string
  items: FlameFrame[]
}

/**
 * Excalidraw-themed parallel multi-lane Gantt chart:
 * - Clean sans-serif typography, smooth 1.5px strokes, rounded clean nodes (rx=6)
 * - Supports parallel agent/subagent/GPU execution lanes across the 24h timeline
 * - Click any block to zoom into that time window; hover for full run notes
 */
export function ExcalidrawGanttChart({
  frames,
  totalHours,
}: {
  frames: FlameFrame[]
  totalHours: number
}) {
  const [zoomWindow, setZoomWindow] = useState<[number, number] | null>(null)
  const [hovered, setHovered] = useState<FlameFrame | null>(null)
  const [activeCat, setActiveCat] = useState<ActivityCategory | "all">("all")

  const maxH = Math.max(totalHours, 24)
  const viewStart = zoomWindow ? zoomWindow[0] : 0
  const viewEnd = zoomWindow ? zoomWindow[1] : maxH
  const viewSpan = Math.max(0.25, viewEnd - viewStart)

  // Map hierarchical depth levels into parallel swimlanes (Main Agent, Subagent / Waves, GPU Jobs)
  const lanes: GanttLane[] = useMemo(() => {
    const laneNames: Record<number, string> = {
      1: "Main Agent",
      2: "Parallel Subagents",
      3: "GPU / Eval Jobs",
    }
    const out: GanttLane[] = []
    for (const d of [1, 2, 3]) {
      const items = frames.filter((f) => f.depth === d)
      if (items.length > 0) {
        out.push({ id: `lane-${d}`, label: laneNames[d], items })
      }
    }
    return out
  }, [frames])

  const ticks = useMemo(() => {
    const n = 6
    return Array.from({ length: n + 1 }, (_, i) => viewStart + (i / n) * viewSpan)
  }, [viewStart, viewSpan])

  const W = 1280
  const padL = 175
  const padR = 28
  const padT = 38
  const padB = 22
  const laneH = 66
  const laneGap = 14
  const plotW = W - padL - padR
  const H = padT + lanes.length * laneH + Math.max(0, lanes.length - 1) * laneGap + padB

  const xOf = (h: number) => padL + ((h - viewStart) / viewSpan) * plotW

  return (
    <div className="flex flex-col gap-4">
      {/* Top filter + zoom controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveCat("all")}
            className={`px-3 py-1 rounded-md border cursor-pointer transition-colors ${
              activeCat === "all"
                ? "bg-[#f0a93b] text-[#0e0f11] border-[#f0a93b] font-semibold"
                : "bg-[#15161a] text-[#e8e6e1] border-[#34363d] hover:border-[#8c5a1e]"
            }`}
          >
            All lanes
          </button>
          {(Object.keys(ACTIVITY_STYLES) as ActivityCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCat(activeCat === cat ? "all" : cat)}
              className={`px-3 py-1 rounded-md border cursor-pointer inline-flex items-center gap-2 transition-colors ${
                activeCat === cat
                  ? "bg-[#261e12] text-[#ffffff] border-[#f0a93b] font-semibold"
                  : "bg-[#15161a] text-[#e8e6e1] border-[#34363d] hover:border-[#8c5a1e]"
              }`}
            >
              <span
                className="inline-block w-3 h-3 rounded-[3px]"
                style={{
                  background: ACTIVITY_STYLES[cat].fill,
                  border: `1.5px solid ${ACTIVITY_STYLES[cat].border}`,
                }}
              />
              {ACTIVITY_STYLES[cat].name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          {zoomWindow ? (
            <button
              type="button"
              onClick={() => setZoomWindow(null)}
              className="px-3 py-1 rounded-md border border-[#f0a93b] bg-[#241c11] text-[#f0a93b] hover:bg-[#f0a93b] hover:text-[#0e0f11] font-semibold cursor-pointer"
            >
              reset zoom ({fmtHours(viewStart)} – {fmtHours(viewEnd)})
            </button>
          ) : (
            <span className="text-[#9c9a93]">click any block to zoom in</span>
          )}
        </div>
      </div>

      {/* Live hover annotation bar */}
      <div className="bg-[#121318] border border-[#2f3138] rounded-md px-4 py-2.5 text-sm flex flex-wrap items-center justify-between gap-3 min-h-[2.85rem]">
        {hovered ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span
                className="px-2 py-0.5 rounded text-xs font-semibold"
                style={{
                  background: ACTIVITY_STYLES[hovered.category].fill,
                  color: ACTIVITY_STYLES[hovered.category].text,
                  border: `1px solid ${ACTIVITY_STYLES[hovered.category].border}`,
                }}
              >
                {ACTIVITY_STYLES[hovered.category].name}
              </span>
              <span className="text-[#ffffff] font-semibold">{hovered.label}</span>
              <span className="text-[#c8c5bd]">{hovered.detail}</span>
            </div>
            <span className="font-mono text-xs text-[#f0a93b] font-semibold tabular whitespace-nowrap">
              {fmtHours(hovered.startH)} – {fmtHours(hovered.endH)} (
              {(hovered.endH - hovered.startH).toFixed(1)}h)
            </span>
          </>
        ) : (
          <span className="text-[#9c9a93] text-xs font-mono">
            hover any Gantt block for details · click a block to zoom into that window
          </span>
        )}
      </div>

      {/* Excalidraw-styled SVG Gantt Canvas */}
      <div className="w-full bg-[#101115] border border-[#2c2e35] rounded-lg p-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label="Parallel 24-hour agent Gantt chart"
        >
          {/* Vertical time gridlines */}
          {ticks.map((t, i) => {
            const x = xOf(t)
            return (
              <g key={i}>
                <line
                  x1={x}
                  x2={x}
                  y1={padT - 8}
                  y2={H - padB}
                  stroke="#23252c"
                  strokeWidth={1.2}
                  strokeDasharray="4 4"
                />
                <text
                  x={x}
                  y={padT - 15}
                  textAnchor="middle"
                  fill="#b8b5ad"
                  fontSize="12"
                  fontFamily="var(--font-mono)"
                >
                  {fmtHours(t)}
                </text>
              </g>
            )
          })}

          {/* Swimlanes */}
          {lanes.map((lane, lIdx) => {
            const yTop = padT + lIdx * (laneH + laneGap)
            const yMid = yTop + laneH / 2

            return (
              <g key={lane.id}>
                {/* Subtle lane track */}
                <rect
                  x={padL}
                  y={yTop}
                  width={plotW}
                  height={laneH}
                  rx={8}
                  fill="#14161b"
                  stroke="#252830"
                  strokeWidth={1.25}
                />

                {/* Lane label */}
                <text
                  x={padL - 16}
                  y={yMid + 4}
                  textAnchor="end"
                  fill="#e8e6e1"
                  fontSize="13"
                  fontWeight={600}
                  fontFamily="var(--font-sans)"
                >
                  {lane.label}
                </text>

                {/* Gantt task blocks */}
                {lane.items.map((item) => {
                  const s = Math.max(item.startH, viewStart)
                  const e = Math.min(item.endH, viewEnd)
                  if (e <= s) return null

                  const bx = xOf(s) + 2
                  const bw = Math.max(6, xOf(e) - xOf(s) - 4)
                  const by = yTop + 7
                  const bh = laneH - 14
                  const st = ACTIVITY_STYLES[item.category]
                  const dimmed = activeCat !== "all" && item.category !== activeCat
                  const isHov = hovered?.id === item.id

                  return (
                    <g
                      key={item.id}
                      opacity={dimmed ? 0.18 : 1}
                      onMouseEnter={() => setHovered(item)}
                      onMouseLeave={() => setHovered(null)}
                      onClick={() =>
                        setZoomWindow([
                          Math.max(0, item.startH - 0.5),
                          Math.min(maxH, item.endH + 0.5),
                        ])
                      }
                      style={{ cursor: "pointer" }}
                    >
                      <rect
                        x={bx}
                        y={by}
                        width={bw}
                        height={bh}
                        rx={7}
                        fill={st.fill}
                        stroke={isHov ? "#ffffff" : st.border}
                        strokeWidth={isHov ? 2 : 1.5}
                      />
                      {bw >= 72 && (
                        <clipPath id={`clip-${item.id}`}>
                          <rect x={bx + 8} y={by} width={bw - 16} height={bh} />
                        </clipPath>
                      )}
                      {bw >= 72 && (
                        <g clipPath={`url(#clip-${item.id})`}>
                          <text
                            x={bx + 10}
                            y={by + 21}
                            fill={st.text}
                            fontSize="12.5"
                            fontWeight={600}
                            fontFamily="var(--font-sans)"
                          >
                            {item.label}
                          </text>
                          {bw >= 135 && (
                            <text
                              x={bx + 10}
                              y={by + 39}
                              fill={st.text}
                              fillOpacity={0.82}
                              fontSize="11"
                              fontFamily="var(--font-mono)"
                            >
                              {(item.endH - item.startH).toFixed(1)}h · {item.detail}
                            </text>
                          )}
                        </g>
                      )}
                    </g>
                  )
                })}
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
