"""Draws the app icon (a barbell) as PNGs with only the standard library.

Run from the repo root:  py tools/make_icons.py
"""
import struct
import zlib
from pathlib import Path

BG = (21, 23, 27)
BAR = (200, 204, 212)
PLATE = (51, 140, 237)
PLATE_SMALL = (132, 185, 243)

# Shapes in a 100x100 design space: (x0, y0, x1, y1, color).
# Everything stays inside the central 80% so the maskable icon isn't cropped.
SHAPES = [
    (14, 48, 86, 52, BAR),            # bar
    (22, 30, 29, 70, PLATE),          # left big plate
    (30, 37, 34, 63, PLATE_SMALL),    # left small plate
    (71, 30, 78, 70, PLATE),          # right big plate
    (66, 37, 70, 63, PLATE_SMALL),    # right small plate
    (35, 44, 37, 56, BAR),            # left collar
    (63, 44, 65, 56, BAR),            # right collar
]


def draw(size):
    rows = []
    for y in range(size):
        row = bytearray([0])  # filter type: none
        fy = (y + 0.5) * 100 / size
        for x in range(size):
            fx = (x + 0.5) * 100 / size
            color = BG
            for x0, y0, x1, y1, c in SHAPES:
                if x0 <= fx < x1 and y0 <= fy < y1:
                    color = c
            row.extend(color)
        rows.append(bytes(row))
    return b"".join(rows)


def png(size):
    def chunk(kind, data):
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
            + chunk(b"IDAT", zlib.compress(draw(size), 9)) + chunk(b"IEND", b""))


out = Path(__file__).resolve().parent.parent / "icons"
out.mkdir(exist_ok=True)
for s in (180, 192, 512):
    (out / f"icon-{s}.png").write_bytes(png(s))
    print(f"icons/icon-{s}.png")
