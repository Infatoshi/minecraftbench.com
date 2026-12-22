"use client"

import type { CSSProperties, ReactNode } from "react"
import { useInView } from "../_lib/use-in-view"

export function ScrollReveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode
  delay?: number
  className?: string
}) {
  const [ref, inView] = useInView<HTMLDivElement>("0px 0px -10% 0px")
  return (
    <div
      ref={ref}
      data-visible={inView}
      className={`reveal ${className}`}
      style={{ "--d": `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  )
}
