import Link from "next/link"
import { HF_DATASET_URL } from "../_lib/benchmark-data"
import { BrandIcon, type Brand } from "./BrandIcons"

const LINKS: { brand: Brand; name: string; href: string; label?: string }[] = [
  { brand: "github", name: "GitHub", href: "https://github.com/Infatoshi/minecraftbench.com" },
  { brand: "x", name: "X", href: "https://x.com/elliotarledge" },
  { brand: "youtube", name: "YouTube", href: "https://youtube.com/@elliotarledge" },
  { brand: "huggingface", name: "Traces on Hugging Face", href: HF_DATASET_URL, label: "Traces" },
]

export function TopNav() {
  return (
    <header className="sticky top-0 z-50 h-14 border-b border-white/[0.07] bg-void/80 backdrop-blur-xl">
      <nav
        aria-label="Main"
        className="mx-auto flex h-full max-w-[1320px] items-center justify-between px-4 sm:px-6"
      >
        <Link href="/" className="text-sm font-semibold tracking-tight">
          minecraftbench.com
        </Link>
        <ul className="flex items-center gap-0.5 sm:gap-1">
          {LINKS.map((l) => (
            <li key={l.brand} className="group relative">
              <a
                href={l.href}
                target="_blank"
                rel="noreferrer"
                aria-label={l.name}
                className={`flex h-9 items-center justify-center gap-2 rounded-full text-mute transition-colors hover:bg-white/10 hover:text-white ${
                  l.label ? "px-2.5 text-xs font-medium sm:px-3" : "w-9"
                }`}
              >
                <BrandIcon brand={l.brand} className={l.label ? "h-5 w-5 text-[#ffd21e]" : "h-4 w-4"} />
                {l.label && <span className="hidden sm:inline">{l.label}</span>}
              </a>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-full mt-1.5 whitespace-nowrap rounded-md border border-line bg-panel px-2 py-1 text-[11px] text-mute opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
              >
                {l.name}
              </span>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}
