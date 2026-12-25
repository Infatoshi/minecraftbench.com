"use client"

import { useEffect, useRef, useState } from "react"
import { RANKED, type ModelEntry } from "../../_lib/benchmark-data"
import { WALL_STEPS, nick, wallCount, worldStages } from "../../_lib/story-data"
import { noise, wallTiles } from "./pixels"

const SIDE = 16
/** A 16 texel face and a one pixel gap. */
const CELL = 17
const DIM = 6
const HOLE = 7

const look = (stage: number, step: number) =>
  stage >= WALL_STEPS[step].stage ? step : stage < 0 ? HOLE : DIM

/** 16 by 16 blocks, one per unseen world. The same place is the same world in every wall. */
function Wall({ entry, subscribe, small = false }: { entry: ModelEntry; subscribe: Subscribe; small?: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext("2d")
    if (!ctx) return
    const stages = worldStages(entry)
    const shown = new Int8Array(stages.length).fill(-1)
    let tiles: HTMLCanvasElement[] = []
    const paint = (t: number) => {
      if (!tiles.length) return
      const x = Math.min(t * WALL_STEPS.length, WALL_STEPS.length - 0.001)
      const step = Math.floor(x)
      const part = Math.min(1, (x - step) / 0.4)
      stages.forEach((stage, i) => {
        const col = i % SIDE
        const row = (i / SIDE) | 0
        const at = step > 0 && noise(col, row, 80) > part ? step - 1 : step
        const tile = look(stage, at)
        if (tile === shown[i]) return
        shown[i] = tile
        ctx.drawImage(tiles[tile], col * CELL, row * CELL)
      })
    }
    let stop = () => {}
    let gone = false
    wallTiles().then((t) => {
      if (gone) return
      tiles = t
      // Subscribing paints the current step straight away.
      stop = subscribe(paint)
    })
    return () => {
      gone = true
      stop()
    }
  }, [entry, subscribe])
  return (
    <canvas
      ref={ref}
      width={SIDE * CELL - 1}
      height={SIDE * CELL - 1}
      aria-hidden="true"
      className={`block aspect-square w-full ${small ? "" : "[image-rendering:pixelated]"}`}
    />
  )
}

export type Subscribe = (fn: (t: number) => void) => () => void

export function WorldWall({ entry, subscribe }: { entry: ModelEntry; subscribe: Subscribe }) {
  const [step, setStep] = useState(0)
  useEffect(
    () => subscribe((t) => setStep(Math.min(WALL_STEPS.length - 1, Math.floor(t * WALL_STEPS.length)))),
    [subscribe],
  )
  const { stage, line } = WALL_STEPS[step]
  const rest = RANKED.filter((m) => m !== entry).slice(0, 2)
  return (
    <>
      <h2 className="st-title flex items-baseline gap-[0.25em]">
        <span className="tabular-nums" style={{ color: entry.color }}>
          {wallCount(entry, stage)}
        </span>
        <span className="text-[0.72em]">{line}</span>
      </h2>
      <div className="mt-[calc(var(--u)*3)] grid grid-cols-[58fr_23fr] gap-[calc(var(--u)*4)]">
        <Wall entry={entry} subscribe={subscribe} />
        <ul className="flex flex-col justify-between">
          {rest.map((m) => (
            <li key={m.href}>
              <Wall entry={m} subscribe={subscribe} small />
              <p className="st-small mt-[0.3em] flex items-baseline justify-between gap-[0.4em]">
                <span className="truncate text-zinc-300">{nick(m)}</span>
                <span className="text-[1.35em] font-semibold tabular-nums" style={{ color: m.color }}>
                  {wallCount(m, stage)}
                </span>
              </p>
            </li>
          ))}
        </ul>
      </div>
      <p className="st-small mt-[0.9em] text-zinc-400">One block is one world, in the same place for every model.</p>
    </>
  )
}
