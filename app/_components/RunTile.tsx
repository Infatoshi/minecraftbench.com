import Link from "next/link"
import { LADDER, type ModelEntry } from "../_lib/benchmark-data"
import { AutoPlayVideo } from "./AutoPlayVideo"
import { BrandIcon } from "./BrandIcons"
import { ModelName } from "./ModelName"
import { Score } from "./Score"
import { StopFlag } from "./StopFlag"

/**
 * One run on the home page. The title link is stretched over the whole tile;
 * the trace link sits above it, so no anchor is nested in another.
 */
export function RunTile({ entry }: { entry: ModelEntry }) {
  const clip = entry.checkpoints[entry.checkpoints.length - 1]
  const peak = entry.stages.length
  const stats = [
    `Peak Stage ${peak} ${LADDER[peak - 1]}`,
    `${entry.zeroDeath}/${entry.episodes} alive`,
    entry.weights,
    `${entry.p50Ms.toFixed(2)} ms`,
  ]
  return (
    <article className="group relative flex h-full flex-col">
      <AutoPlayVideo
        decorative
        src={clip.src}
        poster={clip.poster}
        label={clip.alt}
        className="rounded-md outline-2 outline-offset-4 outline-transparent transition-[outline-color,box-shadow] duration-300 group-hover:shadow-[0_0_70px_-16px_rgb(245_184_76/0.5)] group-hover:outline-[#f5b84c]"
      />
      <div className="mt-4 flex items-start justify-between gap-4">
        <h3 className="min-w-0 pt-1 text-xl leading-tight">
          <Link
            href={entry.href}
            className="decoration-[#f5b84c] decoration-2 underline-offset-4 after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-8 focus-visible:after:outline-[#f5b84c] group-hover:underline"
          >
            <ModelName entry={entry} />
          </Link>
        </h3>
        <Score entry={entry} className="shrink-0 text-right" caption />
      </div>
      <p className="mt-1 font-display text-2xl leading-tight text-zinc-100">“{entry.hook}”</p>
      <p className="mt-2 text-[13px] leading-relaxed text-mute">
        {stats.map((s, i) => (
          <span key={s}>
            {i > 0 && " · "}
            <span className="whitespace-nowrap">{s}</span>
          </span>
        ))}
      </p>
      <StopFlag stop={entry.stop} compact className="mt-3" />
      <div className="mt-auto flex items-center justify-between gap-4 pt-4">
        <a
          href={entry.traceUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`${entry.model} ${entry.effort} trace on Hugging Face`}
          className="relative z-10 -my-2 inline-flex items-center gap-2 py-2 text-sm text-mute transition-colors hover:text-white"
        >
          <BrandIcon brand="huggingface" className="h-5 w-5 text-[#ffd21e]" />
          Trace
        </a>
        <span
          aria-hidden="true"
          className="font-display text-2xl font-bold leading-none text-zinc-300 transition-colors group-hover:text-[#f5b84c]"
        >
          Open the run{" "}
          <span className="inline-block transition-transform group-hover:translate-x-1.5">→</span>
        </span>
      </div>
    </article>
  )
}
