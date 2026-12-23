import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { NextSlotPlayer } from "../../_components/NextSlotPlayer"
import { MODELS } from "../../_lib/benchmark-data"

function findModel(slug: string) {
  return MODELS.find((m) => m.href === `/runs/${slug}`)
}

export function generateStaticParams() {
  return MODELS.map((m) => ({ slug: m.href.replace(/^\/runs\//, "") }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const entry = findModel(slug)
  if (!entry) return { title: "Interactive Player" }
  return {
    title: `${entry.model} Interactive Player`,
    description: `${entry.model} (${entry.effort}): ${entry.hook}`,
  }
}

export default async function EmbedModelPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const entry = findModel(slug)
  if (!entry) notFound()
  return (
    <div className="h-dvh w-screen overflow-hidden bg-[#17110c]">
      <NextSlotPlayer initialSlug={slug} />
    </div>
  )
}
