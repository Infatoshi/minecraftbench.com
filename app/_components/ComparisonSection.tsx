import Link from "next/link"
import { RANKED } from "../_lib/benchmark-data"
import { HomeComparisonBoard } from "./HomeComparisonBoard"
import { InkPoint } from "./InkGuide"
import { InkText } from "./InkText"
import { ModelName } from "./ModelName"
import { ClockAxis, ClockRow } from "./RunClock"
import { Score } from "./Score"
import { ScoreSketch } from "./ScoreSketch"
import { STOP_COLOR } from "./StopFlag"
import { ModelKey, TaskBoard } from "./story/TaskBoard"

const COLUMNS = "lg:grid-cols-[15rem_11rem_minmax(0,1fr)] lg:gap-x-8"

/** Every model on one board: score and wall clock per row, then all stage curves on one graph. */
export function ComparisonSection() {
  return (
    <section className="relative mt-24">
      <InkPoint stroke="to-board" className="absolute -top-16 left-[46%]" />
      <InkPoint stroke="to-board" loop={16} className="absolute -top-10 left-[34%] hidden lg:block" />
      <div className="grid items-center gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div>
          <h2 className="font-display text-5xl font-bold tracking-normal sm:text-6xl">
            <span className="relative inline-block">
              <InkText text="Side by side" />
              <InkPoint stroke="to-board" className="absolute -top-3 left-[70%]" />
            </span>
          </h2>
          <p className="mt-3 max-w-xl font-display text-2xl leading-tight text-zinc-300">
            The score is the shaded area, averaged over 256 unseen 20-minute worlds. Climb faster, score more. Die,
            score zero.
          </p>
        </div>
        <div className="w-full max-w-[400px]">
          <ScoreSketch />
        </div>
      </div>

      <div className="mt-8">
        <div className={`hidden text-xs text-mute lg:grid ${COLUMNS}`}>
          <span>Model</span>
          <span>Time-Weighted Progress</span>
          <span>Wall clock of the run</span>
        </div>
        <ol>
          {RANKED.map((m) => (
            <li key={m.href} className={`items-center pt-5 lg:grid lg:pt-0 ${COLUMNS}`}>
              <div className="flex items-start justify-between gap-4 lg:contents">
                <div className="min-w-0">
                  <Link
                    href={m.href}
                    className="font-semibold tracking-tight decoration-[#f5b84c] decoration-2 underline-offset-4 hover:underline"
                  >
                    <ModelName entry={m} />
                  </Link>
                  {m.stop.kind !== "time_limit" && m.stop.kind !== "completed" && (
                    <p className="font-display text-xl leading-tight sm:hidden" style={{ color: STOP_COLOR[m.stop.kind] }}>
                      {m.stop.reason}
                    </p>
                  )}
                </div>
                <div className="shrink-0 lg:shrink">
                  <Score entry={m} />
                  <svg
                    viewBox="0 0 176 8"
                    aria-hidden="true"
                    className="mt-1 hidden w-full lg:block"
                    fill="none"
                    strokeLinecap="round"
                  >
                    <path d="M3 4H173" stroke="#ffffff" strokeOpacity={0.12} strokeWidth={4} />
                    {m.score0d !== null && <path d={`M3 4H${3 + m.score0d * 1.7}`} stroke={m.color} strokeWidth={5} />}
                  </svg>
                </div>
              </div>
              <ClockRow entry={m} />
            </li>
          ))}
        </ol>
        <div className={`lg:grid ${COLUMNS}`}>
          <div className="lg:col-start-3">
            <ClockAxis />
          </div>
        </div>
      </div>

      <div className="mx-auto mt-20 max-w-[820px]">
        <h3 className="font-display text-3xl font-bold tracking-normal sm:text-4xl">
          <InkText text="Who is good at what" />
        </h3>
        <div className="mt-5 text-sm">
          <ModelKey />
        </div>
        <div className="mt-6 text-base sm:text-lg">
          <TaskBoard />
        </div>
        <p className="mt-5 text-sm text-mute">
          Each task only counts worlds that got as far as starting it. Bright bars are level with the best, within noise.
          Faded bars are behind.
        </p>
      </div>

      <div className="relative mt-16">
        <InkPoint stroke="to-graph" className="absolute -top-12 left-[62%] sm:left-[36%]" />
        <h3 className="font-display text-3xl font-bold tracking-normal sm:text-4xl">
          <span className="relative inline-block">
            <InkText text="How far, how fast" />
            <InkPoint stroke="to-graph" className="absolute left-full top-1/2 ml-4" />
          </span>
        </h3>
        <HomeComparisonBoard />
      </div>
    </section>
  )
}
