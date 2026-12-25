import type { Metadata } from "next"
import { Inter, JetBrains_Mono } from "next/font/google"
import localFont from "next/font/local"
import { SiteChrome } from "./_components/SiteChrome"
import "./globals.css"

const inter = Inter({
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-inter",
})
const mono = JetBrains_Mono({ subsets: ["latin"], display: "swap", variable: "--font-jetbrains" })
/**
 * Playpen Sans, the handwriting for headings, quotes, figures and chart labels. Those were laid out for a
 * much narrower face, so size-adjust draws it smaller and every label still fits its box.
 */
const display = localFont({
  src: "./fonts/playpen-sans-latin-wght.woff2",
  weight: "100 800",
  display: "swap",
  variable: "--font-hand",
  adjustFontFallback: false,
  declarations: [{ prop: "size-adjust", value: "74%" }],
})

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
    <html lang="en" className={`${inter.variable} ${mono.variable} ${display.variable}`}>
      <body className="flex min-h-screen flex-col">
        <noscript>
          <style>{`.reveal,.grow,.sk-fade{opacity:1!important;transform:none!important}.sk-draw{stroke-dashoffset:0!important}.ink-word{clip-path:none!important}`}</style>
        </noscript>
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  )
}
