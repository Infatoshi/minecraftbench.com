import type { ModelEntry } from "../_lib/benchmark-data"

/** The one way a model is named on this site: model, italic effort, quiet mode hint. */
export function ModelName({ entry }: { entry: ModelEntry }) {
  return (
    <>
      {entry.model} <em className="font-normal opacity-75">{entry.effort}</em>
      {entry.mode && (
        <span className="ml-[0.6em] text-[max(0.45em,11px)] font-normal tracking-normal text-mute">
          {entry.mode}
        </span>
      )}
    </>
  )
}
