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

export function InteractiveFlameGraph({
  frames,
  totalHours,
}: {
  frames: FlameFrame[]
  totalHours: number
}) {
  const [zoomStack, setZoomStack] = useState<FlameFrame[]>([])
  const [hovered, setHovered] = useState<FlameFrame | null>(null)
  const [activeCat, setActiveCat] = useState<ActivityCategory | "all">("all")

  const currentZoom = zoomStack[zoomStack.length - 1] ?? null
  const viewStart = currentZoom ? currentZoom.startH : 0
  const viewEnd = currentZoom ? currentZoom.endH : Math.max(totalHours, 24)
  const viewSpan = Math.max(0.05, viewEnd - viewStart)

  const maxDepth = useMemo(
    () => frames.reduce((m, f) => Math.max(m, f.depth), 0),
    [frames],
  )

  const visibleByDepth = useMemo(() => {
    const map: Record<number, FlameFrame[]> = {}
    for (let d = 0; d <= maxDepth; d++) map[d] = []
    for (const f of frames) {
      if (f.endH <= viewStart || f.startH >= viewEnd) continue
      map[f.depth].push(f)
    }
    return map
  }, [frames, maxDepth, viewStart, viewEnd])

  const inspected = hovered ?? currentZoom ?? frames[0] ?? null

  const handleClickFrame = (f: FlameFrame) => {
    if (f.depth === 0) {
      setZoomStack([])
      return
    }
    const existingIdx = zoomStack.findIndex((z) => z.id === f.id)
    if (existingIdx >= 0) {
      setZoomStack(zoomStack.slice(0, existingIdx + 1))
    } else {
      setZoomStack([...zoomStack, f])
    }
  }

  const ticks = useMemo(() => {
    const n = 6
    return Array.from({ length: n + 1 }, (_, i) => viewStart + (i / n) * viewSpan)
  }, [viewStart, viewSpan])

  return (
    <div className="flex flex-col gap-4">
      {/* Zoom breadcrumbs */}
      <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setZoomStack([])}
            className={`px-3 py-1 border cursor-pointer ${
              zoomStack.length === 0
                ? "bg-[#2a2115] text-[#f0a93b] border-[#8c5a1e] font-semibold"
                : "bg-[#151619] text-[#d4d1c9] border-[#34353b] hover:text-[#ffffff]"
            }`}
          >
            full run ({fmtHours(0)} – {fmtHours(Math.max(totalHours, 24))})
          </button>
          {zoomStack.map((z, idx) => (
            <React.Fragment key={z.id}>
              <span className="text-[#7a7871]">/</span>
              <button
                type="button"
                onClick={() => setZoomStack(zoomStack.slice(0, idx + 1))}
                className={`px-3 py-1 border cursor-pointer ${
                  idx === zoomStack.length - 1
                    ? "bg-[#f0a93b] text-[#0e0f11] border-[#f0a93b] font-semibold"
                    : "bg-[#151619] text-[#e8e6e1] border-[#34353b] hover:text-[#ffffff]"
                }`}
              >
                {z.label}
              </button>
            </React.Fragment>
          ))}
          {zoomStack.length > 0 && (
            <button
              type="button"
              onClick={() => setZoomStack([])}
              className="ml-1 px-3 py-1 border border-[#f0a93b] bg-[#241c11] text-[#f0a93b] hover:bg-[#f0a93b] hover:text-[#0e0f11] font-semibold cursor-pointer"
            >
              reset zoom
            </button>
          )}
        </div>

        <span className="text-[#b8b5ad] text-xs">
          click any block to zoom in · click top bar to zoom out
        </span>
      </div>

      {/* High-contrast category filter legend */}
      <div className="flex flex-wrap items-center gap-2 font-mono text-[13px]">
        <button
          type="button"
          onClick={() => setActiveCat("all")}
          className={`px-3 py-1 border cursor-pointer ${
            activeCat === "all"
              ? "bg-[#f0a93b] text-[#0e0f11] border-[#f0a93b] font-semibold"
              : "bg-[#151619] text-[#d4d1c9] border-[#34353b] hover:text-[#ffffff]"
          }`}
        >
          All
        </button>
        {(Object.keys(ACTIVITY_STYLES) as ActivityCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCat(activeCat === cat ? "all" : cat)}
            className={`px-3 py-1 border cursor-pointer inline-flex items-center gap-2 ${
              activeCat === cat
                ? "bg-[#241c11] text-[#ffffff] border-[#f0a93b] font-semibold"
                : "bg-[#151619] text-[#e8e6e1] border-[#34353b] hover:border-[#8c5a1e]"
            }`}
          >
            <span
              className="inline-block w-3 h-3 shrink-0"
              style={{ background: ACTIVITY_STYLES[cat].fill }}
            />
            {ACTIVITY_STYLES[cat].name}
          </button>
        ))}
      </div>

      {/* Generous live annotation readout bar */}
      <div className="bg-[#0b0c0e] border border-[#34353b] px-4 py-3 font-mono text-sm flex flex-wrap items-center justify-between gap-3 min-h-[3.25rem]">
        {inspected ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span
                className="px-2 py-0.5 text-xs font-semibold"
                style={{
                  background: ACTIVITY_STYLES[inspected.category].fill,
                  color: ACTIVITY_STYLES[inspected.category].text,
                }}
              >
                {ACTIVITY_STYLES[inspected.category].name}
              </span>
              <span className="text-[#ffffff] font-semibold">
                {inspected.label}
              </span>
              <span className="text-[#c8c5bd]">{inspected.detail}</span>
            </div>
            <span className="text-[#f0a93b] font-semibold tabular whitespace-nowrap">
              {fmtHours(inspected.startH)} – {fmtHours(inspected.endH)} ·{" "}
              {(inspected.endH - inspected.startH).toFixed(1)}h (
              {(
                ((inspected.endH - inspected.startH) /
                  Math.max(totalHours, 0.1)) *
                100
              ).toFixed(0)}
              %)
            </span>
          </>
        ) : (
          <span className="text-[#b8b5ad]">
            hover or click any span to inspect full wave notes
          </span>
        )}
      </div>

      {/* Clear time axis ticks */}
      <div className="flex justify-between font-mono text-xs text-[#b8b5ad] px-1">
        {ticks.map((t, i) => (
          <span key={i} className="tabular">
            {fmtHours(t)}
          </span>
        ))}
      </div>

      {/* Tall, spacious stacked flame rows with 2-line annotations */}
      <div className="flex flex-col gap-1.5 bg-[#090a0c] border border-[#2a2c32] p-3">
        {Array.from({ length: maxDepth + 1 }, (_, d) => {
          const row = visibleByDepth[d] ?? []
          const isRoot = d === 0
          return (
            <div
              key={d}
              className={`relative w-full bg-[#111216] ${isRoot ? "h-9" : "h-12"}`}
            >
              {row.map((f) => {
                const clippedStart = Math.max(f.startH, viewStart)
                const clippedEnd = Math.min(f.endH, viewEnd)
                const leftPct = ((clippedStart - viewStart) / viewSpan) * 100
                const widthPct = ((clippedEnd - clippedStart) / viewSpan) * 100
                if (widthPct <= 0.15) return null

                const st = ACTIVITY_STYLES[f.category]
                const isSelected = currentZoom?.id === f.id
                const isDimmed = activeCat !== "all" && f.category !== activeCat
                const dur = (f.endH - f.startH).toFixed(1)

                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleClickFrame(f)}
                    onMouseEnter={() => setHovered(f)}
                    onMouseLeave={() => setHovered(null)}
                    className="absolute top-0 bottom-0 px-2.5 py-1 text-left font-mono overflow-hidden cursor-pointer transition-opacity flex flex-col justify-center"
                    style={{
                      left: `${leftPct}%`,
                      width: `calc(${widthPct}% - 3px)`,
                      background: st.fill,
                      color: st.text,
                      border: isSelected
                        ? "2px solid #ffffff"
                        : `1px solid ${st.border}`,
                      opacity: isDimmed ? 0.18 : 1,
                    }}
                    title={`${f.label} (${dur}h): ${f.detail}`}
                  >
                    {widthPct >= 5 && (
                      <span className="text-xs font-semibold leading-tight truncate block">
                        {f.label}
                      </span>
                    )}
                    {!isRoot && widthPct >= 11 && (
                      <span
                        className="text-[11px] leading-tight truncate block opacity-85"
                        style={{ color: st.text }}
                      >
                        {dur}h · {f.detail}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}
