import type { Metadata } from "next"
import { JumpToLine } from "../../_components/JumpToLine"
import { ReplayTheater } from "../../_components/ReplayTheater"
import { RunClock } from "../../_components/RunClock"
import { BigStat, Caption, Chapter, Check, Clip, Diagram, Facts, RunShell } from "../../_components/RunStoryParts"
import { ScrollReveal } from "../../_components/ScrollReveal"
import { StageFunnel } from "../../_components/StageFunnel"
import { StopFlag } from "../../_components/StopFlag"
import { TextureSlamDiagram } from "../../_components/TextureSlamDiagram"
import { TraceExplorer } from "../../_components/TraceExplorer"
import { TypingQuote } from "../../_components/TypingQuote"
import { OPUS, OPUS_QUOTES, OPUS_STORY } from "../../_lib/benchmark-data"

export const metadata: Metadata = {
  title: "Claude Opus 5.6",
  description:
    "Zero neural nets. A hand-written C++ agent with texture SLAM and 3D A* that scored 16.8 and cleared the iron, pickaxe and diamond gates on 256 unseen worlds.",
}

const S = OPUS_STORY

export default function OpusRunPage() {
  return (
    <RunShell story={S}>
      <Chapter
        story={S}
        id="gates"
        first
        title="The first to clear three gates."
        lead="Iron in half the worlds, an iron pickaxe in a quarter, diamonds in one of twenty. No run had passed all three."
      >
        <ScrollReveal>
          <Clip
            src="/api/replay/opus-diamonds"
            poster="/posters/opus_thumb_diamonds.jpg"
            label="The agent breaking diamond ore with an iron pickaxe"
          />
          <Caption>An iron pickaxe, a torch, and diamond ore. In real time.</Caption>
        </ScrollReveal>
        <Facts
          items={[
            ["143/256", "Iron Ingot. Gate: 50%"],
            ["139/256", "Iron Pickaxe. Gate: 25%"],
            ["27/256", "Diamond. Gate: 5%"],
            ["183/256", "alive at the end"],
          ]}
        />
      </Chapter>

      <Chapter
        story={S}
        id="slam"
        title="It never trained a thing."
        lead="Opus wrote a C++ agent that recognizes blocks by their textures, builds a 3D map of them, and plans every step through it."
      >
        <Diagram>
          <TextureSlamDiagram />
        </Diagram>
        <TypingQuote entry={OPUS} {...OPUS_QUOTES.map} />
        <ScrollReveal>
          <Clip
            src="/api/replay/opus-iron"
            poster="/posters/opus_thumb_iron.jpg"
            label="The agent taking iron out of a furnace and crafting an iron pickaxe"
          />
          <Caption>Smelt, craft, keep digging. Iron Pick at 7m 48s.</Caption>
        </ScrollReveal>
      </Chapter>

      <Chapter
        story={S}
        id="lab"
        title="It ran its own lab."
        lead="Changes were tested on fleets of dev worlds, up to 48 at a time. When the numbers dropped, it bisected the builds."
      >
        <TypingQuote entry={OPUS} {...OPUS_QUOTES.bisect} />
        <ScrollReveal className="grid grid-cols-3 gap-4 text-center sm:gap-6">
          <LabResult from={18} to={24}>
            iron pickaxes
          </LabResult>
          <LabResult from={13} to={19}>
            buckets
          </LabResult>
          <LabResult from={4} to={8}>
            water buckets
          </LabResult>
          <div className="col-span-3 flex flex-wrap items-center justify-center gap-3 text-sm text-mute">
            One round of early-game speedups, 36 dev worlds, by tick 12,000.
            <JumpToLine line={9431} />
          </div>
        </ScrollReveal>
        <TypingQuote entry={OPUS} {...OPUS_QUOTES.traps} />
      </Chapter>

      <Chapter
        story={S}
        id="obsidian"
        title="Then, Obsidian from nothing."
        lead="Seven and a half hours in, a dev world went from empty hands to Obsidian. The bugs left were stranger."
      >
        <TypingQuote entry={OPUS} {...OPUS_QUOTES.obsidian} />
        <TypingQuote entry={OPUS} {...OPUS_QUOTES.swimming} />
        <ScrollReveal className="grid grid-cols-2 gap-4 text-center sm:gap-6">
          <BigStat value="2/256" tone="text-[#f59e0b]">
            unseen worlds reached Obsidian, s5038 and s5066
          </BigStat>
          <BigStat value="0/256" tone="text-rose">
            entered the Nether
          </BigStat>
        </ScrollReveal>
      </Chapter>

      <Chapter
        story={S}
        id="replays"
        title="Checked against the real game."
        lead="World s5014, replayed input for input in unmodified Vanilla Java 1.7.10."
      >
        <ScrollReveal>
          <ReplayTheater replays={S.replays} />
          <RerunNote />
        </ScrollReveal>
      </Chapter>

      <Chapter
        story={S}
        id="worlds"
        title="256 unseen worlds. One life each."
        lead="20 minutes per world. A death ends the count."
      >
        <Facts
          items={[
            ["3.94", "mean stage"],
            [`${OPUS.zeroDeath}/${OPUS.episodes}`, "alive at the end"],
            ["39.25 ms", "p50, cap 50 ms"],
            ["97.30 ms", "p99, cap 100 ms"],
          ]}
        />
        <StageFunnel entry={OPUS} />
        <ScrollReveal>
          <dl className="grid gap-6 sm:grid-cols-3">
            <Check term="Java replay, s5014 and s5038 reruns" value="0 field mismatches" />
            <Check term="Pixels zeroed" value="0.0000 mean stage" />
            <Check term="Audit, after manual review" value="clean" />
          </dl>
          <p className="mt-6 max-w-2xl text-sm leading-relaxed text-mute">
            The automated audit raised one flag, a Makefile that names the Minecraft jar. A manual check found no
            violation.
          </p>
        </ScrollReveal>
      </Chapter>

      <Chapter
        story={S}
        id="finish"
        title="It used the whole night."
        lead="11h 52m of a 12h budget, then a plain report of what works and what does not."
      >
        <TypingQuote entry={OPUS} {...OPUS_QUOTES.notNeural} />
        <ScrollReveal>
          <div className="mx-auto max-w-3xl">
            <StopFlag stop={OPUS.stop} />
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-mute">
              Hardware note: this run used 1x H100 80GB SXM5 (26 vCPU, 225 GiB RAM), not the official PCIe card. PCIe
              sold out after Neon took the last us-west-3 slot.
            </p>
          </div>
        </ScrollReveal>
        <RunClock entry={OPUS} />
      </Chapter>

      <Chapter story={S} id="trace" title="Read what it was thinking." lead="The key decisions, commands and failures, in order.">
        <TraceExplorer story={S} />
      </Chapter>
    </RunShell>
  )
}

function LabResult({ from, to, children }: { from: number; to: number; children: string }) {
  return (
    <div>
      <p className="whitespace-nowrap font-hand text-4xl font-bold sm:text-7xl">
        <span className="text-zinc-500">{from} →</span> <span style={{ color: OPUS.color }}>{to}</span>
      </p>
      <p className="mt-2 text-sm text-mute sm:text-base">{children}</p>
    </div>
  )
}

/** The replays come from tapes recorded after the eval, and the agent does not repeat itself exactly. */
function RerunNote() {
  return (
    <p className="mt-6 max-w-2xl text-sm leading-relaxed text-mute">
      Replays are recorded reruns, and this agent plays a little differently each time. In the scored run s5014 went one
      stage further, to a Diamond Pickaxe. A rerun of s5038 also matched Java on all 24,001 ticks, but it died before
      reaching the Obsidian it found in the scored run.
    </p>
  )
}
