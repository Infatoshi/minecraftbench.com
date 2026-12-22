"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { fmtHm, type RunStory } from "../_lib/benchmark-data"
import { BrandIcon } from "./BrandIcons"
import { TRACE_JUMP_EVENT } from "./JumpToLine"
import { ModelName } from "./ModelName"

type Kind = "message" | "command" | "error"

interface TraceEvent {
  line: number
  kind: Kind
  text?: string
  cmd?: string
  out?: string
  rc?: number | null
}

const FILTERS: { key: Kind | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "message", label: "Decisions" },
  { key: "command", label: "Shell" },
  { key: "error", label: "Filters" },
]

export function TraceExplorer({ story }: { story: RunStory }) {
  const { entry, traceSrc, phases, marks } = story
  const runHours = entry.stop.wallSec / 3600
  const root = useRef<HTMLDivElement | null>(null)
  const list = useRef<HTMLDivElement | null>(null)
  const [events, setEvents] = useState<TraceEvent[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [near, setNear] = useState(false)
  const [kind, setKind] = useState<Kind | "all">("all")
  const [query, setQuery] = useState("")
  const [focus, setFocus] = useState<number | null>(null)

  // The trace is about half a megabyte: load it only when the reader gets close.
  useEffect(() => {
    const el = root.current
    if (!el) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setNear(true)
          io.disconnect()
        }
      },
      { rootMargin: "1200px" },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!near) return
    const ctl = new AbortController()
    fetch(traceSrc, { signal: ctl.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`trace ${r.status}`)
        return r.json()
      })
      .then((d: { events: TraceEvent[] }) => setEvents(d.events))
      .catch(() => {
        if (!ctl.signal.aborted) setFailed(true)
      })
    return () => ctl.abort()
  }, [near, traceSrc])

  const jump = useCallback((line: number) => {
    setKind("all")
    setQuery("")
    setNear(true)
    setFocus(line)
  }, [])

  useEffect(() => {
    const onJump = (e: Event) => {
      jump((e as CustomEvent<number>).detail)
      root.current?.scrollIntoView({ block: "start" })
    }
    window.addEventListener(TRACE_JUMP_EVENT, onJump)
    return () => window.removeEventListener(TRACE_JUMP_EVENT, onJump)
  }, [jump])

  const rows = useMemo(() => {
    if (!events) return []
    const q = query.trim().toLowerCase()
    return events.filter(
      (e) =>
        (kind === "all" || e.kind === kind) &&
        (!q || `${e.text ?? ""} ${e.cmd ?? ""} ${e.out ?? ""} l${e.line}`.toLowerCase().includes(q)),
    )
  }, [events, kind, query])

  // Runs that no provider filter interrupted have no error events to filter by.
  const filters = FILTERS.filter((f) => f.key !== "error" || !events || events.some((e) => e.kind === "error"))

  // Bring the focused line to the top of the list, never the whole page.
  useEffect(() => {
    const box = list.current
    if (!box || focus === null || !rows.length) return
    const row = box.querySelector<HTMLElement>(`[data-line="${focus}"]`)
    if (row) box.scrollTop = row.offsetTop - 12
  }, [focus, rows])

  function refilter(next: () => void) {
    next()
    setFocus(null)
    if (list.current) list.current.scrollTop = 0
  }

  return (
    <div ref={root} className="scroll-mt-28 overflow-hidden rounded-2xl border border-line bg-panel lg:scroll-mt-20">
      {/* phases */}
      <div className="px-4 pt-4 sm:px-5 sm:pt-5">
        <p className="mb-4 text-base font-semibold tracking-tight">
          <ModelName entry={entry} />
        </p>
        <div className="flex h-9 gap-0.5">
          {phases.map((p) => (
            <button
              key={p.label}
              type="button"
              title={`${p.label}, ${p.startH}h to ${p.endH.toFixed(2)}h`}
              aria-label={`Jump to ${p.label}`}
              onClick={() => jump(p.line)}
              style={{ flexGrow: (p.endH - p.startH) / runHours, backgroundColor: p.color }}
              className="min-w-1.5 basis-0 overflow-hidden rounded-[4px] px-1 text-left text-[11px] font-semibold text-black transition-[filter] hover:brightness-125"
            >
              {p.endH - p.startH > 1 && <span className="block truncate px-1">{p.label}</span>}
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[11px] text-mute">
          <span>0h</span>
          <span>{fmtHm(entry.stop.wallSec)}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {marks.map((m) => (
            <button
              key={m.line}
              type="button"
              aria-pressed={focus === m.line}
              onClick={() => jump(m.line)}
              className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                focus === m.line
                  ? "border-white bg-white text-black"
                  : m.danger
                    ? "border-rose/40 text-rose hover:border-rose"
                    : "border-line text-mute hover:border-zinc-500 hover:text-white"
              }`}
            >
              <span className="font-mono text-[11px] opacity-70">{m.hour}</span> {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* controls */}
      <div className="mt-4 flex flex-col gap-3 border-y border-line px-4 py-3 sm:flex-row sm:items-center sm:px-5">
        <input
          type="search"
          value={query}
          onChange={(e) => refilter(() => setQuery(e.target.value))}
          placeholder={story.searchHint}
          aria-label="Search the trace"
          className="min-w-0 flex-1 rounded-full border border-line bg-void px-4 py-2 text-base text-white placeholder:text-zinc-500 sm:text-sm"
        />
        <div role="group" aria-label="Event type" className="flex self-start rounded-full bg-black/50 p-1">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={kind === f.key}
              onClick={() => refilter(() => setKind(f.key))}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                kind === f.key ? "bg-white text-black" : "text-mute hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* events */}
      <div
        ref={list}
        tabIndex={0}
        role="region"
        aria-label="Trace events"
        className="relative h-[62vh] min-h-96 overflow-y-auto overscroll-contain px-4 outline-offset-[-2px] sm:px-5"
      >
        {!events && (
          <p className="py-8 text-sm text-mute">
            {failed ? "The trace did not load. Read it on Hugging Face instead." : "Loading trace"}
          </p>
        )}
        {events && rows.length === 0 && (
          <p className="py-8 text-sm text-mute">Nothing matches. Try a shorter word or another filter.</p>
        )}
        {rows.map((e) => (
          <EventRow key={`${e.line}-${e.kind}`} event={e} focused={e.line === focus} />
        ))}
      </div>

      {/* footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
        <p className="text-xs text-mute">
          {events ? `${rows.length} of ${events.length} key events` : "Key events"} from{" "}
          {entry.traceLines.toLocaleString("en-US")} sanitized lines
        </p>
        <a
          href={entry.traceUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 rounded-full bg-[#ffd21e] px-4 py-2 text-sm font-semibold text-black transition-colors hover:bg-[#ffe066]"
        >
          <BrandIcon brand="huggingface" className="h-5 w-5" />
          View raw JSONL on Hugging Face
        </a>
      </div>
    </div>
  )
}

function EventRow({ event: e, focused }: { event: TraceEvent; focused: boolean }) {
  return (
    <article
      data-line={e.line}
      className={`-mx-2 grid grid-cols-[3.25rem_minmax(0,1fr)] gap-3 border-b border-white/[0.05] px-2 py-3.5 ${
        focused ? "rounded-lg bg-leaf/15" : ""
      }`}
    >
      <span className="pt-0.5 font-mono text-[11px] text-zinc-500">L{e.line}</span>
      {e.kind === "command" ? (
        <details className="min-w-0 font-mono text-xs text-mute">
          <summary className="cursor-pointer list-none">
            <span className="line-clamp-2 break-all">
              <span className={e.rc ? "text-rose" : "text-leaf"}>$</span> {e.cmd}
            </span>
            {!!e.rc && <span className="text-rose">exit {e.rc}</span>}
          </summary>
          <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/60 p-3 text-[11px] leading-relaxed">
            {e.cmd}
            {"\n\n"}
            {e.out || "(no output)"}
          </pre>
        </details>
      ) : (
        <p
          className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${
            e.kind === "error" ? "text-rose" : "text-zinc-100"
          }`}
        >
          {e.text}
        </p>
      )}
    </article>
  )
}
