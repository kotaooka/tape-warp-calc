from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'icons'
BG, GRID, WHITE, TAPE, ARROW = (29, 92, 150), (50, 112, 168), (255, 255, 255), (156, 196, 234), (243, 176, 76)


def draw(size, maskable=False):
    s = 4 * size
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if maskable:
        d.rectangle([0, 0, s, s], fill=BG)
        k = 0.72
    else:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=s * 0.2, fill=BG)
        k = 1.0
    step = s / 8
    for i in range(1, 8):
        d.line([i * step, 0, i * step, s], fill=GRID, width=max(1, s // 256))
        d.line([0, i * step, s, i * step], fill=GRID, width=max(1, s // 256))
    if not maskable:
        mask = Image.new('L', (s, s), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=s * 0.2, fill=255)
        im.putalpha(mask)
        d = ImageDraw.Draw(im)
    c = s / 2
    P = lambda x, y: (c + x * s * k, c + y * s * k)
    w = round(s * 0.06 * k)
    arc = [P(-0.31 + 0.62 * i / 60, -0.12 - 0.10 * (1 - (2 * i / 60 - 1) ** 2)) for i in range(61)]
    d.line(arc, fill=WHITE, width=w, joint='curve')
    for p in (arc[0], arc[-1]):
        d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=WHITE)
    d.rounded_rectangle([P(-0.31, -0.03), P(0.31, 0.04)], radius=s * 0.012 * k, fill=TAPE)
    d.line([P(-0.31, 0.11), P(0.31, 0.11)], fill=WHITE, width=w)
    for p in (P(-0.31, 0.11), P(0.31, 0.11)):
        d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=WHITE)
    d.line([P(0, -0.36), P(0, -0.27)], fill=ARROW, width=round(w * 0.75))
    d.polygon([P(-0.06, -0.29), P(0.06, -0.29), P(0, -0.215)], fill=ARROW)
    return im.resize((size, size), Image.LANCZOS)


OUT.mkdir(exist_ok=True)
draw(512).save(OUT / 'icon-512.png')
draw(192).save(OUT / 'icon-192.png')
draw(512, maskable=True).save(OUT / 'icon-maskable-512.png')
im = draw(180)
bg = Image.new('RGBA', im.size, BG + (255,))
bg.alpha_composite(im)
bg.convert('RGB').save(OUT / 'apple-touch-icon.png')
