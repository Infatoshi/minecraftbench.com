import { ComparisonSection } from "./_components/ComparisonSection"
import { InkGuide, InkPoint } from "./_components/InkGuide"
import { HeroInk, InkText } from "./_components/InkText"
import { RunTile } from "./_components/RunTile"
import { RANKED } from "./_lib/benchmark-data"

/** Tracks are capped, so one run stays one tile wide and the next ones slot in beside it. */
const COLUMNS = [
  "",
  "md:grid-cols-[repeat(2,minmax(0,440px))]",
  "md:grid-cols-[repeat(2,minmax(0,440px))] lg:grid-cols-[repeat(3,minmax(0,440px))]",
]

/** An index of runs: every model as a clickable tile, then all of them on one comparison board. */
export default function HomePage() {
  return (
    <InkGuide className="mx-auto w-full max-w-[1320px] px-4 pb-20 sm:px-6">
      <div className="relative mx-auto max-w-[440px] pt-6 lg:max-w-[620px] lg:pt-8 xl:max-w-[840px]">
        <HeroInk />
        <p className="hero-note mt-3 text-center font-display text-xl text-mute lg:absolute lg:left-full lg:top-6 lg:ml-6 lg:mt-0 lg:w-44 lg:-rotate-3 lg:text-left lg:leading-tight">
          raw pixels <span className="lg:hidden">·</span> <br className="hidden lg:block" />
          256 unseen worlds <span className="lg:hidden">·</span> <br className="hidden lg:block" />
          Vanilla 1.7.10
        </p>
        <InkPoint stroke="to-runs" className="absolute -bottom-2 left-[80%] hidden lg:block" />
        <InkPoint stroke="to-runs" className="absolute -bottom-10 left-[78%] hidden lg:block" />
      </div>

      <section className="mt-5 lg:mt-7">
        <h2 className="text-center font-display text-3xl font-bold tracking-normal sm:text-4xl">
          <span className="relative inline-block">
            <InkText text="Pick a run" />
            <InkPoint stroke="to-runs" className="absolute left-full top-1/2 ml-4 hidden lg:block" />
          </span>
        </h2>
        <ul
          className={`mt-5 grid grid-cols-[minmax(0,440px)] justify-center gap-x-9 gap-y-14 ${
            COLUMNS[Math.min(RANKED.length, COLUMNS.length) - 1]
          }`}
        >
          {RANKED.map((m) => (
            <li key={m.href}>
              <RunTile entry={m} />
            </li>
          ))}
        </ul>
      </section>

      <ComparisonSection />
    </InkGuide>
  )
}
