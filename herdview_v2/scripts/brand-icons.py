# Usage: python3 herdview_v2/scripts/brand-icons.py herdview_v2/public   (needs Pillow)
# Redraws herdview_v2 icons: v1 geometry (prompt glyph), TavrixUI token colours.
import sys
from PIL import Image, ImageDraw
out = sys.argv[1]
PAGE = (0x11, 0x11, 0x13)      # --aui-page (dark)
SURFACE = (0x1c, 0x1c, 0x1e)   # --aui-surface (dark)
BLUE = (0x4f, 0xb0, 0xfe)      # --aui-blue / --aui-info (dark)
PRIMARY = tuple(round(0.9 * 255 + 0.1 * c) for c in PAGE)  # --aui-primary rgba(255,255,255,.9) over the page
SS = 4

def render(size, rounded, scale):
    S = size * SS
    k = S / 512
    # radial gradient: surface at (150,100) fading to page at the far corner
    small = 128
    g = Image.new("RGB", (small, small))
    gp = g.load()
    cx, cy, R = 150 / 512 * small, 100 / 512 * small, 470 / 512 * small
    for y in range(small):
        for x in range(small):
            t = min(1.0, ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 / R)
            gp[x, y] = tuple(round(SURFACE[i] + (PAGE[i] - SURFACE[i]) * t) for i in range(3))
    bg = g.resize((S, S), Image.BICUBIC).convert("RGBA")
    mask = Image.new("L", (S, S), 0)
    md = ImageDraw.Draw(mask)
    if rounded:
        md.rounded_rectangle((0, 0, S - 1, S - 1), radius=96 * k, fill=255)
    else:
        md.rectangle((0, 0, S, S), fill=255)
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    img.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(img)
    f = lambda x, y: ((256 + (x - 256) * scale) * k, (256 + (y - 256) * scale) * k)
    w = 46 * scale * k
    r = w / 2
    pts = [f(150, 150), f(300, 256), f(150, 362)]
    d.line(pts, fill=BLUE, width=round(w), joint="curve")
    for (x, y) in (pts[0], pts[2], pts[1]):
        d.ellipse((x - r, y - r, x + r, y + r), fill=BLUE)
    x0, y0 = f(307, 339); x1, y1 = f(423, 385)
    d.rounded_rectangle((x0, y0, x1, y1), radius=r, fill=PRIMARY)
    return img.resize((size, size), Image.LANCZOS)

render(512, True, 1).save(f"{out}/icon-512.png", optimize=True)
render(192, True, 1).save(f"{out}/icon-192.png", optimize=True)
render(180, True, 1).save(f"{out}/apple-touch-icon.png", optimize=True)
render(512, False, 0.776).save(f"{out}/icon-maskable-512.png", optimize=True)
print("PRIMARY", "#%02x%02x%02x" % PRIMARY)
