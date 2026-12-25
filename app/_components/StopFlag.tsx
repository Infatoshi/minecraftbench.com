import { fmtHm, type StopInfo, type StopKind } from "../_lib/benchmark-data"

/** Green when the model finished or used the full clock, coral when something outside the model ended the run, amber when it quit. */
export const STOP_COLOR: Record<StopKind, string> = {
  completed: "#4ade80",
  time_limit: "#8fd320",
  self_stopped: "#fbbf24",
  filter_blocked: "#ff7a5c",
  rate_limit: "#ff7a5c",
  infra_error: "#ff7a5c",
}

/** Pennant on a pole, drawn from the foot of the pole at 0,0. */
export const POLE = "M0 0Q-1.5 -34 0.6 -70"
export const PENNANT = "M1 -69C12 -76 22 -62 45 -68Q39 -58 44 -47C24 -41 14 -54 1 -46Z"

/** Hand-drawn tick for a run that finished on its own terms. Centered on 0,0. */
export const TICK = "M-15 1C-10 5 -6 11 -4 16C2 0 9 -10 19 -17"

/** How and when the run ended, always next to the model's name. A finished run gets a tick instead of a flag. */
export function StopFlag({
  stop,
  compact = false,
  className = "",
}: {
  stop: StopInfo
  compact?: boolean
  className?: string
}) {
  const color = STOP_COLOR[stop.kind]
  const done = stop.kind === "completed"
  if (stop.kind === "time_limit") {
    return (
      <span className={`font-display text-2xl font-bold leading-none ${className}`} style={{ color }}>
        {fmtHm(stop.wallSec)} / {fmtHm(stop.budgetSec)}
      </span>
    )
  }
  return (
    <span className={`inline-flex items-end gap-2.5 font-display ${className}`}>
      <svg
        viewBox={done ? "-20 -22 44 44" : "-6 -78 56 82"}
        aria-hidden="true"
        className={`w-auto shrink-0 ${done ? (compact ? "h-9 self-center" : "h-11 self-center") : compact ? "h-11" : "h-14"}`}
        fill="none"
        stroke={color}
        strokeWidth={done ? 5 : 3}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {done ? (
          <path d={TICK} />
        ) : (
          <>
            <path d={PENNANT} fill={color} fillOpacity={0.28} />
            <path d={POLE} />
            <path d="M-5 1Q1 -2 7 1" />
          </>
        )}
      </svg>
      <span className="leading-none">
        <span className="block text-2xl font-bold leading-none" style={{ color }}>
          {stop.label}
        </span>
        <span className={`block text-xl leading-none text-zinc-300 ${compact ? "" : "mt-1"}`}>{stop.reason}</span>
      </span>
    </span>
  )
}
