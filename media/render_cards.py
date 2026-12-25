# /// script
# dependencies = ["playwright", "pillow"]
# ///
"""Render each model's X preview still from the first scene of its own story.

    bun run build && bun run start -- -p 3120
    uv run media/render_cards.py http://localhost:3120 [slug ...]

Writes public/posters/card_<slug>.png at 960x960. Without slugs it renders every
model that has an /embed page.
"""
import re
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/posters"


def main() -> None:
    base = sys.argv[1]
    data = (ROOT / "app/_lib/benchmark-data.ts").read_text()
    slugs = sys.argv[2:] or sorted(set(re.findall(r'href: "/runs/([^"]+)"', data)))
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        # Reduced motion keeps the clip on its poster, so the still is the same every time.
        page = browser.new_page(viewport={"width": 480, "height": 480}, device_scale_factor=2, reduced_motion="reduce")
        for slug in slugs:
            page.goto(f"{base}/embed/{slug}", wait_until="load")
            page.add_style_tag(content=".st-cue{animation:none!important}")
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(1500)
            out = OUT / f"card_{slug}.png"
            page.screenshot(path=out)
            Image.open(out).convert("RGB").quantize(256, dither=Image.Dither.FLOYDSTEINBERG).save(out, optimize=True)
            print(out.relative_to(ROOT), out.stat().st_size // 1024, "KB")
        browser.close()


if __name__ == "__main__":
    main()
