import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ModelStory } from "../../_components/story/ModelStory"
import { MODELS } from "../../_lib/benchmark-data"
import { playerMeta } from "../../_lib/player-meta"
import { bySlug, slugOf } from "../../_lib/story-data"

type Props = { params: Promise<{ slug: string }> }

export function generateStaticParams() {
  return MODELS.map((m) => ({ slug: slugOf(m) }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const entry = bySlug(slug)
  return entry ? playerMeta(entry, `/card/${slug}`) : {}
}

export default async function ModelCardPage({ params }: Props) {
  const { slug } = await params
  if (!bySlug(slug)) notFound()
  return <ModelStory slug={slug} />
}
