"use client"

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { NEON, OPUS, RANKED, RUN, type ModelEntry } from "../../_lib/benchmark-data"
import { FEATURED, bySlug, nick, scoreLine, stopLine, storyOf, wasStopped } from "../../_lib/story-data"
import { prefersReducedMotion } from "../../_lib/use-in-view"
import { ModelName } from "../ModelName"
import { ApproachVisual } from "./ApproachVisual"
import { drawGround } from "./pixels"
import { ModelKey, TaskBoard } from "./TaskBoard"
import { WorldWall, type Subscribe } from "./WorldWall"

/**
 * One model's result as a trip down a mineshaft. The run page and the X card
 * render this same component: everything is sized in --u, one percent of the
 * short side of the stage, so a 480 px card and a full window show the same
 * picture. `len` is how many stage heights of scrolling a scene gets.
 */
const SCENES = [
  { id: "find", label: "The breakthrough", len: 0.8 },
  { id: "score", label: "How much better", len: 1 },
  { id: "approach", label: "How it plays", len: 2.3 },
  { id: "others", label: "The other ways", len: 1 },
  { id: "worlds", label: "256 worlds", len: 2.8 },
  { id: "tasks", label: "Who is good at what", len: 1.1 },
  { id: "next", label: "Dig deeper", len: 0.6 },
] as const
type SceneId = (typeof SCENES)[number]["id"]

/** Stage heights of scrolling it takes the camera to move down one scene. */
const MOVE = 0.5
const STARTS = SCENES.map((_, i) => SCENES.slice(0, i).reduce((s, c) => s + c.len, 0))
const LAST = SCENES.length - 1
const LENGTH = STARTS[LAST] + SCENES[LAST].len

const clamp = (n: number) => Math.max(0, Math.min(1, n))
const ease = (n: number) => n * n * (3 - 2 * n)
/** Where in the scroll a scene has settled. */
const settled = (i: number) => (i ? STARTS[i] + MOVE / 2 : 0)

function camera(s: number) {
  let y = 0
  for (let i = 1; i <= LAST; i++) y += ease(clamp((s - STARTS[i] + MOVE / 2) / MOVE))
  return y
}

function progress(i: number, s: number) {
  const end = i === LAST ? LENGTH : STARTS[i + 1] - MOVE / 2
  return clamp((s - settled(i)) / (end - settled(i)))
}

const HDR: Record<string, string> = {
  [OPUS.href]: "/hdr/gold.png",
  [NEON.href]: "/hdr/blue.png",
  [RUN.href]: "/hdr/green.png",
}

/** Words inked in from left to right each time their scene arrives. */
function Ink({ children }: { children: string }) {
  let at = 0
  return children.split(" ").map((w, i) => {
    const ms = 70 + w.length * 20
    const start = at
    at += ms * 0.8
    return (
      <span key={i}>
        {i > 0 && " "}
        <span className="ink-word" style={{ "--d": `${Math.round(start)}ms`, "--t": `${ms}ms` } as CSSProperties}>
          {w}
        </span>
      </span>
    )
  })
}

function Clip({ entry }: { entry: ModelEntry }) {
  const clip = entry.checkpoints[entry.checkpoints.length - 1]
  const ref = useRef<HTMLVideoElement | null>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.muted = true
    if (prefersReducedMotion()) return
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.2 })
    io.observe(v)
    return () => io.disconnect()
  }, [])
  return (
    <video
      ref={ref}
      poster={clip.poster}
      muted
      loop
      playsInline
      preload="auto"
      aria-label={clip.alt}
      onClick={(e) => (e.currentTarget.paused ? e.currentTarget.play().catch(() => {}) : e.currentTarget.pause())}
      className="block aspect-video w-full bg-black object-cover"
    >
      <source src={`${clip.src}?hdr=1`} type='video/mp4; codecs="hvc1.2.4.L120.90"' media="(dynamic-range: high)" />
      <source src={clip.src} type="video/mp4" />
    </video>
  )
}

function ScoreScene({ entry }: { entry: ModelEntry }) {
  const top = RANKED[0].score0d ?? 1
  const mixed = new Set(RANKED.map((m) => storyOf(m).hardware)).size > 1
  return (
    <>
      <h2 className="st-title">
        <Ink>{scoreLine(entry)}</Ink>
      </h2>
      <ol className="mt-[calc(var(--u)*6)] flex flex-col gap-[calc(var(--u)*4)]">
        {RANKED.map((m, i) => (
          <li key={m.href}>
            <p className="st-body flex items-baseline justify-between gap-[1em]">
              <span className={m === entry ? "font-semibold text-white" : "text-zinc-300"}>
                <ModelName entry={m} />
              </span>
              <span className="text-[1.5em] font-semibold leading-none tabular-nums text-white">
                {m.score0d?.toFixed(2) ?? "Pending"}
              </span>
            </p>
            <div className="mt-[calc(var(--u)*1.2)] h-[calc(var(--u)*5)] bg-white/[0.06]">
              <div
                className="st-grow relative h-full overflow-hidden"
                style={{ width: `${((m.score0d ?? 0) / top) * 100}%`, backgroundColor: m.color, "--d": `${i * 140}ms` } as CSSProperties}
              >
                {HDR[m.href] && <img src={HDR[m.href]} alt="" className="hdr-only absolute inset-0 h-full w-full object-fill" />}
              </div>
            </div>
            {wasStopped(m) && <p className="st-small mt-[0.4em] text-[#ff7a5c]">{stopLine(m)}</p>}
          </li>
        ))}
      </ol>
      <p className="st-small mt-[calc(var(--u)*5)] text-zinc-400">
        Out of 100: how far it got and how soon, over 256 worlds. A death scores that world 0.
        {mixed && ` Hardware: ${RANKED.map((m) => `${nick(m)} on ${storyOf(m).hardware}`).join(", ")}.`}
      </p>
    </>
  )
}

function ApproachScene({ entry }: { entry: ModelEntry }) {
  const copy = storyOf(entry)
  return (
    <>
      <h2 className="st-title">
        <Ink>{copy.approach}</Ink>
      </h2>
      <div className="mt-[calc(var(--u)*2)]">
        <ApproachVisual visual={copy.visual} />
      </div>
      <ol className="st-body mt-[calc(var(--u)*2)] flex flex-col gap-[0.45em]">
        {copy.steps.map((s, i) => (
          <li
            key={s}
            className="flex gap-[0.7em]"
            style={{ opacity: `calc(0.3 + 0.7 * clamp(0, calc((var(--t) - ${(i / 3 - 0.01).toFixed(3)}) / 0.03), 1))` }}
          >
            <span className="tabular-nums text-[#f5b84c]">{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
    </>
  )
}

function OthersScene({ entry }: { entry: ModelEntry }) {
  return (
    <>
      <h2 className="st-title">
        <Ink>{`${["No", "One", "Two", "Three", "Four", "Five", "Six"][RANKED.length] ?? RANKED.length} ways to play.`}</Ink>
      </h2>
      <ul className="mt-[calc(var(--u)*4)] flex flex-col gap-[calc(var(--u)*4)]">
        {[entry, ...RANKED.filter((m) => m !== entry)].map((m) => (
          <li key={m.href} className={m === entry ? "" : "opacity-80"}>
            <p className="st-small flex justify-between gap-[1em]">
              <span className="font-semibold" style={{ color: m.color }}>
                <ModelName entry={m} />
              </span>
              <span className="whitespace-nowrap text-zinc-400">{storyOf(m).carries}</span>
            </p>
            <p className="mt-[0.2em] text-[calc(var(--u)*4.6)] font-medium leading-[1.22] text-white">{storyOf(m).oneLine}</p>
          </li>
        ))}
      </ul>
      <p className="st-small mt-[calc(var(--u)*5)] text-zinc-400">None of them learned to play end to end, from pixels to actions.</p>
    </>
  )
}

function TasksScene({ entry }: { entry: ModelEntry }) {
  return (
    <>
      <h2 className="st-title">
        <Ink>{storyOf(entry).verdict}</Ink>
      </h2>
      <div className="st-small mt-[calc(var(--u)*2)] flex items-baseline justify-between gap-[1em]">
        <ModelKey short />
        <span className="whitespace-nowrap text-zinc-300">Faded: clearly behind</span>
      </div>
      <div className="mt-[calc(var(--u)*2)] text-[calc(var(--u)*3)]">
        <TaskBoard focus={entry} />
      </div>
    </>
  )
}

function NextScene({ entry, card }: { entry: ModelEntry; card: boolean }) {
  // The card lives in someone else's page, so its links open the site in a new tab.
  const out = card ? { target: "_blank", rel: "noopener noreferrer" } : {}
  return (
    <>
      <h2 className="st-title">
        <Ink>Next stop: the Nether.</Ink>
      </h2>
      <ul className="mt-[calc(var(--u)*5)] flex flex-col gap-[calc(var(--u)*2)]">
        {RANKED.filter((m) => card || m !== entry).map((m) => {
          const clip = m.checkpoints[m.checkpoints.length - 1]
          return (
            <li key={m.href}>
              <a href={m.href} {...out} className="group flex items-center gap-[calc(var(--u)*3)] bg-white/[0.06] transition-colors hover:bg-white/[0.14]">
                <img src={clip.poster} alt="" className="aspect-video w-[calc(var(--u)*20)] object-cover" />
                <span className="st-body min-w-0 flex-1 font-semibold leading-tight">
                  <ModelName entry={m} />
                </span>
                <span className="st-body pr-[calc(var(--u)*3)] font-semibold tabular-nums" style={{ color: m.color }}>
                  {m.score0d?.toFixed(1) ?? "Pending"}
                </span>
              </a>
            </li>
          )
        })}
      </ul>
      <p className="st-body mt-[calc(var(--u)*5)] flex flex-wrap gap-x-[1.6em] gap-y-[0.4em]">
        <a href={card ? "/" : `${entry.href}#deeper`} {...out} className="font-semibold text-[#f5b84c] underline-offset-4 hover:underline">
          {card ? "Compare every model" : "Keep digging into this run"}
        </a>
        <a href={entry.traceUrl} target="_blank" rel="noopener noreferrer" className="text-zinc-300 underline-offset-4 hover:underline">
          Read the full trace
        </a>
      </p>
    </>
  )
}

/** Takes a slug, not an entry: a server page would hand over a copy, and entries are compared by identity. */
export function ModelStory({ slug, card = false }: { slug: string; card?: boolean }) {
  const entry = bySlug(slug) ?? FEATURED
  const root = useRef<HTMLElement | null>(null)
  const stage = useRef<HTMLDivElement | null>(null)
  const ground = useRef<HTMLCanvasElement | null>(null)
  const scenes = useRef<(HTMLElement | null)[]>([])
  const watchers = useRef(new Map<SceneId, Set<(t: number) => void>>())
  const latest = useRef<number[]>(SCENES.map(() => 0))
  const [active, setActive] = useState(0)
  const copy = storyOf(entry)

  const subscribeWorlds = useCallback<Subscribe>((fn) => {
    const set = watchers.current.get("worlds") ?? new Set()
    watchers.current.set("worlds", set)
    set.add(fn)
    fn(latest.current[4])
    return () => set.delete(fn)
  }, [])

  useEffect(() => {
    const [el, view, rock] = [root.current, stage.current, ground.current]
    if (!el || !view || !rock) return
    let raf = 0
    let drawn = ""

    const paint = () => {
      raf = 0
      const h = view.clientHeight
      const top = parseFloat(getComputedStyle(view).top) || 0
      const s = Math.max(0, Math.min(LENGTH, (top - el.getBoundingClientRect().top) / h))
      const y = camera(s)
      rock.style.transform = `translate3d(0, ${-y * h}px, 0)`
      scenes.current.forEach((scene, i) => {
        if (!scene) return
        const off = i - y
        const near = Math.abs(off) < 0.995
        scene.style.visibility = near ? "visible" : "hidden"
        if (!near) {
          scene.dataset.on = "false"
          return
        }
        const t = progress(i, s)
        scene.style.transform = `translate3d(0, ${off * 100}%, 0)`
        scene.style.setProperty("--t", t.toFixed(4))
        if (Math.abs(off) < 0.45) scene.dataset.on = "true"
        latest.current[i] = t
        watchers.current.get(SCENES[i].id)?.forEach((fn) => fn(t))
      })
      view.style.setProperty("--fill", (y / LAST).toFixed(4))
      setActive(Math.round(y))
    }
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(paint)
    }
    const fit = () => {
      const [w, h] = [view.clientWidth, view.clientHeight]
      const u = Math.min(w, h) / 100
      const texel = (u * 9) / 16
      const cols = Math.ceil(w / texel)
      const rows = Math.ceil((h * SCENES.length) / texel)
      const key = `${cols}x${rows}`
      if (key !== drawn) {
        drawn = key
        const mid = w / 2 / texel
        const half = (50 * u) / texel
        drawGround(rock, { cols, rows, shaft: [mid - half + 14, mid + half - 6], screen: h / texel }, () => drawn !== key)
        rock.style.width = `${cols * texel}px`
        rock.style.height = `${rows * texel}px`
      }
      wake()
    }
    const ro = new ResizeObserver(fit)
    ro.observe(view)
    window.addEventListener("scroll", wake, { passive: true })
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
      window.removeEventListener("scroll", wake)
    }
  }, [])

  function go(i: number) {
    const [el, view] = [root.current, stage.current]
    if (!el || !view) return
    const top = parseFloat(getComputedStyle(view).top) || 0
    const s = i === LAST ? LENGTH : settled(i) + 0.02
    window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - top + s * view.clientHeight })
  }

  const body: Record<SceneId, ReactNode> = {
    find: (
      <>
        <p className="st-body mb-[calc(var(--u)*2.4)] flex items-baseline justify-between gap-[1em]">
          <span className="whitespace-nowrap font-semibold" style={{ color: entry.color }}>
            <ModelName entry={entry} />
          </span>
          <span className="text-[0.8em] font-medium text-zinc-400">MinecraftBench</span>
        </p>
        <Clip entry={entry} />
        <h1 className="st-title mt-[calc(var(--u)*3)]">
          <Ink>{copy.headline}</Ink>
        </h1>
        <p className="st-body mt-[calc(var(--u)*1.4)] text-zinc-300">{copy.sub}</p>
      </>
    ),
    score: <ScoreScene entry={entry} />,
    approach: <ApproachScene entry={entry} />,
    others: <OthersScene entry={entry} />,
    worlds: <WorldWall entry={entry} subscribe={subscribeWorlds} />,
    tasks: <TasksScene entry={entry} />,
    next: <NextScene entry={entry} card={card} />,
  }

  return (
    <section
      ref={root}
      aria-label={`${entry.model} on MinecraftBench`}
      className="story relative"
      style={{ "--stage": card ? "100dvh" : "calc(100dvh - 3.5rem)", height: `calc(var(--stage) * ${(LENGTH + 1).toFixed(2)})` } as CSSProperties}
    >
      <div ref={stage} className={`st-stage sticky h-[var(--stage)] overflow-hidden bg-[#0a0807] text-white ${card ? "top-0" : "top-14"}`}>
        <canvas ref={ground} aria-hidden="true" className="absolute left-0 top-0 origin-top-left [image-rendering:pixelated] will-change-transform" />
        {SCENES.map((s, i) => (
          <section
            key={s.id}
            ref={(el) => {
              scenes.current[i] = el
            }}
            aria-label={s.label}
            data-on={i === 0}
            className="st-scene absolute inset-0 flex items-center justify-center"
            style={{ transform: `translate3d(0, ${i * 100}%, 0)`, visibility: i ? "hidden" : "visible", "--t": 0 } as CSSProperties}
          >
            <div className="st-box flex flex-col justify-center">{body[s.id]}</div>
            {i < LAST && (
              <button type="button" onClick={() => go(i + 1)} aria-label={`Next: ${SCENES[i + 1].label}`} className="st-cue">
                <svg viewBox="0 0 24 34" aria-hidden="true" className="h-full w-full" fill="none" stroke="#f5b84c" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12.5 2C10.8 11 13.4 20 12 31M3.5 22.5C7 25 9.6 28 12 31.5C14 27.6 17 24.4 20.6 22" />
                </svg>
              </button>
            )}
          </section>
        ))}

        <nav aria-label="Scenes" className="st-rail">
          <span aria-hidden="true" className="st-rail-line">
            <span />
          </span>
          {SCENES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => go(i)}
              aria-current={i === active ? "step" : undefined}
              aria-label={s.label}
              data-past={i <= active}
              className="group"
            >
              <span className="st-rail-label">{s.label}</span>
              <span className="st-rail-block" />
            </button>
          ))}
        </nav>
      </div>
    </section>
  )
}
