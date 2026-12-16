#!/usr/bin/env python3
"""Draws the photo portrait of every cat that can exist, to be hosted as plain files.

    python3 scripts/portraits.py <output folder> [processes]

The contract stores each cat as a number and draws it as an SVG. The site stacks
photo layers for the same traits. A wallet or gnoweb needs one image per cat, so
this stacks them ahead of time, exactly as web/src/ui.tsx does:

    <output>/0/<look>.webp   the 9,216 looks
    <output>/1/<look>.webp   the same cats as bronze kings, then 2 silver and 3 gold

`look` is dna % 9216. The contract's TokenURI points there once the house calls
SetArt with the address where the folder is published. Needs Pillow.
"""
import os, sys
from multiprocessing import Pool
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "web", "public")
SIZE, LOOKS = 384, 8 * 3 * 6 * 4 * 4 * 4
# The jewel of a king keeps the color its fur had, like in the contract's drawing.
FURS = ["#6fbf4b", "#f07fb0", "#8a63d2", "#4fa3d9", "#f08a3c", "#e9e6ef", "#3a3744", "#dcd03a"]
_layers, _skies = {}, {}


def layer(name):
    if name not in _layers:
        _layers[name] = Image.open(os.path.join(ART, "michi", name + ".webp")).convert("RGBA")
    return _layers[name]


def sky(crown):
    if crown not in _skies:
        if crown:
            bg = Image.open(os.path.join(ART, "michi", f"aura{crown}.webp")).convert("RGB").resize((SIZE, SIZE), Image.Resampling.LANCZOS)
        else:  # a quiet corner of the nebula, a little out of focus so the cat stands out
            bg = Image.open(os.path.join(ART, "cats", "nebula.webp")).convert("RGB").crop((800, 860, 1700, 1760))
            bg = bg.resize((SIZE, SIZE), Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.6)).point(lambda v: int(v * 0.82))
        _skies[crown] = bg.convert("RGBA")
    return _skies[crown]


def traits(look):
    out = []
    for n in (8, 3, 6, 4, 4, 4):  # the order of TraitsOf in contract/michikit/art.gno
        out.append(look % n)
        look //= n
    fur, eyes, iris, antennae, horns, tentacles = out
    return fur, eyes + 1, iris, antennae, horns, tentacles


def jewel(fur):
    """A small stone at the foot of the crown."""
    gem = Image.new("RGBA", (700, 726), (0, 0, 0, 0))
    d = ImageDraw.Draw(gem)
    x, y = 377, 231
    d.ellipse((x - 16, y - 12, x + 16, y + 12), fill="#1b0f2b")
    d.ellipse((x - 13, y - 9, x + 13, y + 9), fill=FURS[fur])
    d.ellipse((x - 9, y - 7, x - 1, y - 2), fill="#ffffffb0")
    return gem.filter(ImageFilter.GaussianBlur(0.6))


def portrait(look, crown):
    fur, eyes, iris, antennae, horns, tentacles = traits(look)
    names = [
        antennae and f"ant{antennae}",
        tentacles > 1 and (f"ktent{tentacles}-{crown}" if crown else f"tent{tentacles}-{fur}"),
        f"king{crown}-{eyes}" if crown else f"fur{fur}-{eyes}",
        f"iris{eyes}-{iris}",
        tentacles == 1 and (f"ktent1-{crown}" if crown else f"tent1-{fur}"),
        horns and f"horn{horns}",
        crown and f"crown{crown}",
    ]
    cat = Image.new("RGBA", (700, 726), (0, 0, 0, 0))
    for name in names:
        if name:
            cat.alpha_composite(layer(name))
    if crown:
        cat.alpha_composite(jewel(fur))
    height = int(SIZE * 0.96)
    width = height * 700 // 726
    out = sky(crown).copy()
    out.alpha_composite(cat.resize((width, height), Image.Resampling.LANCZOS), ((SIZE - width) // 2, SIZE - height))
    return out.convert("RGB")


def work(job):
    out, crown, first, last = job
    for look in range(first, last):
        path = os.path.join(out, str(crown), f"{look}.webp")
        if not os.path.exists(path):
            portrait(look, crown).save(path + ".tmp", "WEBP", quality=64, method=4)
            os.replace(path + ".tmp", path)
    return last - first


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    out, procs = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 2
    for crown in range(4):
        os.makedirs(os.path.join(out, str(crown)), exist_ok=True)
    jobs = [(out, crown, first, min(first + 256, LOOKS)) for crown in range(4) for first in range(0, LOOKS, 256)]
    done = 0
    with Pool(procs) as pool:
        for n in pool.imap_unordered(work, jobs):
            done += n
            print(f"\r{done}/{4 * LOOKS}", end="", flush=True)
    print()
