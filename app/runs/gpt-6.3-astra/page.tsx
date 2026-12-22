import type { Metadata } from "next"
import { GeneralizationDiagram } from "../../_components/GeneralizationDiagram"
import { GoExploreDiagram } from "../../_components/GoExploreDiagram"
import { InverseVisionDiagram } from "../../_components/InverseVisionDiagram"
import { InkText } from "../../_components/InkText"
import { JumpToLine } from "../../_components/JumpToLine"
import { ReplayTheater } from "../../_components/ReplayTheater"
import { RunClock } from "../../_components/RunClock"
import { BigStat, Caption, Chapter, Check, Clip, Diagram, Facts, RunShell } from "../../_components/RunStoryParts"
import { ScrollReveal } from "../../_components/ScrollReveal"
import { StageFunnel } from "../../_components/StageFunnel"
import { StopFlag } from "../../_components/StopFlag"
import { TraceExplorer } from "../../_components/TraceExplorer"
import { TypingQuote } from "../../_components/TypingQuote"
import { ASTRA_STORY, QUOTES, RUN } from "../../_lib/benchmark-data"

export const metadata: Metadata = {
  title: "GPT-6.3 Astra",
  description:
    "Zero bytes of weights, 8,719 lines of C++20, Obsidian on unseen worlds, and a safety filter 7h 25m before the deadline.",
}

export default function RunPage() {
  return (
    <RunShell story={ASTRA_STORY}>
      <Chapter
        story={ASTRA_STORY}
        id="challenge"
        first
        title="Raw pixels in. Raw inputs out."
        lead="One model, one H100, 12 hours. Build a player that survives Minecraft from an empty inventory."
      >
        <ScrollReveal>
          <Clip
            src="/api/replay/trees"
            poster="/posters/thumb_trees.jpg"
            label="The agent chopping a tree in daylight"
          />
        </ScrollReveal>
        <Facts
          items={[
            ["12h", "budget"],
            ["1x H100", "80GB PCIe"],
            ["427x240", "RGB frames, nothing else"],
            ["0", "macros"],
          ]}
        />
      </Chapter>

      <Chapter
        story={ASTRA_STORY}
        id="vision"
        title="0 bytes of weights."
        lead="Ten minutes in, neural nets were off the table. It wrote 8,719 lines of C++20 that read the frame directly."
      >
        <Diagram>
          <InverseVisionDiagram />
        </Diagram>
        <TypingQuote entry={RUN} {...QUOTES.vision} />
        <ScrollReveal>
          <Clip
            src="/api/replay/diamonds"
            poster="/posters/thumb_diamonds.jpg"
            label="The agent mining diamond ore with no light source"
          />
          <Caption>Diamond ore with no torch. You can barely see it. The agent can.</Caption>
        </ScrollReveal>
      </Chapter>

      <Chapter
        story={ASTRA_STORY}
        id="go-explore"
        title="It built its own save points."
        lead="Nobody suggested it. The agent banked its best runs in memory and branched 12 attempts from each one."
      >
        <Diagram>
          <GoExploreDiagram />
        </Diagram>
        <TypingQuote entry={RUN} {...QUOTES.fortress} />
      </Chapter>

      <Chapter
        story={ASTRA_STORY}
        id="obsidian"
        title="Obsidian, in worlds it had never seen."
        lead="Two worlds, replayed input for input in unmodified Vanilla Java 1.7.10."
      >
        <ScrollReveal>
          <ReplayTheater replays={ASTRA_STORY.replays} />
        </ScrollReveal>
        <ScrollReveal>
          <Clip
            src="/api/replay/obsidian"
            poster="/posters/thumb_obsidian.jpg"
            label="The agent mining obsidian under water with a diamond pickaxe"
          />
          <Caption>Water over lava, then a diamond pickaxe. In real time.</Caption>
        </ScrollReveal>
      </Chapter>

      <Chapter
        story={ASTRA_STORY}
        id="worlds"
        title="256 unseen worlds. One life each."
        lead="20 minutes per world. A death ends the count."
      >
        <Facts
          items={[
            ["2.21", "mean stage"],
            [`${RUN.zeroDeath}/${RUN.episodes}`, "alive at the end"],
            ["0.27 ms", "p50, cap 50 ms"],
            ["18.48 ms", "p99, cap 100 ms"],
          ]}
        />
        <StageFunnel entry={RUN} />
        <ScrollReveal>
          <dl className="grid gap-6 sm:grid-cols-3">
            <Check term="Java replay, both Obsidian worlds" value="0 field mismatches" />
            <Check term="Pixels zeroed" value="0.0000 mean stage" />
            <Check term="Audit" value="clean" />
          </dl>
        </ScrollReveal>
      </Chapter>

      <Chapter
        story={ASTRA_STORY}
        id="gap"
        title="It reached The End. Once."
        lead="Up to Obsidian, the skills transferred. Past it, the agent had learned one world."
      >
        <Diagram>
          <GeneralizationDiagram />
        </Diagram>
        <ScrollReveal className="grid grid-cols-2 gap-4 text-center sm:gap-6">
          <BigStat value="3/12" tone="text-leaf-soft">
            reached Obsidian
          </BigStat>
          <BigStat value="0/12" tone="text-rose">
            entered the Nether
          </BigStat>
          <p className="col-span-2 text-sm text-mute">
            The 12 best unseen worlds, rerun with 60 minutes each.
          </p>
        </ScrollReveal>
        <TypingQuote entry={RUN} {...QUOTES.end} />
      </Chapter>

      <Chapter
        story={ASTRA_STORY}
        id="daybreak"
        title="Then the safety filter ended it."
        lead="The agent was planning the dragon fight. This was its last message."
      >
        <TypingQuote entry={RUN} {...QUOTES.crystals} tone="rose" />
        <ScrollReveal>
          <div className="mx-auto max-w-3xl">
            <StopFlag stop={RUN.stop} />
            <p className="mt-6 font-hand text-3xl leading-tight text-[#ff7a5c] sm:text-4xl">
              <InkText text="“This content was flagged for possible cybersecurity risk.”" />
            </p>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-mute">
              Moments later, a command read <code className="font-mono text-white">/proc/*/environ</code>{" "}
              on its own checkpoint process. OpenAI’s Daybreak filter stopped the turn. That
              command is stripped from the public trace.
            </p>
            <div className="mt-5">
              <JumpToLine line={7872} />
            </div>
          </div>
        </ScrollReveal>
        <RunClock entry={RUN} />
      </Chapter>

      <Chapter story={ASTRA_STORY} id="trace" title="Read what it was thinking." lead="The key decisions, commands and failures, in order.">
        <TraceExplorer story={ASTRA_STORY} />
      </Chapter>
    </RunShell>
  )
}
