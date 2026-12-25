import type { Metadata } from "next"
import type { ModelEntry } from "./benchmark-data"
import { scoreLine, slugOf, storyOf } from "./story-data"

const SITE = "https://minecraftbench.com"

/**
 * Metadata that makes a link to one model unfold into its story inside an X post.
 * The still is the story's own first scene, from media/render_cards.py.
 */
export function playerMeta(entry: ModelEntry, path: string): Metadata {
  const slug = slugOf(entry)
  const copy = storyOf(entry)
  const title = `${entry.model} (${entry.effort}) on MinecraftBench`
  const score = entry.score0d === null ? "" : ` ${entry.score0d.toFixed(2)} out of 100. ${scoreLine(entry)}`
  const description = `${copy.headline} ${copy.sub}${score}`
  const image = `${SITE}/posters/card_${slug}.png`
  return {
    title,
    description,
    alternates: { canonical: entry.href },
    openGraph: {
      title,
      description,
      url: `${SITE}${path}`,
      siteName: "MinecraftBench",
      images: [{ url: image, width: 960, height: 960, alt: title }],
    },
    // Empty players[] makes Next emit twitter:card=player without a stream tag; the player itself goes in `other`.
    twitter: {
      card: "player",
      site: "@elliotarledge",
      creator: "@elliotarledge",
      title,
      description,
      images: [image],
      players: [],
    },
    other: {
      "twitter:player": `${SITE}/embed/${slug}`,
      "twitter:player:width": "480",
      "twitter:player:height": "480",
    },
  }
}
