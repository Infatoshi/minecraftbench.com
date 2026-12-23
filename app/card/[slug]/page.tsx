import type { Metadata } from "next"
import Link from "next/link"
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
    <div className="mx-auto flex w-full max-w-[920px] flex-col items-center px-4 py-10 sm:px-6">
      <div className="mb-6 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-mute">
          Interactive X Player Card
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          {entry.model} <em className="font-normal italic text-mute">{entry.effort}</em>
        </h1>
        <p className="mt-2 max-w-xl text-sm text-mute">{entry.hook}</p>
      </div>

      <div className="h-[480px] w-full max-w-[480px] overflow-hidden rounded-lg border border-white/15 shadow-[0_24px_80px_rgb(0_0_0/0.7)]">
        <NextSlotPlayer initialSlug={slug} />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-xs">
        <Link
          href={entry.href}
          className="rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 font-medium text-white hover:bg-white/15"
        >
          Read full run story →
        </Link>
        <Link
          href="/card"
          className="rounded-full border border-white/10 bg-black/40 px-4 py-2 font-medium text-mute hover:text-white"
        >
          3-model card
        </Link>
      </div>
    </div>
  )
}
