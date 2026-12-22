import type { Metadata } from "next"
import { NeuralPipelineDiagram } from "../../_components/NeuralPipelineDiagram"
import { RecallClimb } from "../../_components/RecallClimb"
import { ReplayTheater } from "../../_components/ReplayTheater"
import { RunClock } from "../../_components/RunClock"
import { BigStat, Caption, Chapter, Check, Clip, Diagram, Facts, RunShell } from "../../_components/RunStoryParts"
import { ScrollReveal } from "../../_components/ScrollReveal"
import { StageFunnel } from "../../_components/StageFunnel"
import { StopFlag } from "../../_components/StopFlag"
import { TraceExplorer } from "../../_components/TraceExplorer"
import { TypingQuote } from "../../_components/TypingQuote"
import { NEON, NEON_QUOTES, NEON_STORY, VISNETS } from "../../_lib/benchmark-data"

export const metadata: Metadata = {
  title: "Gemini 4 Neon",
  description:
    "17.9 MB of CNNs trained from scratch on the H100, 541 lines of CUDA inference, and a Diamond Pickaxe on an unseen world.",
}

const S = NEON_STORY

export default function NeonRunPage() {
  return (
    <RunShell story={S}>
      <Chapter
        story={S}
        id="eyes"
        first
        title="It trained its own eyes."
        lead="No downloaded weights, no human demos. Neon labeled its own frames, trained two neural nets, and wired them to a player."
      >
        <ScrollReveal>
          <Clip
            src="/api/replay/neon-flint"
            poster="/posters/neon_thumb_flint.jpg"
            label="The agent crafting an iron pickaxe, then flint and steel, at a crafting table"
          />
          <Caption>An iron pickaxe, then flint and steel. Every click is raw mouse input.</Caption>
        </ScrollReveal>
        <Facts
          items={[
            ["17.9 MB", "of trained CNNs"],
            ["224x128", "RGB frames, nothing else"],
            ["165/256", "alive at the end"],
            ["0", "macros"],
          ]}
        />
      </Chapter>

      <Chapter
        story={S}
        id="nets"
        title="PyTorch to learn. CUDA to play."
        lead="VisNet names every block and its distance. GuiSlotNet reads the menus. Both run in CUDA code Neon wrote by hand."
      >
        <Diagram>
          <NeuralPipelineDiagram />
        </Diagram>
        <TypingQuote entry={NEON} {...NEON_QUOTES.first} />
      </Chapter>

      <Chapter
        story={S}
        id="climb"
        title="Play, fail, label, retrain."
        lead="That loop is DAgger: collect frames where the current player actually goes, then train on them."
      >
        <TypingQuote entry={NEON} {...NEON_QUOTES.dagger} />
        <ScrollReveal>
          <RecallClimb versions={VISNETS} />
        </ScrollReveal>
        <TypingQuote entry={NEON} {...NEON_QUOTES.v3} />
      </Chapter>

      <Chapter
        story={S}
        id="diamond"
        title="Then it could see diamonds."
        lead="The fifth VisNet added torch-lit tunnel frames. Diamond recall jumped, and the next benchmark found some."
      >
        <TypingQuote entry={NEON} {...NEON_QUOTES.v5} />
        <ScrollReveal className="grid grid-cols-2 gap-4 text-center sm:gap-6">
          <BigStat value="73.6%" tone="text-zinc-500">
            diamond recall before
          </BigStat>
          <BigStat value="97.1%" tone="text-[#4d9fff]">
            diamond recall after
          </BigStat>
        </ScrollReveal>
        <TypingQuote entry={NEON} {...NEON_QUOTES.diamond} />
        <ScrollReveal>
          <Clip
            src="/api/replay/neon-iron"
            poster="/posters/neon_thumb_iron.jpg"
            label="The agent crafting an iron pickaxe in a dark tunnel"
          />
          <Caption>An unseen world, almost no light. Iron Pick at 6m 28s.</Caption>
        </ScrollReveal>
      </Chapter>

      <Chapter
        story={S}
        id="replays"
        title="Every tick matches Java."
        lead="World s5210, all 20 minutes, replayed input for input in unmodified Vanilla Java 1.7.10."
      >
        <ScrollReveal>
          <ReplayTheater replays={S.replays} />
          <p className="mt-6 max-w-2xl text-sm leading-relaxed text-mute">
            This is a recorded rerun, and the agent plays a little differently each time. The rerun reached Flint &amp;
            Steel. In the scored run the same world went two stages further, to a Diamond Pickaxe at tick 16,882.
          </p>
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
            ["2.42", "mean stage"],
            [`${NEON.zeroDeath}/${NEON.episodes}`, "alive at the end"],
            ["4.89 ms", "p50, cap 50 ms"],
            ["5.74 ms", "p99, cap 100 ms"],
          ]}
        />
        <StageFunnel entry={NEON} />
        <ScrollReveal>
          <dl className="grid gap-6 sm:grid-cols-3">
            <Check term="Java replay, s5210 rerun" value="0 field mismatches" />
            <Check term="Pixels zeroed" value="0.0000 mean stage" />
            <Check term="Audit" value="clean" />
          </dl>
        </ScrollReveal>
      </Chapter>

      <Chapter
        story={S}
        id="finish"
        title="57 versions later."
        lead="Neon kept shipping builds until ten minutes before the cutoff, then stopped by itself."
      >
        <ScrollReveal>
          <StopFlag stop={NEON.stop} />
        </ScrollReveal>
        <RunClock entry={NEON} />
      </Chapter>

      <Chapter story={S} id="trace" title="Read what it was thinking." lead="The key decisions, commands and failures, in order.">
        <TraceExplorer story={S} />
      </Chapter>
    </RunShell>
  )
}
