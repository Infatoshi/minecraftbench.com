import type { Metadata } from "next"
import { NextSlotPlayer } from "../_components/NextSlotPlayer"

export const metadata: Metadata = {
  title: "Interactive Player",
  description:
    "Interactive MinecraftBench player: switch Vanilla Java 1.7.10 clips, 256-world results, and trace receipts.",
}

export default function EmbedPage() {
  return (
    <div className="flex h-dvh w-full items-center justify-center overflow-hidden bg-[#0b0806]">
      <div className="aspect-square w-[min(100vw,100dvh,640px)]">
        <NextSlotPlayer />
      </div>
    </div>
  )
}
