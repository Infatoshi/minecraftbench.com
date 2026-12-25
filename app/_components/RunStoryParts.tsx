import type { CSSProperties, ReactNode } from "react"
import type { RunStory } from "../_lib/benchmark-data"
import { AutoPlayVideo } from "./AutoPlayVideo"
import { InkGuide, InkPoint } from "./InkGuide"
import { InkText } from "./InkText"
import { MilestoneRail } from "./MilestoneRail"
import { ModelName } from "./ModelName"
import { ScrollReveal } from "./ScrollReveal"
import { StopFlag } from "./StopFlag"

/** Frame of every run page: chapter rail on the left, one column of chapters. */
export function RunShell({ story, children }: { story: RunStory; children: ReactNode }) {
  return (
    <div
      id="deeper"
      className="mx-auto max-w-[1320px] scroll-mt-14 px-4 sm:px-6 lg:grid lg:grid-cols-[256px_minmax(0,1fr)] lg:gap-16"
      style={{ "--accent": story.accent } as CSSProperties}
    >
      <MilestoneRail story={story} />
      <InkGuide className="min-w-0">{children}</InkGuide>
    </div>
  )
}

export function Chapter({
  story,
  id,
  title,
  lead,
  first = false,
  children,
}: {
  story: RunStory
  id: string
  title: string
  lead: string
  first?: boolean
  children: ReactNode
}) {
  const Heading = first ? "h1" : "h2"
  const { entry, chapters } = story
  const at = chapters.findIndex((c) => c.id === id)
  const next = chapters[at + 1]
  const flip = at % 2 === 1
  // The chapter before the trace is always how the run ended.
  const ending = chapters[chapters.length - 2].id
  return (
    <section id={id} className={`relative scroll-mt-16 pb-24 sm:pb-36 ${first ? "pt-12 lg:pt-16" : "pt-16 sm:pt-24"}`}>
      {first && (
        <div className="mb-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <div className="min-w-0 flex-1 basis-72">
            <p className="text-2xl font-semibold tracking-tight sm:text-3xl">
              <ModelName entry={entry} />
            </p>
            <p className="mt-2 max-w-2xl font-display text-2xl leading-tight sm:text-3xl" style={{ color: entry.color }}>
              “{entry.hook}”
            </p>
          </div>
          <a href={`#${ending}`}>
            <StopFlag stop={entry.stop} />
          </a>
        </div>
      )}
      <Heading
        className={`max-w-4xl font-display font-bold tracking-normal ${
          first ? "text-6xl sm:text-8xl" : "text-5xl sm:text-7xl"
        }`}
      >
        <InkText text={title} />
        {/* the arrow from the previous chapter lands beside the last word */}
        {!first && <InkPoint stroke={id} className="relative left-7 top-[-0.3em] hidden sm:inline-block" />}
      </Heading>
      <p className="mt-4 max-w-2xl text-lg leading-snug text-mute sm:text-xl">{lead}</p>
      <div className="mt-10 flex flex-col gap-12 sm:mt-14 sm:gap-16">{children}</div>
      {next && (
        <>
          <InkPoint
            stroke={next.id}
            color={next.danger ? "#ff7a5c" : undefined}
            className={`absolute bottom-20 sm:bottom-28 ${flip ? "left-[12%]" : "left-[46%]"}`}
          />
          <InkPoint
            stroke={next.id}
            loop={flip ? -20 : 24}
            className={`absolute bottom-8 sm:bottom-14 ${flip ? "left-[40%]" : "left-[78%]"}`}
          />
          {/* phones: straight down onto the next title. Wider: around the right side of it. */}
          <InkPoint stroke={next.id} className="absolute -bottom-10 left-[22%] sm:hidden" />
          <InkPoint stroke={next.id} className="absolute -bottom-20 left-[92%] hidden sm:block" />
        </>
      )}
    </section>
  )
}

export function Diagram({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[820px]">{children}</div>
}

export function Clip(props: { src: string; poster: string; label: string }) {
  return <AutoPlayVideo {...props} className="rounded-md" />
}

export function Caption({ children }: { children: string }) {
  return (
    <p className="mt-4 text-center font-display text-2xl text-zinc-300 sm:text-3xl">
      <InkText text={children} />
    </p>
  )
}

export function Facts({ items }: { items: [value: string, label: string][] }) {
  return (
    <ScrollReveal>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
        {items.map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse justify-end gap-1">
            <dt className="text-sm text-mute">{label}</dt>
            <dd className="font-display text-4xl font-bold sm:text-5xl">{value}</dd>
          </div>
        ))}
      </dl>
    </ScrollReveal>
  )
}

export function Check({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-mute">{term}</dt>
      <dd className="mt-1 flex items-center gap-2 font-display text-3xl font-bold">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-7 w-7 shrink-0 text-leaf">
          <path d="M3 13C6 15 8 18 9.5 21C12 13 16 7 22 3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {value}
      </dd>
    </div>
  )
}

export function BigStat({ value, tone, children }: { value: string; tone: string; children: ReactNode }) {
  return (
    <div>
      <p className={`font-display text-7xl font-bold sm:text-9xl ${tone}`}>{value}</p>
      <p className="mt-2 text-sm text-mute sm:text-base">{children}</p>
    </div>
  )
}
