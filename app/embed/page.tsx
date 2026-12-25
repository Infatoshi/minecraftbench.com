import type { Metadata } from "next"
import { ModelStory } from "../_components/story/ModelStory"
import { FEATURED, slugOf } from "../_lib/story-data"

export const metadata: Metadata = { title: "Player", robots: { index: false } }

/** What X loads inside a post that links to /card: the newest model's story. */
export default function EmbedPage() {
  return <ModelStory slug={slugOf(FEATURED)} card />
}
