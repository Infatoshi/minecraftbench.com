import type { Metadata } from "next"
import Link from "next/link"
import { NextSlotPlayer } from "../_components/NextSlotPlayer"
import { HF_DATASET_URL } from "../_lib/benchmark-data"

const CARD_TITLE = "MinecraftBench: 3 Models, 12h on One H100"
const CARD_DESC =
  "Watch Vanilla Java 1.7.10 clips, compare 256-world results, and open full traces right inside the timeline."
const CARD_IMAGE = "https://minecraftbench.com/posters/card_launch.png"
const PLAYER_URL = "https://minecraftbench.com/embed"

export const metadata: Metadata = {
  title: CARD_TITLE,
  description: CARD_DESC,
  openGraph: {
    title: CARD_TITLE,
    description: CARD_DESC,
    url: "https://minecraftbench.com/card",
    siteName: "MinecraftBench",
    images: [{ url: CARD_IMAGE, width: 960, height: 960, alt: CARD_TITLE }],
  },
  // Set card="player" with empty players[] so Next.js emits a single twitter:card=player
  // without twitter:player:stream, then supply player URL and dimensions via `other`.
  twitter: {
    card: "player",
    site: "@elliotarledge",
    creator: "@elliotarledge",
    title: CARD_TITLE,
    description: CARD_DESC,
    images: [CARD_IMAGE],
    players: [],
  },
  other: {
    "twitter:player": PLAYER_URL,
    "twitter:player:width": "480",
    "twitter:player:height": "480",
  },
}

export default function CardPage() {
  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col items-center px-4 py-10 sm:px-6">
      <div className="mb-6 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-mute">
          Interactive X Player Card
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          Next Slot Benchmark Player
        </h1>
        <p className="mt-2 max-w-xl text-sm text-mute">
          Share <code className="font-mono text-white">https://minecraftbench.com/card</code> on X to
          embed this live 3-slot hotbar inside the timeline. Click slots 1, 2, 3 or press keys 1 to 3.
        </p>
      </div>

      <div className="h-[480px] w-full max-w-[480px] overflow-hidden rounded-lg border border-white/15 shadow-[0_24px_80px_rgb(0_0_0/0.7)]">
        <NextSlotPlayer />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-xs">
        <Link
          href="/"
          className="rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 font-medium text-white hover:bg-white/15"
        >
          Open full benchmark →
        </Link>
        <a
          href={HF_DATASET_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full border border-[#ffd21e]/35 bg-[#ffd21e]/10 px-4 py-2 font-medium text-[#ffd21e] hover:bg-[#ffd21e]/20"
        >
          Hugging Face traces ↗
        </a>
      </div>
    </div>
  )
}
