"use client"

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import {
  NEON,
  OPUS,
  RANKED,
  RUN,
  fmtHm,
  type Checkpoint,
  type ModelEntry,
} from "../_lib/benchmark-data"
import { prefersReducedMotion } from "../_lib/use-in-view"
import {
  BookIcon,
  DiamondIcon,
  FlagIcon,
  FlintSteelIcon,
  IronPickIcon,
  MapIcon,
  ObsidianIcon,
  TickIcon,
  WoodPickIcon,
} from "./PixelIcons"

/**
 * The benchmark as one square card. Three views, one question each, and the
 * header always names the denominator: score out of 100, worlds out of 256,
 * run time out of 12 hours. Sizes follow the card itself (container queries),
 * so it reads the same in a 360 px X post and on /card.
 */
type View = "score" | "worlds" | "runs"

const VIEWS: View[] = ["score", "worlds", "runs"]
const WORLDS = RANKED[0].episodes

const VIEW_META: Record<View, { label: string; measure: string }> = {
  score: { label: "Score", measure: "Score out of 100" },
  worlds: { label: "Worlds", measure: `Worlds out of ${WORLDS}, zero deaths` },
  runs: { label: "Runs", measure: `Run time out of ${fmtHm(RANKED[0].stop.budgetSec)}` },
}

const HDR_TEXTURE: Record<string, string> = {
  [OPUS.href]: "/hdr/gold.png",
  [NEON.href]: "/hdr/blue.png",
  [RUN.href]: "/hdr/green.png",
}

/** From hardware_sku in each run's sweep JSON. Opus did not run on the official PCIe card. */
const HARDWARE: Record<string, string> = {
  [OPUS.href]: "H100 SXM5",
  [NEON.href]: "H100 PCIe",
  [RUN.href]: "H100 PCIe",
}

type Icon = typeof WoodPickIcon

/** Stage names as they appear in ModelEntry.stages. Every clip's milestone is one of these. */
const MILESTONES: { stage: string; Icon: Icon }[] = [
  { stage: "Wood Pick", Icon: WoodPickIcon },
  { stage: "Iron Pick", Icon: IronPickIcon },
  { stage: "Flint & Steel", Icon: FlintSteelIcon },
  { stage: "Diamond", Icon: DiamondIcon },
  { stage: "Obsidian", Icon: ObsidianIcon },
]

const CLIP_ICON: Record<string, Icon> = {
  trees: WoodPickIcon,
  iron: IronPickIcon,
  flint: FlintSteelIcon,
  diamonds: DiamondIcon,
  obsidian: ObsidianIcon,
}

const wasStopped = (e: ModelEntry) => e.stop.kind !== "completed"
const lastClip = (e: ModelEntry) => e.checkpoints.length - 1
const worldsAt = (e: ModelEntry, stage: string) => e.stages.find((s) => s.name === stage)?.worlds ?? 0

/** A flat color that turns into its BT.2020 HLG twin on screens with the headroom for it. */
function Fill({
  color,
  hdr,
  className = "",
  style,
}: {
  color: string
  hdr?: string
  className?: string
  style?: CSSProperties
}) {
  return (
    <span
      aria-hidden="true"
      className={`relative block overflow-hidden ${className}`}
      style={{ backgroundColor: color, ...style }}
    >
      {hdr && <img src={hdr} alt="" className="hdr-only absolute inset-0 h-full w-full object-fill" />}
    </span>
  )
}

function Swatch({ entry }: { entry: ModelEntry }) {
  return (
    <Fill
      color={entry.color}
      hdr={HDR_TEXTURE[entry.href]}
      className="h-2.5 w-2.5 shrink-0 @min-[440px]:h-3 @min-[440px]:w-3"
    />
  )
}

function Name({ entry }: { entry: ModelEntry }) {
  return (
    <span className="whitespace-nowrap font-medium text-white">
      {entry.model} <em className="font-normal text-zinc-300">{entry.effort}</em>
      {entry.mode && <span className="ml-1.5 text-[0.82em] font-normal text-zinc-400">{entry.mode}</span>}
    </span>
  )
}

/** Only runs that were cut short carry one, so it reads as the exception it is. */
function StopNote({ entry, children }: { entry: ModelEntry; children: ReactNode }) {
  if (!wasStopped(entry)) return null
  return (
    <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[10px] text-rose @min-[440px]:text-xs">
      <FlagIcon className="h-2 w-2 @min-[440px]:h-2.5 @min-[440px]:w-2.5" />
      <span>{children}</span>
    </span>
  )
}

function ScoreView({ model, onModel }: { model: number; onModel: (i: number) => void }) {
  const entry = RANKED[model]
  const [clipIdx, setClipIdx] = useState(lastClip(entry))
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(false)
  const video = useRef<HTMLVideoElement | null>(null)
  /** Until the visitor picks something, reduced motion keeps the poster up. */
  const asked = useRef(false)
  const clip: Checkpoint = entry.checkpoints[clipIdx] ?? entry.checkpoints[0]

  useEffect(() => {
    const v = video.current
    if (!v || (!asked.current && prefersReducedMotion())) return
    v.muted = true
    v.play().catch(() => {})
  }, [clip.src])

  function restart() {
    const v = video.current
    if (!v) return
    v.currentTime = 0
    v.play().catch(() => {})
  }

  function show(m: number, c: number) {
    setProgress(0)
    if (m === model && c === clipIdx) return restart()
    setClipIdx(c)
    if (m !== model) onModel(m)
  }

  function pick(m: number, c: number) {
    asked.current = true
    show(m, c)
  }

  function toggle() {
    const v = video.current
    if (!v) return
    asked.current = true
    if (v.paused) v.play().catch(() => {})
    else v.pause()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Nothing sits on the footage. The labelled play control is in the bar under it. */}
      <video
        key={clip.src}
        ref={video}
        poster={clip.poster}
        muted
        playsInline
        preload="auto"
        aria-label={clip.alt}
        onClick={toggle}
        onTimeUpdate={(e) => {
          const v = e.currentTarget
          if (v.duration) setProgress(v.currentTime / v.duration)
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => show(model, (clipIdx + 1) % entry.checkpoints.length)}
        className="block aspect-video w-full shrink-0 cursor-pointer bg-black object-cover"
      >
        <source
          src={`${clip.src}?hdr=1`}
          type='video/mp4; codecs="hvc1.2.4.L120.90"'
          media="(dynamic-range: high)"
        />
        <source src={clip.src} type="video/mp4" />
      </video>

      {/* The clip timeline is the experience bar: one length per milestone. */}
      <div className="flex shrink-0 items-stretch bg-black/50 pr-3 @min-[440px]:pr-4">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause clip" : "Play clip"}
          className="flex w-9 shrink-0 items-center justify-center text-zinc-300 hover:text-white @min-[440px]:w-11"
        >
          <svg
            viewBox="0 0 12 12"
            fill="currentColor"
            aria-hidden="true"
            className="h-3 w-3 @min-[440px]:h-3.5 @min-[440px]:w-3.5"
          >
            <path d={playing ? "M2 1h3v10H2zM7 1h3v10H7z" : "M2.5 .8 11 6l-8.5 5.2z"} />
          </svg>
        </button>
        <div className="grid flex-1 grid-cols-3 gap-1">
          {entry.checkpoints.map((c, i) => {
            const ClipIcon = CLIP_ICON[c.id] ?? DiamondIcon
            const on = i === clipIdx
            const share = on ? progress : i < clipIdx ? 1 : 0
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                aria-label={`Play clip: ${c.label}`}
                onClick={() => pick(model, i)}
                className={`flex min-w-0 flex-col gap-1 pb-1 pt-1.5 text-left transition-colors @min-[440px]:gap-1.5 @min-[440px]:pb-1.5 @min-[440px]:pt-2 ${
                  on ? "text-white" : "text-zinc-400 hover:text-white"
                }`}
              >
                <span className="xp-track relative block h-[5px] w-full overflow-hidden">
                  <Fill
                    key={clip.src}
                    color="#7fd630"
                    hdr="/hdr/xp.png"
                    className="h-full transition-[width] duration-300 ease-linear"
                    style={{ width: `${share * 100}%` }}
                  />
                </span>
                <span className="flex items-center gap-1.5 text-[11px] font-medium leading-4 @min-[440px]:text-xs">
                  <ClipIcon className={`h-4 w-4 shrink-0 ${on ? "" : "opacity-60"}`} />
                  <span className="truncate">{c.short}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* The ranking picks the player. Every bar runs on the full 0 to 100 scale. */}
      <ol className="flex min-h-0 flex-1 flex-col">
        {RANKED.map((e, i) => {
          const on = i === model
          return (
            <li key={e.href} className="min-h-0 flex-1">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => pick(i, lastClip(e))}
                className={`relative flex h-full w-full items-center gap-2 px-3 pb-[3px] text-left text-xs transition-colors @min-[440px]:gap-2.5 @min-[440px]:px-4 @min-[440px]:text-sm ${
                  on ? "bg-white/[0.13]" : "bg-black/20 hover:bg-white/[0.07]"
                }`}
              >
                <Swatch entry={e} />
                <Name entry={e} />
                <StopNote entry={e}>
                  <span className="hidden @min-[440px]:inline">Stopped at </span>
                  {fmtHm(e.stop.wallSec)}
                </StopNote>
                <span className="ml-auto text-sm font-semibold tabular-nums tracking-tight text-white @min-[440px]:text-[17px]">
                  {e.score0d?.toFixed(2) ?? "Pending"}
                </span>
                <span className="absolute inset-x-0 bottom-0 h-[3px] bg-white/[0.09]">
                  <Fill
                    color={e.color}
                    hdr={HDR_TEXTURE[e.href]}
                    className="h-full"
                    style={{ width: `${e.score0d ?? 0}%` }}
                  />
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Bars stand on the full 256-world scale, which leaves room for the key over the falling side. */
function WorldsView({ focus, onFocus }: { focus: string | null; onFocus: (href: string | null) => void }) {
  const faded = (e: ModelEntry) => focus !== null && focus !== e.href
  return (
    <div className="relative flex min-h-0 flex-1 flex-col px-3 pb-3 @min-[440px]:px-4 @min-[440px]:pb-4">
      <ul className="absolute right-3 top-3 z-10 flex flex-col @min-[440px]:right-4 @min-[440px]:top-4">
        {RANKED.map((e) => (
          <li key={e.href}>
            <button
              type="button"
              aria-pressed={focus === e.href}
              onClick={() => onFocus(focus === e.href ? null : e.href)}
              className={`flex items-center gap-2 py-1 text-xs transition-opacity @min-[440px]:text-sm ${
                faded(e) ? "opacity-50 hover:opacity-100" : ""
              }`}
            >
              <Swatch entry={e} />
              <Name entry={e} />
              <StopNote entry={e}>{fmtHm(e.stop.wallSec)}</StopNote>
            </button>
          </li>
        ))}
      </ul>

      <div className="grid min-h-0 flex-1 grid-cols-5 gap-2.5 border-b border-white/25 @min-[440px]:gap-4">
        {MILESTONES.map(({ stage }) => (
          <div key={stage} className="flex min-h-0 items-end gap-0.5 @min-[440px]:gap-[3px]">
            {RANKED.map((e) => {
              const n = worldsAt(e, stage)
              return (
                <div
                  key={e.href}
                  className={`relative h-full min-w-0 flex-1 transition-opacity ${faded(e) ? "opacity-25" : ""}`}
                >
                  <Fill
                    color={e.color}
                    hdr={HDR_TEXTURE[e.href]}
                    className="!absolute inset-x-0 bottom-0"
                    style={{ height: `${(n / WORLDS) * 100}%` }}
                  />
                  <span
                    className={`absolute inset-x-0 mb-1 text-center text-[10px] font-semibold leading-none tabular-nums tracking-tight @min-[440px]:mb-1.5 @min-[440px]:text-xs ${
                      n ? "text-white" : "text-zinc-400"
                    }`}
                    style={{ bottom: `${(n / WORLDS) * 100}%` }}
                  >
                    <span className="sr-only">{`${e.model}, ${stage}: `}</span>
                    {n}
                  </span>
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <div className="mt-2 grid shrink-0 grid-cols-5 gap-2.5 @min-[440px]:mt-2.5 @min-[440px]:gap-4">
        {MILESTONES.map(({ stage, Icon: StageIcon }) => (
          <div key={stage} className="flex flex-col items-center gap-1">
            <StageIcon className="h-6 w-6 @min-[440px]:h-8 @min-[440px]:w-8" />
            <span className="whitespace-nowrap text-[10px] text-zinc-200 @min-[440px]:text-xs">{stage}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

const LINK =
  "text-zinc-200 underline decoration-white/30 underline-offset-[3px] transition-colors hover:text-white hover:decoration-white"

function RunsView() {
  return (
    <ul className="flex min-h-0 flex-1 flex-col divide-y divide-white/10">
      {RANKED.map((e) => {
        const stopped = wasStopped(e)
        const share = Math.min(1, e.stop.wallSec / e.stop.budgetSec) * 100
        return (
          <li
            key={e.href}
            className="flex min-h-0 flex-1 flex-col justify-center gap-1.5 px-3 @min-[440px]:gap-2.5 @min-[440px]:px-4"
          >
            <div className="flex items-center justify-between gap-3 text-xs @min-[440px]:text-sm">
              <Name entry={e} />
              <span className="ml-auto whitespace-nowrap text-[0.82em] text-zinc-400">{HARDWARE[e.href]}</span>
              <span
                className={`flex items-center gap-1.5 whitespace-nowrap font-semibold tabular-nums ${stopped ? "text-rose" : "text-white"}`}
              >
                {stopped ? (
                  <FlagIcon className="h-2.5 w-2.5" />
                ) : (
                  <TickIcon className="h-2.5 w-2.5 text-[#34c77b]" />
                )}
                {fmtHm(e.stop.wallSec)}
              </span>
            </div>

            <div className="relative h-4 bg-white/[0.09] @min-[440px]:h-5">
              <Fill
                color={e.color}
                hdr={HDR_TEXTURE[e.href]}
                className="h-full"
                style={{ width: `${share}%` }}
              />
              {stopped && (
                <span
                  className="absolute inset-y-0 flex items-center whitespace-nowrap border-l-2 border-rose pl-1.5 text-[10px] text-rose @min-[440px]:pl-2 @min-[440px]:text-xs"
                  style={{ left: `${share}%` }}
                >
                  Stopped by {e.stop.reason}
                </span>
              )}
            </div>

            <div className="flex items-start gap-4 whitespace-nowrap text-[11px] leading-[1.4] @min-[440px]:text-xs">
              <p className="min-w-0 flex-1 whitespace-normal text-balance pr-1 text-zinc-300">{e.hook}</p>
              <a href={e.href} target="_blank" rel="noopener noreferrer" className={LINK}>
                Full run<span className="sr-only">: {e.model}</span>
              </a>
              <a href={e.traceUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
                Trace<span className="sr-only"> on Hugging Face: {e.model}</span>
              </a>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function NextSlotPlayer({ initialSlug }: { initialSlug?: string }) {
  const initial = RANKED.findIndex((e) => e.href === `/runs/${initialSlug}`)
  const [view, setView] = useState<View>("score")
  const [model, setModel] = useState(Math.max(0, initial))
  const [focus, setFocus] = useState<string | null>(RANKED[initial]?.href ?? null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const picked = VIEWS[Number(e.key) - 1]
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? VIEWS.length - 1 : 0
      if (picked) setView(picked)
      else if (step) setView((v) => VIEWS[(VIEWS.indexOf(v) + step) % VIEWS.length])
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const best = RANKED[model].checkpoints[lastClip(RANKED[model])]
  const icons: Record<View, Icon> = {
    score: CLIP_ICON[best.id] ?? DiamondIcon,
    worlds: MapIcon,
    runs: BookIcon,
  }

  return (
    <div className="mc-dirt @container h-full w-full select-none overflow-hidden text-white">
      <div className="flex h-full flex-col">
        <header className="flex h-7 shrink-0 items-center justify-between gap-3 bg-black/50 px-3 @min-[440px]:h-9 @min-[440px]:px-4">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-pixel text-[11px] leading-none tracking-tight text-white @min-[440px]:text-sm"
          >
            MinecraftBench
          </a>
          <span className="text-[11px] text-zinc-300 @min-[440px]:text-xs">{VIEW_META[view].measure}</span>
        </header>

        <div
          role="tabpanel"
          id="card-panel"
          aria-label={VIEW_META[view].measure}
          className="flex min-h-0 flex-1 flex-col"
        >
          {view === "score" && <ScoreView model={model} onModel={setModel} />}
          {view === "worlds" && <WorldsView focus={focus} onFocus={setFocus} />}
          {view === "runs" && <RunsView />}
        </div>

        <nav className="shrink-0 bg-black p-0.5">
          <div role="tablist" aria-label="Views" className="flex h-9 @min-[440px]:h-11">
            {VIEWS.map((v) => {
              const on = v === view
              const SlotIcon = icons[v]
              return (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-controls="card-panel"
                  onClick={() => setView(v)}
                  className={`relative flex-1 p-[3px] focus-visible:z-10 ${on ? "bg-[#f4f4f5]" : "slot"}`}
                >
                  {on && (
                    <img src="/hdr/white.png" alt="" className="hdr-only absolute inset-0 h-full w-full object-fill" />
                  )}
                  <span
                    className={`relative flex h-full items-center justify-center gap-2 font-pixel text-[11px] leading-none @min-[440px]:gap-2.5 @min-[440px]:text-sm ${
                      on ? "bg-[#2b2622] text-white" : "text-zinc-300 hover:text-white"
                    }`}
                  >
                    <SlotIcon className="h-6 w-6 @min-[440px]:h-8 @min-[440px]:w-8" />
                    {VIEW_META[v].label}
                  </span>
                </button>
              )
            })}
          </div>
        </nav>
      </div>
    </div>
  )
}
