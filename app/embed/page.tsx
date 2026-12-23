import type { Metadata } from "next"
import { NextSlotPlayer } from "../_components/NextSlotPlayer"

export const metadata: Metadata = {
  title: "Interactive Player",
  description:
    "Interactive MinecraftBench player: switch Vanilla Java 1.7.10 clips, 256-world results, and trace receipts.",
}

export default function EmbedPage() {
  return (
    <div className="h-dvh w-screen overflow-hidden bg-[#17110c]">
      <NextSlotPlayer />
    </div>
  )
}
