"use client"

import { useCallback, useEffect, useRef, useState, type Ref } from "react"
import { prefersReducedMotion } from "../_lib/use-in-view"

/**
 * Muted looping clip that plays only while on screen. A click pauses it and
 * that choice sticks until the next click. With reduced motion it waits for one.
 * Nothing sits on the footage except a bare play mark while it waits for a click.
 */
export function AutoPlayVideo({
  src,
  poster,
  label,
  decorative = false,
  eager = false,
  videoRef,
  className = "",
}: {
  src: string
  poster: string
  label: string
  /** No click-to-toggle, for clips that sit inside a link. */
  decorative?: boolean
  /** Play even with reduced motion, for clips the visitor just asked for. */
  eager?: boolean
  videoRef?: Ref<HTMLVideoElement>
  className?: string
}) {
  const local = useRef<HTMLVideoElement | null>(null)
  const held = useRef(false)
  const [playing, setPlaying] = useState(false)
  const [waiting, setWaiting] = useState(false)

  const setRefs = useCallback(
    (el: HTMLVideoElement | null) => {
      local.current = el
      if (typeof videoRef === "function") videoRef(el)
      else if (videoRef) videoRef.current = el
    },
    [videoRef],
  )

  useEffect(() => {
    const v = local.current
    if (!v) return
    v.muted = true
    held.current = !eager && prefersReducedMotion()
    setWaiting(held.current)
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) v.pause()
        else if (!held.current) v.play().catch(() => {})
      },
      { threshold: 0.35 },
    )
    io.observe(v)
    return () => io.disconnect()
  }, [src, eager])

  function toggle() {
    const v = local.current
    if (!v) return
    held.current = !v.paused
    setWaiting(held.current)
    if (v.paused) v.play().catch(() => {})
    else v.pause()
  }

  return (
    <div className={`relative aspect-video overflow-hidden bg-black ${className}`}>
      <video
        ref={setRefs}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        aria-label={label}
        onPlay={() => {
          setPlaying(true)
          setWaiting(false)
        }}
        onPause={() => setPlaying(false)}
        className="h-full w-full object-cover"
      />
      {!decorative && (
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? `Pause: ${label}` : `Play: ${label}`}
          className="absolute inset-0 flex items-center justify-center outline-offset-[-4px]"
        >
          {waiting && (
            <svg
              viewBox="0 0 16 16"
              fill="currentColor"
              aria-hidden="true"
              className="h-14 w-14 text-white drop-shadow-[0_2px_10px_rgb(0_0_0/0.8)]"
            >
              <path d="M5 3l8 5-8 5z" />
            </svg>
          )}
        </button>
      )}
    </div>
  )
}
