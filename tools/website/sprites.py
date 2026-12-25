"""Cuts the website's small character sheets from the full ones.

    python tools/website/sprites.py <agentpaw-avatars folder>        needs Pillow

For each character: website/assets/pets/<id>.webp (the moves of MOVES in website/cast.js, one per
row) and <id>-small.webp (only SMALL, for the wall of all characters).
"""
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "website/assets/pets"
FW, FH = 192, 208
JS = (ROOT / "website/cast.js").read_text("utf8")
# ["id", row, half, fps] in website/cast.js, in sheet order.
MOVES = [(m[0], int(m[1]), int(m[2])) for m in re.findall(r'\["([\w-]+)", (\d+), ([01]), \d+\]', JS)]
SMALL = re.findall(r'"([\w-]+)"', re.search(r"SMALL = \[(.*?)\]", JS)[1])


def cut(job):
    name, source = job
    sheet = Image.open(source).convert("RGBA")
    for suffix, moves, (w, h) in (("", MOVES, (168, 182)), ("-small", [m for m in MOVES if m[0] in SMALL], (144, 156))):
        out = Image.new("RGBA", (w * 8, h * len(moves)))
        for y, (_, row, half) in enumerate(moves):
            for i in range(8):
                x = (half * 8 + i) * FW
                frame = sheet.crop((x, row * FH, x + FW, (row + 1) * FH)).resize((w, h), Image.LANCZOS)
                out.paste(frame, (i * w, y * h))
        out.save(OUT / f"{name}{suffix}.webp", quality=60, alpha_quality=75, method=6)
    return name


if __name__ == "__main__":
    avatars = Path(sys.argv[1]) / "avatars"
    jobs = [(p.parent.name, p) for p in (ROOT / "app/public/pets").glob("*/*.png")] + [(p.parent.name, p) for p in avatars.glob("*/sheet.png")]
    OUT.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(6) as pool:
        for name in pool.map(cut, jobs):
            print(name)
