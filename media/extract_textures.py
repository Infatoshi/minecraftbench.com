# /// script
# dependencies = ["pillow"]
# ///
"""Copy the few Minecraft 1.7.10 textures the model stories draw with into public/textures/.

    uv run media/extract_textures.py path/to/1.7.10.jar
"""
import io
import sys
import zipfile
from pathlib import Path

from PIL import Image, ImageChops

OUT = Path(__file__).resolve().parents[1] / "public/textures"
BLOCKS = (
    "grass_side dirt stone gravel cobblestone coal_ore iron_ore gold_ore redstone_ore lapis_ore diamond_ore "
    "obsidian bedrock planks_oak log_oak sand gold_block torch_on"
).split()
ITEMS = "wood_pickaxe iron_pickaxe flint_and_steel diamond".split()
PLAINS = (145, 189, 89)


def main() -> None:
    jar = zipfile.ZipFile(sys.argv[1])

    def tex(path: str) -> Image.Image:
        return Image.open(io.BytesIO(jar.read(f"assets/minecraft/textures/{path}.png"))).convert("RGBA")

    done = {n: tex(f"blocks/{n}") for n in BLOCKS} | {n: tex(f"items/{n}") for n in ITEMS}
    # The game colors grass by biome at run time, so the file itself is gray.
    top = tex("blocks/grass_top")
    done["grass_top"] = ImageChops.multiply(top, Image.new("RGBA", top.size, (*PLAINS, 255)))
    gui = tex("gui/icons")
    heart = gui.crop((16, 0, 25, 9))
    heart.alpha_composite(gui.crop((52, 0, 61, 9)))
    done["heart"] = heart
    OUT.mkdir(parents=True, exist_ok=True)
    for name, im in done.items():
        assert im.size == ((9, 9) if name == "heart" else (16, 16)), (name, im.size)
        im.save(OUT / f"{name}.png", optimize=True)
    print(len(done), "textures,", sum(f.stat().st_size for f in OUT.glob("*.png")), "bytes")


if __name__ == "__main__":
    main()
