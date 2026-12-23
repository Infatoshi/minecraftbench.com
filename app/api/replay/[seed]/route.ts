import { createReadStream, statSync } from "node:fs"
import path from "node:path"
import { Readable } from "node:stream"
import { NextRequest, NextResponse } from "next/server"

const ALLOWED: Record<string, string> = {
  s5219: "s5219_smooth.mp4",
  "s5219-full": "s5219.mp4",
  s5158: "s5158.mp4",
  trees: "clip_trees.mp4",
  diamonds: "clip_diamonds.mp4",
  obsidian: "clip_obsidian.mp4",
  "neon-s5210": "neon_s5210_smooth.mp4",
  "neon-s5210-full": "neon_s5210.mp4",
  "neon-trees": "neon_clip_trees.mp4",
  "neon-iron": "neon_clip_iron.mp4",
  "neon-flint": "neon_clip_flint.mp4",
  "opus-s5014": "opus_s5014_smooth.mp4",
  "opus-s5014-full": "opus_s5014.mp4",
  "opus-trees": "opus_clip_trees.mp4",
  "opus-iron": "opus_clip_iron.mp4",
  "opus-diamonds": "opus_clip_diamonds.mp4",
}

const HF_REPLAY_BASE =
  "https://huggingface.co/datasets/Infatoshi/minecraftbench-traces/resolve/main/replays"

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ seed: string }> },
) {
  const { seed } = await context.params
  const fname = ALLOWED[seed]
  if (!fname) {
    return new NextResponse("Not found", { status: 404 })
  }

  const hdr = req.nextUrl.searchParams.get("hdr") === "1"
  const filePath = hdr
    ? path.join(process.cwd(), "public", "replays", "hdr", fname)
    : path.join(process.cwd(), "public", "replays", fname)
  let size = 0
  try {
    size = statSync(filePath).size
  } catch {
    // In production (Vercel), stream directly from verified Hugging Face dataset CDN (supports HTTP 206)
    const target = hdr ? `${HF_REPLAY_BASE}/hdr/${fname}` : `${HF_REPLAY_BASE}/${fname}`
    return NextResponse.redirect(target, 302)
  }

  const range = req.headers.get("range")
  const baseHeaders: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
  }

  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range)
    if (!m) {
      return new NextResponse("Invalid range", {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      })
    }
    const start = m[1] ? Number(m[1]) : 0
    // Stream in crisp 512 KB chunks when open-ended so playback starts on the first fragment immediately
    const chunkCap = Math.min(start + 512 * 1024 - 1, size - 1)
    const end = m[2] ? Math.min(Number(m[2]), size - 1) : chunkCap
    if (start >= size || start > end) {
      return new NextResponse("Range not satisfiable", {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      })
    }

    const stream = createReadStream(filePath, { start, end })
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(end - start + 1),
      },
    })
  }

  const stream = createReadStream(filePath)
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers: {
      ...baseHeaders,
      "Content-Length": String(size),
    },
  })
}
