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
  if (!entry) return { title: "Interactive Player Card" }

  const title = `${entry.model} (${entry.effort}) on MinecraftBench`
  const description = `${entry.score0d?.toFixed(2) ?? "Pending"}/100 on 256 unseen worlds. ${entry.hook}`
  const image = `https://minecraftbench.com/posters/card_launch.png`
  const playerUrl = `https://minecraftbench.com/embed/${slug}`

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `https://minecraftbench.com/card/${slug}`,
      siteName: "MinecraftBench",
      images: [{ url: image, width: 960, height: 960, alt: title }],
    },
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
      "twitter:player": playerUrl,
      "twitter:player:width": "480",
      "twitter:player:height": "480",
    },
  }
}

export default async function ModelCardPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const entry = findModel(slug)
  if (!entry) notFound()

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] items-center justify-center py-8 sm:px-4">
      <h1 className="sr-only">
        {entry.model} {entry.effort} on MinecraftBench
      </h1>
      <div className="aspect-square w-full max-w-[clamp(320px,calc(100dvh-11.5rem),560px)] overflow-hidden shadow-[0_24px_80px_rgb(0_0_0/0.7)] ring-1 ring-white/15">
        <NextSlotPlayer initialSlug={slug} />
      </div>
    </div>
  )
}
