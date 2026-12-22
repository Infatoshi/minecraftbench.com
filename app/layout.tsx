import type { Metadata } from "next"
import { Caveat, Inter, JetBrains_Mono } from "next/font/google"
import { TopNav } from "./_components/TopNav"
import "./globals.css"

const inter = Inter({
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-inter",
})
const mono = JetBrains_Mono({ subsets: ["latin"], display: "swap", variable: "--font-jetbrains" })
const hand = Caveat({ subsets: ["latin"], display: "swap", variable: "--font-caveat" })

const title = "MinecraftBench: raw pixels to raw inputs"
const description =
  "Coding agents get 12 hours on one H100 to build a Minecraft player that sees raw pixels and sends raw inputs. Scored on 256 unseen worlds, replayed bit-exact in Vanilla Java 1.7.10."

export const metadata: Metadata = {
  metadataBase: new URL("https://minecraftbench.com"),
  title: { default: title, template: "%s | MinecraftBench" },
  description,
  authors: [{ name: "Elliot Arledge", url: "https://elliotarledge.com" }],
  creator: "Elliot Arledge",
  openGraph: {
    title,
    description,
    url: "https://minecraftbench.com",
    siteName: "MinecraftBench",
    images: ["/posters/thumb_obsidian.jpg"],
  },
  twitter: { card: "summary_large_image", creator: "@elliotarledge" },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable} ${hand.variable}`}>
      <body className="flex min-h-screen flex-col">
        <noscript>
          <style>{`.reveal,.grow,.sk-fade{opacity:1!important;transform:none!important}.sk-draw{stroke-dashoffset:0!important}.ink-word{clip-path:none!important}`}</style>
        </noscript>
        <TopNav />
        <main className="paper w-full flex-1 overflow-x-clip">{children}</main>
        <Footer />
      </body>
    </html>
  )
}

function Footer() {
  return (
    <footer className="border-t border-white/[0.07]">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-2 px-4 py-6 text-xs text-mute sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <span>
          Built by{" "}
          <a href="https://elliotarledge.com" className="text-white hover:text-leaf-soft">
            Elliot Arledge
          </a>
        </span>
        <span>Not affiliated with Mojang or Microsoft. Minecraft is a trademark of Mojang Synergies AB.</span>
      </div>
    </footer>
  )
}
