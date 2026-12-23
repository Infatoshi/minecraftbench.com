"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { TopNav } from "./TopNav"

export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  if (pathname === "/embed" || pathname.startsWith("/embed/")) {
    return <>{children}</>
  }

  return (
    <>
      <TopNav />
      <main className="paper w-full flex-1 overflow-x-clip">{children}</main>
      <footer className="border-t border-white/[0.07]">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-2 px-4 py-6 text-xs text-mute sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Built by{" "}
              <a href="https://elliotarledge.com" className="text-white hover:text-leaf-soft">
                Elliot Arledge
              </a>
            </span>
            <Link href="/card" className="text-mute hover:text-white">
              X Player Card
            </Link>
          </span>
          <span>Not affiliated with Mojang or Microsoft. Minecraft is a trademark of Mojang Synergies AB.</span>
        </div>
      </footer>
    </>
  )
}
