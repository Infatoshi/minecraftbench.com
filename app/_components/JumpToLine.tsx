"use client"

export const TRACE_JUMP_EVENT = "trace:jump"

/** Scrolls to the trace explorer and focuses one transcript line. */
export function JumpToLine({ line, children }: { line: number; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent(TRACE_JUMP_EVENT, { detail: line }))}
      className="rounded-full border border-line px-2.5 py-1 font-mono text-[11px] text-mute transition-colors hover:border-leaf hover:text-white"
    >
      {children ?? `L${line.toLocaleString("en-US")} in trace ↓`}
    </button>
  )
}
