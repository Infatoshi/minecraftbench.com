import type { Metadata } from "next"
import { ModelStory } from "../_components/story/ModelStory"
import { playerMeta } from "../_lib/player-meta"
import { FEATURED, slugOf } from "../_lib/story-data"

export const metadata: Metadata = playerMeta(FEATURED, "/card")

export default function CardPage() {
  return <ModelStory slug={slugOf(FEATURED)} />
}
