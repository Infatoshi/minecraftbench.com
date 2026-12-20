"use client"

import React, { useEffect, useMemo, useState } from "react"
import type { ModelRun, SeedTrajectory } from "@/app/_lib/rl-mock"
import { MILESTONES, MilestoneIcon, SvgMilestoneIcon } from "./icons"
import { ExcalidrawGanttChart } from "./gantt-chart"

type ScaleMode = "linear" | "log"
type SeedCount = 8 | 16 | 32

function fmtMin(m: number): string {
  const mins = Math.floor(m)
  const secs = Math.round((m - mins) * 60)
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

function buildStepPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return ""
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].x.toFixed(1)} ${pts[i - 1].y.toFixed(1)}`
    d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`
  }
  return d
}

/** Crisp block-themed gold glossary term with square [?] badge and hover formula tooltip */
function MetricTerm({
  label,
  formula,
  desc,
}: {
  label: string
  formula?: string
  desc: string
}) {
  return (
    <span className="relative inline-flex items-center gap-1.5 group/tip cursor-help font-mono text-xs font-semibold normal-case tracking-normal">
      <span className="text-[#f0a93b] border-b border-[#6e4c1d] group-hover/tip:border-[#f0a93b] pb-0.5 transition-colors">
        {label}
      </span>
      <span
        className="inline-flex items-center justify-center w-4 h-4 bg-[#1c1710] border border-[#6e4c1d] group-hover/tip:border-[#f0a93b] group-hover/tip:bg-[#f0a93b] text-[#f0a93b] group-hover/tip:text-[#0e0f11] text-[10px] font-mono font-bold leading-none transition-colors"
        aria-hidden="true"
      >
        ?
      </span>
      <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute left-0 top-full mt-2 z-40 w-64 bg-[#0b0c0e] border border-[#f0a93b] px-3 py-2.5 text-left font-mono text-xs font-normal normal-case tracking-normal shadow-2xl">
        {formula && (
          <span className="block text-[#f0a93b] font-semibold mb-1">
            {formula}
          </span>
        )}
        <span className="block text-[#d4d1c9] leading-relaxed">{desc}</span>
      </span>
    </span>
  )
}

/** Visual 24-hour clock dial showing wall-clock budget consumed */
function Clock24h({
  hours,
  budget = 24,
  color = "#f0a93b",
}: {
  hours: number
  budget?: number
  color?: string
}) {
  const frac = Math.max(0, Math.min(1, hours / budget))
  const r = 8.5
  const cx = 11
  const cy = 11
  const angle = frac * 2 * Math.PI - Math.PI / 2
  const x2 = cx + r * Math.cos(angle)
  const y2 = cy + r * Math.sin(angle)
  const largeArc = frac > 0.5 ? 1 : 0

  return (
    <span
      className="inline-flex items-center gap-2 font-mono text-xs text-[#d4d1c9] tabular whitespace-nowrap"
      title={`${hours.toFixed(1)}h used of ${budget}h wall-clock ceiling`}
    >
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="#16171b"
          stroke="#4a4842"
          strokeWidth="1.2"
        />
        {frac >= 0.999 ? (
          <circle cx={cx} cy={cy} r={r - 0.8} fill={color} fillOpacity={0.85} />
        ) : frac > 0 ? (
          <path
            d={`M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`}
            fill={color}
            fillOpacity={0.85}
          />
        ) : null}
        {/* Subtle 12/3/6/9 clock ticks */}
        <line x1={cx} y1="2.5" x2={cx} y2="4.5" stroke="#0e0f11" strokeWidth="1" />
        <line x1="19.5" y1={cy} x2="17.5" y2={cy} stroke="#0e0f11" strokeWidth="1" />
        <line x1={cx} y1="19.5" x2={cx} y2="17.5" stroke="#0e0f11" strokeWidth="1" />
        <line x1="2.5" y1={cy} x2="4.5" y2={cy} stroke="#0e0f11" strokeWidth="1" />
        <circle cx={cx} cy={cy} r="1.4" fill="#0e0f11" />
      </svg>
      <span>{hours > 0 ? `${hours.toFixed(1)}h` : "-"}</span>
    </span>
  )
}

export function RLBenchmarkPreview({ runs }: { runs: ModelRun[] }) {
  const [scale, setScale] = useState<ScaleMode>("linear")
  const [xCardMode, setXCardMode] = useState(false)
  const [hoveredModel, setHoveredModel] = useState<string | null>(null)
  const [hoveredStage, setHoveredStage] = useState<number | null>(null)
  const [inspectedRunId, setInspectedRunId] = useState<string | null>(null)

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("inspect")
    if (q) setInspectedRunId(q)
  }, [])

  const nonBaselineRuns = useMemo(() => runs.filter((r) => !r.isBaseline), [runs])
  const inspectedRun = useMemo(
    () => nonBaselineRuns.find((r) => r.id === inspectedRunId) ?? null,
    [nonBaselineRuns, inspectedRunId],
  )

  useEffect(() => {
    if (!inspectedRun) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInspectedRunId(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [inspectedRun])

  return (
    <div className="flex flex-col gap-12">
      {/* CHART 1 (HERO): Tech-Tree Survival Curve */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-[#f5f3ee]">
            unseen t=0 survival curve
            <span className="chart-subtitle">
              % of 256 fresh worlds reaching each milestone with zero deaths · click any curve to inspect
            </span>
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            {(["linear", "log"] as ScaleMode[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScale(s)}
                className={`px-2.5 py-1 border cursor-pointer transition-colors ${
                  scale === s
                    ? "bg-[#f0a93b] text-[#0e0f11] border-[#f0a93b] font-semibold"
                    : "bg-[#151619] text-[#b8b5ad] border-[#2d2e33] hover:text-[#f5f3ee]"
                }`}
              >
                {s === "linear" ? "linear %" : "log % (tails)"}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setXCardMode((x) => !x)}
              className={`px-2.5 py-1 border cursor-pointer transition-colors ${
                xCardMode
                  ? "bg-[#2a2115] text-[#f0a93b] border-[#f0a93b]"
                  : "bg-[#151619] text-[#b8b5ad] border-[#2d2e33] hover:text-[#f5f3ee]"
              }`}
            >
              x-post 16:9
            </button>
          </div>
        </div>

        <div
          className={
            xCardMode
              ? "w-full max-w-[960px] mx-auto bg-[#0c0d0f] border border-[#3a2d1b] p-6"
              : "w-full bg-[#111215] border border-[#26272b] p-4 sm:p-5"
          }
        >
          {/* High-contrast top legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 font-mono text-[13px]">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {nonBaselineRuns.map((r) => {
                const peak = MILESTONES[r.peakStage - 1]
                const dimmed = hoveredModel != null && hoveredModel !== r.id
                return (
                  <button
                    key={r.id}
                    type="button"
                    onMouseEnter={() => setHoveredModel(r.id)}
                    onMouseLeave={() => setHoveredModel(null)}
                    onClick={() => setInspectedRunId(r.id)}
                    className="inline-flex items-center gap-2 cursor-pointer group"
                    style={{ opacity: dimmed ? 0.3 : 1 }}
                  >
                    <span
                      className="inline-block w-3.5 h-[3px]"
                      style={{ background: r.color }}
                    />
                    <span className="text-[#f5f3ee] font-semibold group-hover:text-[#f0a93b] transition-colors">
                      {r.model}
                    </span>
                    <span className="text-[#c8c5bd] tabular">
                      {r.meanStage256.toFixed(2)}
                    </span>
                    {peak && <MilestoneIcon id={peak.id} size={18} />}
                  </button>
                )
              })}
            </div>
            {hoveredStage != null && (
              <span className="text-[#f0a93b] tabular font-semibold">
                {MILESTONES[hoveredStage - 1].label}
              </span>
            )}
          </div>

          <SurvivalCurveChart
            runs={nonBaselineRuns}
            scale={scale}
            hoveredModel={hoveredModel}
            hoveredStage={hoveredStage}
            onHoverModel={setHoveredModel}
            onHoverStage={setHoveredStage}
            onSelectModel={setInspectedRunId}
          />

          {xCardMode && (
            <div className="flex items-center justify-between mt-4 pt-2 border-t border-[#222327] font-mono text-xs text-[#9c9a93]">
              <span>
                minecraftbench.com · 24h autonomous RL · 1x H100 PCIe · Vanilla Java 1.7.10 verified
              </span>
              <span className="text-[#f0a93b]">example preview data</span>
            </div>
          )}
        </div>
      </section>

      {/* CHART 2: Unified Runs Table (click any row or top curve to open Run Inspector) */}
      <section className="flex flex-col gap-3">
        <h2 className="text-[#f5f3ee]">
          runs
          <span className="chart-subtitle">
            256 unseen t=0 worlds · all listed runs pass Vanilla Java 1.7.10 bit-exact replay
          </span>
        </h2>
        <div className="overflow-x-visible">
          <table className="term tabular text-xs">
            <thead>
              <tr>
                <th className="!font-mono !text-xs !font-semibold !text-[#b8b5ad]">
                  model
                </th>
                <th className="!font-mono !text-xs">
                  <MetricTerm
                    label="peak"
                    formula="max milestone (0 deaths)"
                    desc="Furthest survival milestone reached with zero deaths and the share of unseen worlds that reached it."
                  />
                </th>
                <th className="!font-mono !text-xs">
                  <MetricTerm
                    label="mean"
                    formula="(1/N) * Σ max_stage_0d"
                    desc="Average zero-death milestone depth across all 256 unseen worlds. Equals the area under the survival curve above."
                  />
                </th>
                <th className="w-[34%] !font-mono !text-xs">
                  <MetricTerm
                    label="best run (0m–20m)"
                    formula="fastest deepest 0d seed"
                    desc="Deepest zero-death unseen run plotted on a 20-minute in-game timeline with milestone icons at exact split times."
                  />
                </th>
                <th className="!font-mono !text-xs">
                  <MetricTerm
                    label="obs"
                    formula="policy-chosen WxH RGB+HUD"
                    desc="Observation resolution chosen by the agent. Vanilla HUD and open GUI containers are rendered into the pixels; no structured state."
                  />
                </th>
                <th className="!font-mono !text-xs">
                  <MetricTerm
                    label="sps"
                    formula="peak env-steps / sec"
                    desc="Peak simulation plus training throughput achieved by the agent's custom loop on 1x H100 PCIe."
                  />
                </th>
                <th className="!font-mono !text-xs">
                  <MetricTerm
                    label="time"
                    formula="wall-clock / 24h cap"
                    desc="Total wall-clock hours used before self-termination or the 24h ceiling."
                  />
                </th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r, idx) => {
                const peakMeta =
                  r.peakStage > 0 ? MILESTONES[r.peakStage - 1] : null
                const best = r.trajectories32[0]
                const endMin =
                  best && best.splits.length > 0
                    ? best.splits[best.splits.length - 1].minute
                    : null

                return (
                  <tr
                    key={r.id}
                    className={`${r.isBaseline ? "opacity-55" : ""} hover:!bg-[#241c11]`}
                    onClick={() => {
                      if (!r.isBaseline) setInspectedRunId(r.id)
                    }}
                    style={{ cursor: r.isBaseline ? "default" : "pointer" }}
                  >
                    <td className="font-mono text-[13px] text-[#f5f3ee] whitespace-nowrap">
                      <span
                        className="inline-block w-2.5 h-2.5 mr-2.5"
                        style={{ background: r.color }}
                      />
                      {r.model}
                    </td>

                    <td className="whitespace-nowrap">
                      {peakMeta ? (
                        <span
                          className="inline-flex items-center gap-2 font-mono text-[#f0a93b]"
                          title={`${peakMeta.label}: ${r.reach256[r.peakStage - 1]} of 256 unseen worlds`}
                        >
                          <MilestoneIcon id={peakMeta.id} size={24} />
                          <span className="text-xs text-[#d4d1c9]">
                            {((r.reach256[r.peakStage - 1] / 256) * 100).toFixed(1)}%
                          </span>
                        </span>
                      ) : (
                        <span className="text-[#66655f]">-</span>
                      )}
                    </td>

                    <td
                      className={
                        idx === 0
                          ? "font-mono text-sm font-bold text-[#f0a93b]"
                          : "font-mono text-sm text-[#e8e6e1]"
                      }
                    >
                      {r.meanStage256.toFixed(2)}
                    </td>

                    {/* Inline visual Best Run timeline (replaces redundant separate speedrun section) */}
                    <td className="min-w-[260px]">
                      {best && best.splits.length > 0 && endMin != null ? (
                        <div className="flex items-center gap-3">
                          <div className="relative h-8 flex-1 flex items-center">
                            <div className="absolute left-0 right-0 h-[2px] bg-[#24252a]" />
                            <div
                              className="absolute left-0 h-[3px]"
                              style={{
                                width: `${(endMin / 20) * 100}%`,
                                background: r.color,
                              }}
                            />
                            {best.splits.map((sp) => {
                              const meta = MILESTONES[sp.stage - 1]
                              const leftPct = (sp.minute / 20) * 100
                              const isLast = sp.stage === best.maxStage
                              return (
                                <div
                                  key={sp.stage}
                                  className="absolute -translate-x-1/2 flex items-center justify-center"
                                  style={{ left: `${leftPct}%` }}
                                  title={`${meta.label} at ${fmtMin(sp.minute)} (seed ${best.seed})`}
                                >
                                  <MilestoneIcon
                                    id={meta.id}
                                    size={isLast ? 24 : 16}
                                  />
                                </div>
                              )
                            })}
                          </div>
                          <span
                            className="font-mono text-xs font-semibold tabular whitespace-nowrap"
                            style={{ color: r.color }}
                          >
                            {fmtMin(endMin)}
                          </span>
                        </div>
                      ) : (
                        <span className="font-mono text-xs text-[#66655f]">
                          no milestones
                        </span>
                      )}
                    </td>

                    <td className="font-mono text-xs text-[#c8c5bd] whitespace-nowrap">
                      {r.obsChoice}
                    </td>

                    <td className="font-mono text-xs text-[#c8c5bd] whitespace-nowrap">
                      {r.peakEnvSps.replace(" env-steps/s", "/s")}
                    </td>

                    <td className="whitespace-nowrap">
                      <Clock24h
                        hours={r.hoursUsed}
                        budget={r.hoursBudget}
                        color={r.color}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* FULL-WIDTH SPACIOUS RUN INSPECTOR MODAL */}
      {inspectedRun && (
        <RunInspectorModal
          run={inspectedRun}
          onClose={() => setInspectedRunId(null)}
        />
      )}
    </div>
  )
}

function RunInspectorModal({
  run,
  onClose,
}: {
  run: ModelRun
  onClose: () => void
}) {
  const [seedCount, setSeedCount] = useState<SeedCount>(16)
  const peakMeta = run.peakStage > 0 ? MILESTONES[run.peakStage - 1] : null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/82 backdrop-blur-[2px] flex items-start justify-center overflow-y-auto p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-[96vw] max-w-[1420px] bg-[#0e0f12] border border-[#f0a93b] p-5 sm:p-8 flex flex-col gap-8 my-3"
        style={{ boxShadow: "0 24px 90px rgba(0, 0, 0, 0.9)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#2a2b30]">
          <div className="flex flex-wrap items-center gap-3.5">
            <span
              className="inline-block w-3.5 h-3.5"
              style={{ background: run.color }}
            />
            <h2 className="text-[#f5f3ee] text-lg">{run.model}</h2>
            {peakMeta && <MilestoneIcon id={peakMeta.id} size={30} />}
            <Clock24h hours={run.hoursUsed} budget={run.hoursBudget} color={run.color} />
            {run.isolatedPeak && (
              <span className="font-mono text-xs px-2.5 py-1 border border-[#8c5a1e] bg-[#241a0d] text-[#f0a93b]">
                {run.isolatedPeak}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-xs px-3.5 py-1.5 border border-[#45464d] bg-[#16171b] text-[#f5f3ee] hover:border-[#f0a93b] hover:text-[#f0a93b] cursor-pointer"
          >
            esc / close ×
          </button>
        </div>

        {/* Compact Metrics Strip with Hover Formula Tooltips + Java Brief */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 font-mono">
          <MetricTile
            term={
              <MetricTerm
                label="mean"
                formula="(1/256) * Σ max_stage_0d"
                desc="Average zero-death milestone reached across 256 unseen t=0 seeds."
              />
            }
            value={run.meanStage256.toFixed(2)}
            accent
          />
          <MetricTile
            term={
              <MetricTerm
                label="peak"
                formula="max milestone (0d)"
                desc="Furthest milestone reached with zero deaths and share of unseen worlds reaching it."
              />
            }
            value={
              peakMeta
                ? `${((run.reach256[run.peakStage - 1] / 256) * 100).toFixed(1)}%`
                : "0.0%"
            }
          />
          <MetricTile
            term={
              <MetricTerm
                label="obs"
                formula="policy-chosen WxH"
                desc="Legal client pixel resolution with HUD and GUI rendered in-frame."
              />
            }
            value={run.obsChoice}
          />
          <MetricTile
            term={
              <MetricTerm
                label="sps"
                formula="peak env-steps/s"
                desc="Peak training throughput measured on 1x H100 PCIe."
              />
            }
            value={run.peakEnvSps}
          />
          <MetricTile
            term={
              <MetricTerm
                label="gpu util"
                formula="mean SM util · waves"
                desc="Average GPU utilization across the run and total logged experiment waves."
              />
            }
            value={`${run.avgGpuUtilPct}% · ${run.totalWaves} waves`}
          />
          <MetricTile
            term={
              <MetricTerm
                label="java brief"
                formula="0 field mismatches"
                desc="Every top milestone episode replayed tick-for-tick on unmodified Vanilla Java 1.7.10 (END EQUAL)."
              />
            }
            value={run.javaProofs}
            accent
          />
        </div>

        {/* Excalidraw-themed Parallel 24h Gantt Chart */}
        <div className="flex flex-col gap-3">
          <h3 className="text-[#f5f3ee] text-sm">
            24h parallel execution timeline
          </h3>
          <ExcalidrawGanttChart
            frames={run.flameFrames}
            totalHours={run.hoursUsed}
          />
        </div>

        {/* Per-Model 8/16/32 Unseen Seed Trajectories */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[#f5f3ee] text-sm">
              unseen t=0 seed trajectories
              <span className="chart-subtitle">
                bold = best verified seed · dashed = median
              </span>
            </h3>
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="text-[#b8b5ad]">seeds:</span>
              {([8, 16, 32] as SeedCount[]).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSeedCount(n)}
                  className={`px-2.5 py-1 border cursor-pointer ${
                    seedCount === n
                      ? "bg-[#f0a93b] text-[#0e0f11] border-[#f0a93b] font-semibold"
                      : "bg-[#151619] text-[#d4d1c9] border-[#34353b]"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div className="bg-[#111215] border border-[#24252a] p-4">
            <MultiSeedSingleModelSVG run={run} count={seedCount} />
          </div>
        </div>
      </div>
    </div>
  )
}

function MetricTile({
  term,
  value,
  accent,
}: {
  term: React.ReactNode
  value: string
  accent?: boolean
}) {
  return (
    <div className="bg-[#131418] border border-[#2a2b30] px-3.5 py-3 flex flex-col gap-1.5">
      <div className="text-[11px]">{term}</div>
      <span
        className={`text-sm font-semibold tabular ${
          accent ? "text-[#f0a93b]" : "text-[#f5f3ee]"
        }`}
      >
        {value}
      </span>
    </div>
  )
}

function SurvivalCurveChart({
  runs,
  scale,
  hoveredModel,
  hoveredStage,
  onHoverModel,
  onHoverStage,
  onSelectModel,
}: {
  runs: ModelRun[]
  scale: ScaleMode
  hoveredModel: string | null
  hoveredStage: number | null
  onHoverModel: (id: string | null) => void
  onHoverStage: (st: number | null) => void
  onSelectModel: (id: string) => void
}) {
  const W = 1080
  const H = 355
  const padL = 56
  const padR = 28
  const padT = 18
  const padB = 14
  const plotW = W - padL - padR
  const plotH = H - padT - padB

  const xOf = (idx: number) => padL + (idx / (MILESTONES.length - 1)) * plotW

  const yOfPct = (pct: number) => {
    if (scale === "linear") {
      return padT + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH
    }
    if (pct <= 0) return padT + plotH
    const minLog = Math.log10(0.3)
    const maxLog = Math.log10(100)
    const norm = (Math.log10(Math.max(0.3, pct)) - minLog) / (maxLog - minLog)
    return padT + plotH - norm * plotH
  }

  const yTicks = scale === "linear" ? [0, 25, 50, 75, 100] : [0, 1, 5, 20, 100]

  return (
    <div className="flex flex-col">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Survival curve across 256 unseen Minecraft worlds"
      >
        {yTicks.map((pct) => {
          const y = yOfPct(pct)
          return (
            <g key={pct}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                stroke={pct === 0 ? "#32343a" : "#1d1e22"}
                strokeDasharray={pct === 0 ? undefined : "2 4"}
              />
              <text
                x={padL - 10}
                y={y + 4}
                textAnchor="end"
                fill="#b8b5ad"
                fontSize="11.5"
                fontFamily="var(--font-mono)"
              >
                {pct}%
              </text>
            </g>
          )
        })}

        {MILESTONES.map((m, idx) => {
          const x = xOf(idx)
          const isActiveCol = hoveredStage === m.stage
          return (
            <line
              key={m.id}
              x1={x}
              x2={x}
              y1={padT}
              y2={padT + plotH}
              stroke={isActiveCol ? "#3b2f1d" : "#18191d"}
              strokeWidth={isActiveCol ? 1.5 : 1}
            />
          )
        })}

        {runs.map((r, rIdx) => {
          const isFocus = hoveredModel ? hoveredModel === r.id : rIdx === 0
          if (!isFocus) return null
          const pts = r.reach256.map((cnt, idx) => {
            const pct = (cnt / 256) * 100
            return `${xOf(idx).toFixed(1)},${yOfPct(pct).toFixed(1)}`
          })
          const poly = [
            `${xOf(0).toFixed(1)},${(padT + plotH).toFixed(1)}`,
            ...pts,
            `${xOf(MILESTONES.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`,
          ].join(" ")
          return (
            <polygon
              key={`${r.id}-area`}
              points={poly}
              fill={r.color}
              fillOpacity={0.11}
            />
          )
        })}

        {runs.map((r) => {
          const dimmed = hoveredModel != null && hoveredModel !== r.id
          const d = r.reach256
            .map((cnt, idx) => {
              const pct = (cnt / 256) * 100
              return `${idx === 0 ? "M" : "L"} ${xOf(idx).toFixed(1)} ${yOfPct(pct).toFixed(1)}`
            })
            .join(" ")
          const peakIdx = r.peakStage - 1
          const peakCnt = peakIdx >= 0 ? r.reach256[peakIdx] : 0
          const peakPct = (peakCnt / 256) * 100

          const cx = xOf(peakIdx)
          const cy = yOfPct(peakPct)

          // Diagonal-then-horizontal dotted elbow leaders into clean open whitespace (zero curve overlap)
          const leader = (() => {
            if (r.id === "grok-4-5-ex") {
              // Branch diagonally down-left into clean space under Grok's curve, then horizontal left
              const ex = cx - 34
              const ey = Math.min(padT + plotH - 12, cy + 28)
              const hx = ex - 24
              return { ex, ey, hx, anchor: "end" as const, tx: hx - 6 }
            }
            if (r.id === "gemini-4-ex") {
              const ex = cx + 56
              const ey = Math.max(padT + 26, cy - 128)
              const hx = ex + 26
              return { ex, ey, hx, anchor: "start" as const, tx: hx + 6 }
            }
            if (r.id === "gpt-6-2-ex") {
              const ex = cx + 50
              const ey = Math.max(padT + 64, cy - 92)
              const hx = ex + 26
              return { ex, ey, hx, anchor: "start" as const, tx: hx + 6 }
            }
            // opus-5-5-ex
            const ex = cx + 44
            const ey = Math.max(padT + 104, cy - 52)
            const hx = ex + 26
            return { ex, ey, hx, anchor: "start" as const, tx: hx + 6 }
          })()

          return (
            <g
              key={r.id}
              opacity={dimmed ? 0.22 : 1}
              onMouseEnter={() => onHoverModel(r.id)}
              onMouseLeave={() => onHoverModel(null)}
              onClick={() => onSelectModel(r.id)}
              style={{ cursor: "pointer" }}
            >
              <path
                d={d}
                fill="none"
                stroke={r.color}
                strokeWidth={hoveredModel === r.id ? 3.2 : 2.5}
              />
              {r.reach256.map((cnt, idx) => {
                if (cnt === 0) return null
                const pct = (cnt / 256) * 100
                const isPeak = idx === peakIdx
                return (
                  <g key={MILESTONES[idx].id}>
                    <circle
                      cx={xOf(idx)}
                      cy={yOfPct(pct)}
                      r={isPeak ? 4.5 : hoveredStage === idx + 1 ? 4 : 2.6}
                      fill={r.color}
                      stroke="#0e0f11"
                      strokeWidth={1}
                    >
                      <title>
                        {`${r.model} · ${MILESTONES[idx].label}: ${cnt}/256 (${pct.toFixed(1)}%)`}
                      </title>
                    </circle>
                    {hoveredStage === idx + 1 && (
                      <text
                        x={xOf(idx)}
                        y={yOfPct(pct) - 9}
                        textAnchor="middle"
                        fill={r.color}
                        fontSize="10.5"
                        fontWeight={600}
                        fontFamily="var(--font-mono)"
                      >
                        {pct.toFixed(1)}%
                      </text>
                    )}
                  </g>
                )
              })}

              {peakIdx >= 0 && (
                <g>
                  <path
                    d={`M ${cx.toFixed(1)} ${cy.toFixed(1)} L ${leader.ex.toFixed(1)} ${leader.ey.toFixed(1)} L ${leader.hx.toFixed(1)} ${leader.ey.toFixed(1)}`}
                    fill="none"
                    stroke={r.color}
                    strokeWidth={1.35}
                    strokeOpacity={0.85}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={leader.tx}
                    y={leader.ey + 4}
                    textAnchor={leader.anchor}
                    fill={r.color}
                    fontSize="11.5"
                    fontWeight={600}
                    fontFamily="var(--font-mono)"
                  >
                    {r.shortModel} · {peakPct.toFixed(1)}%
                  </text>
                </g>
              )}
            </g>
          )
        })}
      </svg>

      {/* Large crisp HTML sprite X-axis (zero text labels; smooth animated portal.gif) */}
      <div
        className="relative h-12 mt-1"
        style={{
          marginLeft: `${(padL / W) * 100}%`,
          marginRight: `${(padR / W) * 100}%`,
        }}
      >
        {MILESTONES.map((m, idx) => {
          const leftPct = (idx / (MILESTONES.length - 1)) * 100
          const isActive = hoveredStage === m.stage
          return (
            <div
              key={m.id}
              onMouseEnter={() => onHoverStage(m.stage)}
              onMouseLeave={() => onHoverStage(null)}
              className="absolute top-0 -translate-x-1/2 flex items-center justify-center transition-transform cursor-default"
              style={{
                left: `${leftPct}%`,
                transform: `translateX(-50%) scale(${isActive ? 1.16 : 1})`,
              }}
              title={m.label}
            >
              <MilestoneIcon id={m.id} size={m.is3D ? 36 : 32} />
            </div>
          )
        })}
      </div>
    </div>
  )
}

function MultiSeedSingleModelSVG({
  run,
  count,
}: {
  run: ModelRun
  count: SeedCount
}) {
  const W = 1240
  const H = 410
  const padL = 44
  const padR = 160
  const padT = 16
  const padB = 34
  const plotW = W - padL - padR
  const plotH = H - padT - padB
  const maxStage = 15

  const xOf = (min: number) => padL + (min / 20) * plotW
  const yOf = (stage: number) => padT + plotH - (stage / maxStage) * plotH

  const shown = run.trajectories32.slice(0, count)
  const best = shown[0]
  const medianTraj: SeedTrajectory | undefined =
    shown[Math.floor(shown.length / 2)]

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto block select-none"
      role="img"
      aria-label={`${count} unseen seed trajectories for ${run.model}`}
    >
      {MILESTONES.map((m) => {
        const y = yOf(m.stage)
        const isMajor = [1, 4, 5, 8, 11, 15].includes(m.stage)
        return (
          <g key={m.id}>
            <line
              x1={padL}
              x2={W - padR}
              y1={y}
              y2={y}
              stroke={isMajor ? "#2a2b30" : "#1a1b1f"}
              strokeDasharray={isMajor ? undefined : "2 4"}
            />
            <SvgMilestoneIcon id={m.id} x={padL - 28} y={y - 10} size={20} />
          </g>
        )
      })}

      <line x1={padL} x2={W - padR} y1={yOf(0)} y2={yOf(0)} stroke="#2f3036" />

      {[0, 4, 8, 12, 16, 20].map((min) => (
        <g key={min}>
          <line x1={xOf(min)} x2={xOf(min)} y1={padT} y2={yOf(0)} stroke="#18191d" />
          <text
            x={xOf(min)}
            y={H - 10}
            textAnchor="middle"
            fill="#b8b5ad"
            fontSize="11.5"
            fontFamily="var(--font-mono)"
          >
            {min}m
          </text>
        </g>
      ))}

      {shown.slice(1).map((t) => {
        const pts = [
          { x: xOf(0), y: yOf(0) },
          ...t.splits.map((sp) => ({ x: xOf(sp.minute), y: yOf(sp.stage) })),
          { x: xOf(20), y: yOf(t.maxStage) },
        ]
        return (
          <path
            key={t.seed}
            d={buildStepPath(pts)}
            fill="none"
            stroke={run.color}
            strokeOpacity={count === 32 ? 0.18 : count === 16 ? 0.28 : 0.4}
            strokeWidth={1.3}
          />
        )
      })}

      {medianTraj && (
        <g>
          <path
            d={buildStepPath([
              { x: xOf(0), y: yOf(0) },
              ...medianTraj.splits.map((sp) => ({
                x: xOf(sp.minute),
                y: yOf(sp.stage),
              })),
              { x: xOf(20), y: yOf(medianTraj.maxStage) },
            ])}
            fill="none"
            stroke="#e8e6e1"
            strokeOpacity={0.75}
            strokeWidth={1.8}
            strokeDasharray="5 4"
          />
          <text
            x={W - padR + 10}
            y={yOf(medianTraj.maxStage) + 4}
            fill="#d4d1c9"
            fontSize="11.5"
            fontFamily="var(--font-mono)"
          >
            median (seed {medianTraj.seed})
          </text>
        </g>
      )}

      {best && (
        <g>
          <path
            d={buildStepPath([
              { x: xOf(0), y: yOf(0) },
              ...best.splits.map((sp) => ({ x: xOf(sp.minute), y: yOf(sp.stage) })),
              { x: xOf(20), y: yOf(best.maxStage) },
            ])}
            fill="none"
            stroke={run.color}
            strokeWidth={3}
          />
          {best.splits.map((sp) => {
            const meta = MILESTONES[sp.stage - 1]
            return (
              <g key={sp.stage}>
                <circle cx={xOf(sp.minute)} cy={yOf(sp.stage)} r={3.5} fill={run.color} />
                <SvgMilestoneIcon
                  id={meta.id}
                  x={xOf(sp.minute) - 10}
                  y={yOf(sp.stage) - 23}
                  size={20}
                />
              </g>
            )
          })}
          <text
            x={W - padR + 10}
            y={yOf(best.maxStage) + 4}
            fill={run.color}
            fontSize="12"
            fontWeight={700}
            fontFamily="var(--font-mono)"
          >
            best (seed {best.seed})
          </text>
        </g>
      )}
    </svg>
  )
}
