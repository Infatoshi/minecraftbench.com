import type { Metadata } from "next"
import { NextSlotPlayer } from "../_components/NextSlotPlayer"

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
    <div className="flex min-h-[calc(100dvh-8rem)] items-center justify-center py-8 sm:px-4">
      <h1 className="sr-only">MinecraftBench results</h1>
      <div className="aspect-square w-full max-w-[clamp(320px,calc(100dvh-11.5rem),560px)] overflow-hidden shadow-[0_24px_80px_rgb(0_0_0/0.7)] ring-1 ring-white/15">
        <NextSlotPlayer />
      </div>
    </div>
  )
}
