import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ModelStory } from "../../_components/story/ModelStory"
import { MODELS } from "../../_lib/benchmark-data"
import { bySlug, slugOf } from "../../_lib/story-data"

type Props = { params: Promise<{ slug: string }> }

export function generateStaticParams() {
  return MODELS.map((m) => ({ slug: slugOf(m) }))
}

export const metadata: Metadata = { title: "Player", robots: { index: false } }

export default async function EmbedModelPage({ params }: Props) {
  const { slug } = await params
  if (!bySlug(slug)) notFound()
  return <ModelStory slug={slug} card />
}
