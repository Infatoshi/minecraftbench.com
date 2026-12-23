/**
 * Original pixel-art icons for the X Player Card (zero Mojang files bundled).
 * Each icon is a character grid: one letter per color, a dot for transparent.
 */
import type { SVGProps } from "react"

type IconProps = SVGProps<SVGSVGElement>

function pixelIcon(rows: string[], colors: Record<string, string>) {
  const cells: { x: number; y: number; w: number; fill: string }[] = []
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      let end = x + 1
      while (row[end] === row[x]) end++
      if (row[x] !== ".") cells.push({ x, y, w: end - x, fill: colors[row[x]] })
      x = end
    }
  })
  return function PixelIcon(props: IconProps) {
    return (
      <svg
        viewBox={`0 0 ${rows[0].length} ${rows.length}`}
        shapeRendering="crispEdges"
        aria-hidden="true"
        {...props}
      >
        {cells.map((c) => (
          <rect key={`${c.x},${c.y}`} x={c.x} y={c.y} width={c.w} height={1} fill={c.fill} />
        ))}
      </svg>
    )
  }
}

const PICKAXE = [
  "................",
  "...oooooo.......",
  "..ohhhhhhoo.....",
  "..ommmmmmhho....",
  "...ooooommwso...",
  ".......owsmmho..",
  "......owsommho..",
  ".....owso.omho..",
  "....owso..omho..",
  "...owso...omho..",
  "..owso....omho..",
  ".owso......omo..",
  ".oso........o...",
  "..o.............",
  "................",
  "................",
]
const HANDLE = { w: "#a87443", s: "#74491f" }

export const WoodPickIcon = pixelIcon(PICKAXE, { ...HANDLE, o: "#3a2410", h: "#c69257", m: "#94652f" })
export const IronPickIcon = pixelIcon(PICKAXE, { ...HANDLE, o: "#2c2f33", h: "#ffffff", m: "#b9c2ca" })

export const FlintSteelIcon = pixelIcon(
  [
    "................",
    "................",
    "...ooooo........",
    "..ohhhmmo.......",
    ".ohmooommo......",
    ".ohmo..oo.......",
    ".ohmo...ooo.....",
    ".ohmo..offgo....",
    ".ohmo.offgggo...",
    ".ommoooffgggko..",
    "..ommmmoffggkko.",
    "...oooo.ofggkko.",
    ".........okkko..",
    "..........ooo...",
    "................",
    "................",
  ],
  { o: "#24272b", h: "#ffffff", m: "#aeb8c0", f: "#8a929c", g: "#5b626b", k: "#3d4249" },
)

export const DiamondIcon = pixelIcon(
  [
    "................",
    "................",
    "...oooooooooo...",
    "..ollwwllmmmdo..",
    ".ollwwlllmmmddo.",
    ".odddddddddddoo.",
    ".olwlllmmmmmddo.",
    "..olwllmmmmddo..",
    "...olwlmmmddo...",
    "....ollmmddo....",
    ".....olmmdo.....",
    "......omdo......",
    ".......oo.......",
    "................",
    "................",
    "................",
  ],
  { o: "#0b4a52", w: "#ffffff", l: "#8ff5f2", m: "#35d6d9", d: "#1897a3" },
)

export const ObsidianIcon = pixelIcon(
  [
    "................",
    "......aaaa......",
    "....aaaabaaa....",
    "..aabaaaaaabaa..",
    ".aaaaaabbaaaaaa.",
    ".ccaaabaaaaaaee.",
    ".ccccaaaaabaeee.",
    ".ccpcccaaeeeeee.",
    ".ccccccceeeepee.",
    ".cpcccpceepeeee.",
    ".cccpccceeeeepe.",
    ".ccccccpeeepeee.",
    "..cccpcceeeeee..",
    "....cccceepe....",
    "......ccee......",
    "................",
  ],
  { a: "#4a3570", b: "#a678ec", c: "#2d1f49", e: "#20153a", p: "#7d53c4" },
)

export const MapIcon = pixelIcon(
  [
    "................",
    "................",
    ".oooooooooooooo.",
    ".opppppppppppqo.",
    ".opgggpppppppqo.",
    ".opgggpppppppqo.",
    ".opgggpppppppqo.",
    ".opgggbbbppppqo.",
    ".opgggbbbppppqo.",
    ".opgggbbbppppqo.",
    ".opgggbbbrrrpqo.",
    ".opgggbbbrrrpqo.",
    ".oqqqqqqqqqqqqo.",
    ".oooooooooooooo.",
    "................",
    "................",
  ],
  { o: "#4a3a22", p: "#eadfb8", q: "#cdbd8c", g: "#6d8f3a", b: "#4f7fae", r: "#a8552f" },
)

export const BookIcon = pixelIcon(
  [
    "................",
    "...ooooooooooo..",
    "..osrrrrrrrrro..",
    "..osrrrrrrrrro..",
    "..osrryyyyyrro..",
    "..osrryyyyyrro..",
    "..osrrrrrrrrro..",
    "..osrrrrrrrrro..",
    "..osrrrrrrrrro..",
    "..osrrrrrrrrro..",
    "..osrrrrrrrrro..",
    "..osoooooooooo..",
    "..oswwwwwwwwqo..",
    "...ooooooooooo..",
    "................",
    "................",
  ],
  { o: "#35120b", s: "#6b2415", r: "#a83c24", y: "#e9bf5a", w: "#f3ead2", q: "#cdbd9c" },
)

/** How a run ended: a flag where it was stopped, a tick where it finished. */
export const FlagIcon = pixelIcon(
  ["cc......", "ccccc...", "cccccccc", "ccccc...", "cc......", "cc......", "cc......", "cc......"],
  { c: "currentColor" },
)
export const TickIcon = pixelIcon(
  ["........", ".......c", "......cc", "c....cc.", "cc..cc..", ".cccc...", "..cc....", "........"],
  { c: "currentColor" },
)
