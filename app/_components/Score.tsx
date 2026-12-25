import type { ModelEntry } from "../_lib/benchmark-data"

/** score_0d out of 100, or an honest "pending re-eval" until it has been measured. */
export function Score({
  entry,
  caption = false,
  className = "",
}: {
  entry: ModelEntry
  caption?: boolean
  className?: string
}) {
  return (
    <div className={className}>
      <p className="whitespace-nowrap font-display leading-none">
        {entry.score0d === null ? (
          <span className="text-2xl font-bold text-[#fbbf24]">pending re-eval</span>
        ) : (
          <>
            <span className="text-5xl font-bold" style={{ color: entry.color }}>
              {entry.score0d.toFixed(1)}
            </span>
            <span className="ml-1.5 text-2xl text-mute">/ 100</span>
          </>
        )}
      </p>
      {caption && <p className="mt-1 text-[11px] text-mute">Time-Weighted Progress</p>}
    </div>
  )
}
