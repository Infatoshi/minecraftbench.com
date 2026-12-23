"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ASTRA_STORY,
  HF_DATASET_URL,
  NEON,
  NEON_STORY,
  OPUS,
  OPUS_STORY,
  RANKED,
  RUN,
  fmtHm,
  fmtTicks,
  type ModelEntry,
} from "../_lib/benchmark-data"
import {
  BookIcon,
  DiamondIcon,
  FlintSteelIcon,
  IronPickIcon,
  MapIcon,
  ObsidianIcon,
  WoodPickIcon,
} from "./PixelIcons"

type SlotId = 1 | 2 | 3

interface ClipOption {
  id: string
  label: string
  src: string
  poster: string
  alt: string
  proof: string
}

interface ModelPack {
  slug: string
  shortName: string
  entry: ModelEntry
  clips: ClipOption[]
  defaultClipIndex: number
  hwNote: string
  hdrTexture: string
}

function buildPacks(): ModelPack[] {
  const storyByHref: Record<string, typeof OPUS_STORY> = {
    [OPUS.href]: OPUS_STORY,
    [NEON.href]: NEON_STORY,
    [RUN.href]: ASTRA_STORY,
  }
  const shortByHref: Record<string, string> = {
    [OPUS.href]: "Opus 5.6",
    [NEON.href]: "Neon",
    [RUN.href]: "Astra",
  }
  const hwByHref: Record<string, string> = {
    [OPUS.href]: "11h 52m · H100 SXM5 · 1.3 MB LUTs (0 NN)",
    [NEON.href]: "11h 50m · H100 PCIe · 17.9 MB CNNs",
    [RUN.href]: "Stopped 4h 35m (Daybreak) · H100 PCIe · 0 B",
  }
  const hdrByHref: Record<string, string> = {
    [OPUS.href]: "/hdr/gold.png",
    [NEON.href]: "/hdr/blue.png",
    [RUN.href]: "/hdr/green.png",
  }

  return RANKED.map((entry) => {
    const slug = entry.href.replace(/^\/runs\//, "")
    const story = storyByHref[entry.href]
    const fullReplay = story?.replays.find((r) => r.id !== "reel")
    const clips: ClipOption[] = entry.checkpoints.map((cp) => ({
      id: cp.id,
      label: cp.short,
      src: cp.src,
      poster: cp.poster,
      alt: cp.alt,
      proof: `Unseen ${cp.world} · ${cp.label} at ${fmtTicks(cp.worldTick)} · Vanilla Java 1.7.10`,
    }))
    if (fullReplay) {
      clips.push({
        id: "full-20x",
        label: "20x Full",
        src: fullReplay.src,
        poster: fullReplay.poster,
        alt: `${entry.model} full Vanilla Java 1.7.10 replay at 20x speed`,
        proof: `${fullReplay.label} · ${fullReplay.proof}`,
      })
    }
    return {
      slug,
      shortName: shortByHref[entry.href] ?? entry.model,
      entry,
      clips,
      defaultClipIndex: Math.max(0, entry.checkpoints.length - 1),
      hwNote: hwByHref[entry.href] ?? `${fmtHm(entry.stop.wallSec)} · ${entry.weights}`,
      hdrTexture: hdrByHref[entry.href] ?? "/hdr/gold.png",
    }
  })
}

const PACKS = buildPacks()

const STAIRCASE_STAGES = [
  { key: "Wood Pick", label: "Wood", Icon: WoodPickIcon },
  { key: "Iron Pick", label: "Iron", Icon: IronPickIcon },
  { key: "Diamond", label: "Diamond", Icon: DiamondIcon },
  { key: "Obsidian", label: "Obsidian", Icon: ObsidianIcon },
] as const

const SOLO_STAGES = [
  { key: "Wood Pick", label: "Wood", Icon: WoodPickIcon },
  { key: "Iron Pick", label: "Iron", Icon: IronPickIcon },
  { key: "Flint & Steel", label: "Flint", Icon: FlintSteelIcon },
  { key: "Diamond", label: "Diamond", Icon: DiamondIcon },
  { key: "Obsidian", label: "Obsidian", Icon: ObsidianIcon },
] as const

function stageWorlds(entry: ModelEntry, stageName: string): number {
  return entry.stages.find((s) => s.name === stageName)?.worlds ?? 0
}

function stageTick(entry: ModelEntry, stageName: string): number | null {
  return entry.stages.find((s) => s.name === stageName)?.bestTick ?? null
}

function SlotOneItemIcon({ slug, className }: { slug: string; className?: string }) {
  if (slug === "claude-opus-5.6") return <DiamondIcon className={className} />
  if (slug === "gemini-4-neon") return <FlintSteelIcon className={className} />
  return <ObsidianIcon className={className} />
}

function HdrSwatch({
  hdrOn,
  hdrSrc,
  sdrColor,
  className = "",
}: {
  hdrOn: boolean
  hdrSrc: string
  sdrColor: string
  className?: string
}) {
  return (
    <span
      className={`relative block overflow-hidden ${className}`}
      style={{ backgroundColor: sdrColor }}
      aria-hidden="true"
    >
      {hdrOn && (
        <img
          src={hdrSrc}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-fill"
        />
      )}
    </span>
  )
}

export function NextSlotPlayer({
  initialSlug,
  initialSlot = 1,
}: {
  initialSlug?: string
  initialSlot?: SlotId
}) {
  const initialIndex = useMemo(() => {
    if (!initialSlug) return 0
    const idx = PACKS.findIndex((p) => p.slug === initialSlug)
    return idx >= 0 ? idx : 0
  }, [initialSlug])

  const [slot, setSlot] = useState<SlotId>(initialSlot)
  const [modelIdx, setModelIdx] = useState<number>(initialIndex)
  const [clipByModel, setClipByModel] = useState<number[]>(() =>
    PACKS.map((p) => p.defaultClipIndex),
  )
  const [resultsView, setResultsView] = useState<"all" | string>(initialSlug ?? "all")
  const [selectedStage, setSelectedStage] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hdrOn, setHdrOn] = useState(true)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  // Auto-detect HDR display headroom on mount; keep HDR enabled on XDR / OLED displays
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const mq = window.matchMedia("(dynamic-range: high)")
    setHdrOn(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setHdrOn(e.matches)
    mq.addEventListener?.("change", onChange)
    return () => mq.removeEventListener?.("change", onChange)
  }, [])

  const activePack = PACKS[modelIdx] ?? PACKS[0]
  const activeClipIdx = clipByModel[modelIdx] ?? activePack.defaultClipIndex
  const activeClip = activePack.clips[activeClipIdx] ?? activePack.clips[0]

  const selectModel = useCallback((idx: number) => {
    setModelIdx(idx)
    setProgress(0)
    setPaused(false)
  }, [])

  const selectClip = useCallback(
    (cIdx: number) => {
      setClipByModel((prev) => {
        const next = [...prev]
        next[modelIdx] = cIdx
        return next
      })
      setProgress(0)
      setPaused(false)
    },
    [modelIdx],
  )

  // Keyboard navigation: 1, 2, 3 or Left/Right switch hotbar slots; h toggles HDR
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === "1") setSlot(1)
      else if (e.key === "2") setSlot(2)
      else if (e.key === "3") setSlot(3)
      else if (e.key === "h" || e.key === "H") setHdrOn((v) => !v)
      else if (e.key === "ArrowRight") setSlot((s) => (s === 3 ? 1 : ((s + 1) as SlotId)))
      else if (e.key === "ArrowLeft") setSlot((s) => (s === 1 ? 3 : ((s - 1) as SlotId)))
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // Auto-play active video cleanly when switching clips, HDR mode, or returning to Slot 1
  useEffect(() => {
    if (slot !== 1) return
    const v = videoRef.current
    if (!v) return
    v.muted = true
    setProgress(0)
    const p = v.play()
    if (p) {
      p.then(() => setPaused(false)).catch(() => setPaused(true))
    }
  }, [slot, activeClip.src, hdrOn])

  function togglePlay() {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      v.play()
        .then(() => setPaused(false))
        .catch(() => {})
    } else {
      v.pause()
      setPaused(true)
    }
  }

  const soloPack =
    resultsView === "all" ? null : PACKS.find((p) => p.slug === resultsView) ?? activePack

  return (
    <div className="mc-dirt flex h-full w-full flex-col justify-between overflow-hidden select-none text-white">
      {/* TOP BAR */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-black/45 px-2 py-1.5 min-[420px]:px-2.5 min-[420px]:py-2">
        {slot === 1 && (
          <div className="flex w-full items-center justify-between gap-1.5" role="tablist" aria-label="Model clips">
            {PACKS.map((p, idx) => {
              const active = idx === modelIdx
              return (
                <button
                  key={p.slug}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectModel(idx)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-[3px] border px-1.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-white/55 bg-white/[0.13] text-white"
                      : "border-white/[0.08] bg-black/35 text-zinc-400 hover:border-white/25 hover:text-zinc-200"
                  }`}
                >
                  <HdrSwatch
                    hdrOn={hdrOn}
                    hdrSrc={p.hdrTexture}
                    sdrColor={p.entry.color}
                    className="h-2 w-2 shrink-0"
                  />
                  <span className="truncate font-pixel text-[10px] tracking-tight">{p.shortName}</span>
                  <span className="hidden font-mono text-[10px] text-zinc-300 min-[400px]:inline">
                    {p.entry.score0d?.toFixed(2)}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {slot === 2 && (
          <div className="flex w-full items-center justify-between gap-1.5">
            <span className="font-pixel text-[10px] uppercase tracking-wide text-zinc-300">
              256 Worlds
            </span>
            <div className="flex items-center gap-1" role="tablist" aria-label="Results filter">
              <button
                type="button"
                role="tab"
                aria-selected={resultsView === "all"}
                onClick={() => {
                  setResultsView("all")
                  setSelectedStage(null)
                }}
                className={`rounded-[3px] border px-2 py-0.5 font-pixel text-[10px] transition-colors ${
                  resultsView === "all"
                    ? "border-white/60 bg-white/15 text-white"
                    : "border-white/10 bg-black/40 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                All 3
              </button>
              {PACKS.map((p) => {
                const active = resultsView === p.slug
                return (
                  <button
                    key={p.slug}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setResultsView(p.slug)
                      setSelectedStage(null)
                    }}
                    className={`flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 font-pixel text-[10px] transition-colors ${
                      active
                        ? "border-white/60 bg-white/15 text-white"
                        : "border-white/10 bg-black/40 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <HdrSwatch
                      hdrOn={hdrOn}
                      hdrSrc={p.hdrTexture}
                      sdrColor={p.entry.color}
                      className="h-1.5 w-1.5 shrink-0"
                    />
                    <span>{p.shortName.split(" ")[0]}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {slot === 3 && (
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-pixel text-[11px] uppercase tracking-wide text-white">
              Receipts &amp; Traces
            </span>
            <span className="font-mono text-[10px] text-zinc-400">12h H100 · Vanilla 1.7.10</span>
          </div>
        )}
      </header>

      {/* MAIN STAGE */}
      <div className="flex min-h-0 flex-1 flex-col justify-center overflow-hidden px-2 py-1.5 min-[420px]:px-2.5 min-[420px]:py-2">
        {/* SLOT 1: VANILLA JAVA 1.7.10 CLIPS (10-BIT BT.2020 HLG HDR + SDR FALLBACK, ZERO OVERLAYS) */}
        {slot === 1 && (
          <div className="flex flex-col gap-1.5 min-[420px]:gap-2">
            <div className="relative w-full overflow-hidden border-2 border-[#3c342d] bg-black shadow-[0_4px_16px_rgb(0_0_0/0.65)]">
              <div className="relative aspect-video w-full bg-black">
                <video
                  key={`${activeClip.src}:${hdrOn ? "hdr" : "sdr"}`}
                  ref={videoRef}
                  poster={activeClip.poster}
                  muted
                  autoPlay
                  loop
                  playsInline
                  preload="auto"
                  aria-label={activeClip.alt}
                  onTimeUpdate={(e) => {
                    const v = e.currentTarget
                    if (v.duration && Number.isFinite(v.duration)) {
                      setProgress(Math.min(1, v.currentTime / v.duration))
                    }
                  }}
                  onPlay={() => setPaused(false)}
                  onPause={() => setPaused(true)}
                  className="h-full w-full object-cover"
                >
                  {hdrOn && (
                    <source
                      src={`${activeClip.src}?hdr=1`}
                      type='video/mp4; codecs="hvc1.2.4.L120.90"'
                    />
                  )}
                  <source src={activeClip.src} type="video/mp4" />
                </video>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={paused ? `Play ${activeClip.label}` : `Pause ${activeClip.label}`}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  {paused && (
                    <svg
                      viewBox="0 0 16 16"
                      fill="currentColor"
                      aria-hidden="true"
                      className="h-12 w-12 text-white drop-shadow-[0_2px_10px_rgb(0_0_0/0.9)]"
                    >
                      <path d="M5 3l8 5-8 5z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {/* Minecraft Experience Progress Bar directly below the video (cICP HLG HDR glow!) */}
            <div
              className="relative h-[6px] w-full overflow-hidden border border-black bg-[#1b2217] min-[420px]:h-[7px]"
              aria-hidden="true"
            >
              <div
                className="relative h-full overflow-hidden bg-[#78e835] shadow-[inset_0_-2px_0_#3e8e14] transition-[width] duration-100"
                style={{ width: `${Math.round(progress * 100)}%` }}
              >
                {hdrOn && (
                  <img
                    src="/hdr/xp.png"
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                  />
                )}
              </div>
              <div
                className="pointer-events-none absolute inset-0 opacity-45"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(90deg, transparent 0, transparent calc(100%/18 - 1px), #000 calc(100%/18 - 1px), #000 calc(100%/18))",
                }}
              />
            </div>

            {/* Stage clip switcher + clean caption */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex flex-nowrap items-center gap-1 overflow-x-auto">
                {activePack.clips.map((c, cIdx) => {
                  const isCurrent = cIdx === activeClipIdx
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => selectClip(cIdx)}
                      className={`shrink-0 rounded-[3px] border px-1.5 py-0.5 font-pixel text-[9px] transition-colors min-[420px]:px-2 min-[420px]:text-[10px] ${
                        isCurrent
                          ? "border-white/70 bg-white/15 text-white"
                          : "border-white/10 bg-black/45 text-zinc-400 hover:border-white/30 hover:text-zinc-200"
                      }`}
                    >
                      {c.label}
                    </button>
                  )
                })}
              </div>
              <span className="hidden shrink-0 font-mono text-[10px] text-zinc-400 min-[420px]:inline">
                {activePack.entry.model}{" "}
                <em className="italic text-zinc-300">{activePack.entry.effort}</em>
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] leading-tight text-zinc-300 min-[420px]:text-[11px]">
              <span className="truncate">{activeClip.proof}</span>
              {activePack.entry.stop.kind === "filter_blocked" && (
                <span className="shrink-0 font-pixel text-[9px] text-rose">
                  4h 35m Daybreak
                </span>
              )}
            </div>
          </div>
        )}

        {/* SLOT 2: NEXT SLOT STAIRCASE RESULTS (HDR GLOWING BARS!) */}
        {slot === 2 && resultsView === "all" && (
          <div className="flex h-full flex-col justify-between gap-1 py-0.5 min-[420px]:gap-1.5">
            {/* Scoreboard */}
            <div className="flex flex-col gap-0.5 min-[420px]:gap-1">
              {PACKS.map((p) => (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => {
                    setResultsView(p.slug)
                    setSelectedStage(null)
                  }}
                  className="group flex w-full items-baseline justify-between rounded-[3px] px-1 py-0.5 text-left transition-colors hover:bg-white/[0.07] min-[420px]:px-1.5"
                >
                  <span className="flex min-w-0 items-center gap-1.5 min-[420px]:gap-2">
                    <HdrSwatch
                      hdrOn={hdrOn}
                      hdrSrc={p.hdrTexture}
                      sdrColor={p.entry.color}
                      className="h-2.5 w-2.5 shrink-0 border border-black/50 min-[420px]:h-3 min-[420px]:w-3"
                    />
                    <span className="truncate font-pixel text-[11px] text-white group-hover:underline min-[420px]:text-[13px]">
                      {p.entry.model}
                    </span>
                    <em className="shrink-0 font-mono text-[10px] italic text-zinc-400 min-[420px]:text-[11px]">
                      {p.entry.effort}
                    </em>
                    {p.entry.mode && (
                      <span className="hidden shrink-0 font-mono text-[10px] text-zinc-500 min-[430px]:inline">
                        {p.entry.mode}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 font-pixel text-[14px] leading-none tracking-tight text-white min-[420px]:text-[17px]">
                    {p.entry.score0d?.toFixed(2)}
                  </span>
                </button>
              ))}
              <p className="px-1 font-pixel text-[9px] text-rose min-[420px]:px-1.5 min-[420px]:text-[10px]">
                Astra stopped at 4h 35m / 12h by Daybreak
              </p>
            </div>

            {/* Grouped 3-Model Staircase */}
            <div className="grid grid-cols-4 items-end gap-2 px-0.5 pt-0.5 min-[420px]:gap-2.5 min-[420px]:px-1 min-[420px]:pt-1">
              {STAIRCASE_STAGES.map(({ key, label, Icon }) => {
                const counts = PACKS.map((p) => stageWorlds(p.entry, key))
                const top = Math.max(...counts)
                const isSelected = selectedStage === key
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedStage(isSelected ? null : key)}
                    className={`flex flex-col items-center rounded-[3px] px-0.5 py-0.5 transition-colors min-[420px]:px-1 min-[420px]:py-1 ${
                      isSelected ? "bg-white/[0.09] ring-1 ring-white/30" : "hover:bg-white/[0.05]"
                    }`}
                  >
                    <span className="mb-0.5 font-pixel text-[10px] leading-none text-white min-[420px]:mb-1 min-[420px]:text-[12px]">
                      {top}
                    </span>
                    <div className="flex h-[68px] w-full items-end justify-center gap-[2px] border-b border-white/15 pb-[1px] min-[420px]:h-[108px] min-[420px]:gap-[3px]">
                      {PACKS.map((p, idx) => {
                        const c = counts[idx]
                        const pct = c === 0 ? 0 : Math.max(4, Math.round((c / 172) * 100))
                        return (
                          <div
                            key={p.slug}
                            title={`${p.shortName}: ${c}/256`}
                            className="relative w-1/3 overflow-hidden transition-all"
                            style={{
                              height: `${pct}%`,
                              backgroundColor: p.entry.color,
                              boxShadow: c > 0 ? "inset 0 2px 0 rgb(255 255 255 / 0.25)" : undefined,
                            }}
                          >
                            {hdrOn && c > 0 && (
                              <img
                                src={p.hdrTexture}
                                alt=""
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                              />
                            )}
                          </div>
                        )
                      })}
                    </div>
                    <Icon className="mt-1 h-4 w-4 min-[420px]:mt-1.5 min-[420px]:h-5 min-[420px]:w-5" />
                    <span className="mt-0.5 font-pixel text-[8px] text-zinc-200 min-[420px]:text-[10px]">{label}</span>
                  </button>
                )
              })}
            </div>

            {/* Sub-caption / interactive breakdown */}
            <p className="truncate text-center font-mono text-[9px] text-zinc-400 min-[420px]:text-[10px]">
              {selectedStage
                ? `${selectedStage}: ${PACKS.map((p) => `${p.shortName} ${stageWorlds(p.entry, selectedStage)}`).join(" · ")} / 256`
                : "Worlds out of 256, zero deaths · tap a bar or model"}
            </p>
          </div>
        )}

        {/* SLOT 2: SOLO MODEL STAIRCASE + 12H CLOCK */}
        {slot === 2 && soloPack && (
          <div className="flex h-full flex-col justify-between gap-1.5 py-0.5 min-[420px]:gap-2">
            <div className="flex items-baseline justify-between gap-2 px-1">
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span className="truncate font-pixel text-[12px] text-white min-[420px]:text-[14px]">
                    {soloPack.entry.model}
                  </span>
                  <em className="shrink-0 font-mono text-[10px] italic text-zinc-400 min-[420px]:text-[11px]">
                    {soloPack.entry.effort}
                  </em>
                  {soloPack.entry.mode && (
                    <span className="hidden font-mono text-[10px] text-zinc-500 min-[420px]:inline">
                      {soloPack.entry.mode}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[10px] text-zinc-300 min-[420px]:text-[11px]">
                  {soloPack.entry.hook}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span
                  className="font-pixel text-[20px] leading-none min-[420px]:text-[24px]"
                  style={{ color: soloPack.entry.color }}
                >
                  {soloPack.entry.score0d?.toFixed(2)}
                </span>
                <span className="font-pixel text-[10px] text-zinc-400 min-[420px]:text-[11px]">/100</span>
              </div>
            </div>

            {/* 5-Stage Solo Staircase */}
            <div className="grid grid-cols-5 items-end gap-1.5 px-1">
              {SOLO_STAGES.map(({ key, label, Icon }) => {
                const count = stageWorlds(soloPack.entry, key)
                const tick = stageTick(soloPack.entry, key)
                const pct = count === 0 ? 0 : Math.max(5, Math.round((count / 172) * 100))
                return (
                  <div
                    key={key}
                    title={tick ? `${count}/256 · fastest ${fmtTicks(tick)}` : `${count}/256`}
                    className="flex flex-col items-center"
                  >
                    <Icon className="mb-0.5 h-3.5 w-3.5 min-[420px]:h-4 min-[420px]:w-4" />
                    <span className="mb-0.5 font-pixel text-[10px] leading-none text-white min-[420px]:mb-1 min-[420px]:text-[11px]">
                      {count}
                    </span>
                    <div className="flex h-[58px] w-full items-end border-b border-white/15 pb-[1px] min-[420px]:h-[90px]">
                      <div
                        className="relative w-full overflow-hidden"
                        style={{
                          height: `${pct}%`,
                          backgroundColor: soloPack.entry.color,
                          boxShadow: count > 0 ? "inset 0 2px 0 rgb(255 255 255 / 0.28)" : undefined,
                        }}
                      >
                        {hdrOn && count > 0 && (
                          <img
                            src={soloPack.hdrTexture}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                          />
                        )}
                      </div>
                    </div>
                    <span className="mt-1 font-pixel text-[8px] text-zinc-300 min-[420px]:text-[9px]">{label}</span>
                  </div>
                )
              })}
            </div>

            {/* 12h Wall Clock + Survival */}
            <div className="space-y-1 rounded-[3px] border border-white/[0.08] bg-black/40 px-2 py-1 min-[420px]:px-2.5 min-[420px]:py-1.5">
              <div className="flex items-center justify-between gap-2 text-[9px] min-[420px]:text-[10px]">
                <span
                  className={
                    soloPack.entry.stop.kind === "filter_blocked"
                      ? "truncate font-pixel text-rose"
                      : "truncate font-pixel text-zinc-200"
                  }
                >
                  {soloPack.entry.stop.label}
                  {soloPack.entry.stop.kind === "filter_blocked" ? " · Daybreak" : ""}
                </span>
                <span className="shrink-0 font-mono text-zinc-400">
                  {soloPack.entry.zeroDeath}/256 alive · p50 {soloPack.entry.p50Ms.toFixed(1)} ms
                </span>
              </div>
              <div className="relative h-1.5 w-full overflow-hidden bg-zinc-900 min-[420px]:h-2">
                <div
                  className="relative h-full overflow-hidden"
                  style={{
                    width: `${Math.min(100, (soloPack.entry.stop.wallSec / soloPack.entry.stop.budgetSec) * 100)}%`,
                    backgroundColor:
                      soloPack.entry.stop.kind === "filter_blocked"
                        ? "#fb7185"
                        : soloPack.entry.color,
                  }}
                >
                  {hdrOn && (
                    <img
                      src={
                        soloPack.entry.stop.kind === "filter_blocked"
                          ? "/hdr/rose.png"
                          : soloPack.hdrTexture
                      }
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SLOT 3: TRACES & RECEIPTS */}
        {slot === 3 && (
          <div className="flex h-full flex-col justify-between gap-1.5 py-0.5 min-[420px]:gap-2">
            <div className="flex flex-col gap-1.5 min-[420px]:gap-2">
              {PACKS.map((p) => (
                <div
                  key={p.slug}
                  className="rounded-[3px] border border-white/[0.1] bg-black/50 px-2 py-1.5 min-[420px]:px-2.5 min-[420px]:py-2"
                >
                  <div className="flex items-center justify-between gap-1.5 min-[420px]:gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <HdrSwatch
                        hdrOn={hdrOn}
                        hdrSrc={p.hdrTexture}
                        sdrColor={p.entry.color}
                        className="h-2 w-2 shrink-0 min-[420px]:h-2.5 min-[420px]:w-2.5"
                      />
                      <span className="truncate font-pixel text-[10px] text-white min-[420px]:text-[11px]">
                        {p.entry.model}
                      </span>
                      <em className="hidden shrink-0 font-mono text-[10px] italic text-zinc-400 min-[390px]:inline">
                        {p.entry.effort}
                      </em>
                      <span className="shrink-0 font-pixel text-[10px] text-zinc-200 min-[420px]:text-[11px]">
                        {p.entry.score0d?.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 min-[420px]:gap-1.5">
                      <a
                        href={p.entry.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-[2px] border border-white/15 bg-white/[0.08] px-1.5 py-0.5 font-pixel text-[8px] text-white hover:bg-white/20 min-[420px]:text-[9px]"
                      >
                        Run ↗
                      </a>
                      <a
                        href={p.entry.traceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-[2px] border border-[#ffd21e]/35 bg-[#ffd21e]/10 px-1.5 py-0.5 font-pixel text-[8px] text-[#ffd21e] hover:bg-[#ffd21e]/20 min-[420px]:text-[9px]"
                      >
                        Trace ↗
                      </a>
                    </div>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-zinc-300 min-[420px]:mt-1 min-[420px]:text-[11px]">
                    {p.entry.hook}
                  </p>
                  <p
                    className={`mt-0.5 truncate font-mono text-[9px] min-[420px]:text-[10px] ${
                      p.entry.stop.kind === "filter_blocked" ? "text-rose" : "text-zinc-400"
                    }`}
                  >
                    {p.hwNote}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 px-0.5 text-[9px] text-zinc-400 min-[420px]:text-[10px]">
              <span className="truncate">Bit-exact Vanilla Java 1.7.10 reruns (0 mismatches).</span>
              <a
                href={HF_DATASET_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 font-mono text-[#ffd21e] hover:underline"
              >
                HF Dataset ↗
              </a>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM DOCK: 3-SLOT MINECRAFT HOTBAR + LIVE HDR/SDR TOGGLE */}
      <footer className="relative flex shrink-0 items-center justify-center border-t border-white/[0.08] bg-black/55 px-2 py-1.5 min-[420px]:px-2.5 min-[420px]:py-2">
        <button
          type="button"
          onClick={() => setHdrOn((v) => !v)}
          title="Toggle BT.2020 HLG HDR highlights (press H)"
          aria-pressed={hdrOn}
          className={`absolute left-2 bottom-2 flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 font-pixel text-[8px] transition-colors min-[420px]:left-2.5 min-[420px]:text-[9px] ${
            hdrOn
              ? "border-[#38f3ff]/60 bg-[#38f3ff]/10 text-white"
              : "border-white/15 bg-black/50 text-zinc-500 hover:text-zinc-300"
          }`}
        >
          <HdrSwatch
            hdrOn={hdrOn}
            hdrSrc="/hdr/cyan.png"
            sdrColor={hdrOn ? "#38f3ff" : "#52525b"}
            className="h-1.5 w-1.5 shrink-0"
          />
          <span>{hdrOn ? "HDR" : "SDR"}</span>
        </button>

        <div className="flex items-center gap-1" role="tablist" aria-label="Next Slot navigation">
          {(
            [
              { id: 1 as const, label: "Clips" },
              { id: 2 as const, label: "Results" },
              { id: 3 as const, label: "Traces" },
            ] as const
          ).map(({ id, label }) => {
            const active = slot === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Slot ${id}: ${label}`}
                onClick={() => setSlot(id)}
                className="group flex flex-col items-center gap-0.5 focus-visible:outline-none"
              >
                <span
                  className={`relative flex h-9 w-9 items-center justify-center transition-transform min-[420px]:h-11 min-[420px]:w-11 ${
                    active
                      ? hdrOn
                        ? "z-10 scale-[1.06] bg-[#2a2623] p-[3px] shadow-[0_0_0_1px_#000]"
                        : "z-10 scale-[1.06] border-[3px] border-[#f4f4f5] bg-[#2a2623] shadow-[inset_0_0_0_2px_#141210,0_0_0_1px_#000]"
                      : "border-2 border-[#59534d] bg-[#1b1816] shadow-[inset_2px_2px_0_#0f0d0c,inset_-2px_-2px_0_#38332e] hover:border-[#878078]"
                  }`}
                >
                  {active && hdrOn && (
                    <img
                      src="/hdr/white.png"
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                    />
                  )}
                  <span
                    className={`relative flex h-full w-full items-center justify-center ${
                      active && hdrOn
                        ? "bg-[#2a2623] shadow-[inset_0_0_0_2px_#141210]"
                        : ""
                    }`}
                  >
                    {id === 1 && <SlotOneItemIcon slug={activePack.slug} className="h-6 w-6 min-[420px]:h-7 min-[420px]:w-7" />}
                    {id === 2 && <MapIcon className="h-6 w-6 min-[420px]:h-7 min-[420px]:w-7" />}
                    {id === 3 && <BookIcon className="h-6 w-6 min-[420px]:h-7 min-[420px]:w-7" />}
                    <span className="pointer-events-none absolute right-0.5 bottom-0 font-pixel text-[9px] leading-none text-white drop-shadow-[1px_1px_0_#000] min-[420px]:text-[10px]">
                      {id}
                    </span>
                  </span>
                </span>
                <span
                  className={`font-pixel text-[8px] leading-none min-[420px]:text-[9px] ${
                    active ? "text-white" : "text-zinc-400 group-hover:text-zinc-200"
                  }`}
                >
                  {label}
                </span>
              </button>
            )
          })}
        </div>

        <a
          href="https://minecraftbench.com"
          target="_blank"
          rel="noopener noreferrer"
          className="absolute right-2.5 bottom-2 hidden font-mono text-[10px] text-zinc-400 hover:text-white min-[420px]:inline"
        >
          minecraftbench.com ↗
        </a>
      </footer>
    </div>
  )
}
