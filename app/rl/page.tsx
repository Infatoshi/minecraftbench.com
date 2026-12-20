import { EXAMPLE_RUNS } from "@/app/_lib/rl-mock"
import { RLBenchmarkPreview } from "./rl-views"

function YouTubeLogo() {
  return (
    <svg
      width="20"
      height="14"
      viewBox="0 0 24 17"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M23.5 2.66A3.02 3.02 0 0 0 21.38.52C19.5 0 12 0 12 0S4.5 0 2.62.52A3.02 3.02 0 0 0 .5 2.66C0 4.55 0 8.5 0 8.5s0 3.95.5 5.84a3.02 3.02 0 0 0 2.12 2.14C4.5 17 12 17 12 17s7.5 0 9.38-.52a3.02 3.02 0 0 0 2.12-2.14C24 12.45 24 8.5 24 8.5s0-3.95-.5-5.84ZM9.6 12.14V4.86L15.85 8.5 9.6 12.14Z" />
    </svg>
  )
}

function XLogo() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
    </svg>
  )
}

export default function RLPreviewPage() {
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1
            className="text-[#f5f3ee]"
            style={{ textShadow: "3px 3px 0 #3a260c" }}
          >
            minecraftbench.com
          </h1>

          {/* Auto-detected live stream pill (logos only) */}
          <div className="inline-flex items-center gap-3.5 font-mono text-xs border border-[#6e3a1c] bg-[#1a120e] px-3.5 py-2">
            <span className="inline-flex items-center gap-2 text-[#f0a93b] font-semibold">
              <span className="inline-block w-2 h-2 bg-[#e05c5c] animate-pulse" />
              LIVE
            </span>
            <a
              href="https://youtube.com/@elliotarledge/live"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Watch live on YouTube"
              title="Watch live on YouTube"
              className="no-underline text-[#e8e6e1] hover:text-[#ff3b30] transition-colors inline-flex items-center"
            >
              <YouTubeLogo />
            </a>
            <a
              href="https://x.com/elliotarledge"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Watch live on X"
              title="Watch live on X"
              className="no-underline text-[#e8e6e1] hover:text-[#f0a93b] transition-colors inline-flex items-center"
            >
              <XLogo />
            </a>
          </div>
        </div>

        {/* Concise 3-line left-aligned brief */}
        <p className="max-w-3xl text-sm text-[#c8c5bd] leading-relaxed">
          Autonomous AI agents get 24 hours on a locked{" "}
          <span className="font-mono text-[#f5f3ee]">1× NVIDIA H100 80GB PCIe</span>{" "}
          (26–28 vCPU, 180–200 GiB RAM) to train a Minecraft 1.7.10
          player from scratch on a stripped, macro-free native simulator. Final
          policies receive only rendered pixels with the vanilla HUD and emit raw
          keyboard and mouse inputs across 256 unseen fresh-spawn worlds,
          verified bit-exact on unmodified Vanilla Java 1.7.10.{" "}
          <span className="font-mono text-xs text-[#f0a93b]">(example data)</span>
        </p>
      </section>

      <RLBenchmarkPreview runs={EXAMPLE_RUNS} />
    </div>
  )
}
