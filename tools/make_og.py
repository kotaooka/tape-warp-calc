import math, pathlib, sys
from PIL import Image, ImageDraw, ImageFont

# ---- ツールごとに変えるところ ----
OUT = "og.png"
NAME = ["両面テープの", "反り許容計算"]
SUBTITLE = ["反った樹脂板を貼ったあと、", "テープの端に掛かる力から許容量を求める"]
CHIPS = [["3M GT7100", "弾性床上の梁"], ["剥離応力 / 伸び", "許容域の図"]]
FIG_W = 400
EN = "--en" in sys.argv
if EN:
    sys.argv.remove("--en")
    OUT = "og-en.png"
    NAME = ["Double-Sided", "Tape Warp", "Calculator"]
    SUBTITLE = ["Allowable warp of bonded plates,", "from the force at the tape edge"]
    CHIPS = [["3M GT7100", "Elastic foundation"], ["Peel stress / Strain", "Bondable range"]]


def figure(d, font):
    # 横から見た図：離したあと、上の板の両端が反りに戻ろうとして持ち上がり、端のテープが引き伸ばされる
    x0, x1, base = 10, FIG_W - 10, 250
    n = 80
    xs = [x0 + (x1 - x0) * i / n for i in range(n + 1)]
    def lift(x):
        r = abs(x - (x0 + x1) / 2) / ((x1 - x0) / 2)
        return 46 * max(0.0, (r - 0.62) / 0.38) ** 2.2
    tb, tt = base, base - 22
    for i in range(n):
        xa, xb = xs[i], xs[i + 1]
        la, lb = lift(xa), lift(xb)
        hot = max(la, lb) > 6
        col = (240, 122, 112, 235) if hot else (156, 196, 234, 200)
        d.polygon([(xa * K, (tt - la) * K), (xb * K, (tt - lb) * K), (xb * K, tb * K), (xa * K, tb * K)], fill=col)
    top = [(x * K, (tt - lift(x)) * K) for x in xs]
    d.polygon(top + [(x * K, (tt - lift(x) - 24) * K) for x in reversed(xs)], fill=(255, 255, 255))
    d.rectangle([x0 * K, tb * K, x1 * K, (tb + 30) * K], fill=(214, 226, 240))
    for x in (x0 + 6, x1 - 6):
        d.line([(x * K, (tt - 92) * K), (x * K, (tt - 62) * K)], fill=(243, 176, 76), width=4 * K)
        d.polygon([((x - 9) * K, (tt - 92) * K), ((x + 9) * K, (tt - 92) * K), (x * K, (tt - 106) * K)], fill=(243, 176, 76))
    lf = font("Regular", 20)
    d.text(((x0 + x1) / 2 * K, (tb + 58) * K), "Tape edge stretches" if EN else "端のテープが伸びる", font=lf, fill=SOFT, anchor="mm")


# ---- ここから下は QC Workbench の og 画像で共通（qc-workbench-new-tool の references/images.md） ----
REPO = pathlib.Path(__file__).resolve().parent.parent
FONT_DIRS = [pathlib.Path(sys.argv[1])] if len(sys.argv) > 1 else [pathlib.Path("C:/Windows/Fonts"), pathlib.Path.home() / ".fonts"]
FONT_FILES = {"Regular": ["BIZUDPGothic-Regular.ttf", "BIZ-UDGothicR.ttc"], "Bold": ["BIZUDPGothic-Bold.ttf", "BIZ-UDGothicB.ttc"]}
TOP, BOTTOM = (29, 92, 150), (26, 83, 136)
SOFT = (222, 232, 244)
K = 2
MARGIN, GAP = 72, 48


def font(weight, size):
    for d in FONT_DIRS:
        for name in FONT_FILES[weight]:
            path = d / name
            if not path.exists():
                continue
            for index in range(4):
                try:
                    f = ImageFont.truetype(str(path), size * K, index=index)
                except OSError:
                    break
                if f.getname()[0] == "BIZ UDPGothic":
                    return f
    sys.exit(f"BIZ UDPGothic（{weight}）が見つからない。フォントのフォルダを引数で指定する")


def main():
    W, H = 1200 * K, 630 * K
    im = Image.new("RGB", (W, H))
    g = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H
        g.line([(0, y), (W, y)], fill=tuple(round(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3)))

    left = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(left)
    d.text((0, 0), "QC Workbench", font=font("Regular", 28), fill=SOFT)
    y = 44
    for line in NAME:
        d.text((-2 * K, y * K), line, font=font("Bold", 66), fill=(255, 255, 255))
        y += 80
    y += 16
    for line in SUBTITLE:
        d.text((0, y * K), line, font=font("Regular", 27), fill=SOFT)
        y += 42
    y += 26
    pf = font("Regular", 22)
    for row in CHIPS:
        x = 0
        for name in row:
            w = d.textlength(name, font=pf) + 40 * K
            d.rounded_rectangle([x, y * K, x + w, (y + 46) * K], radius=23 * K, fill=(255, 255, 255, 28), outline=(255, 255, 255, 110), width=2 * K)
            d.text((x + 20 * K, (y + 9) * K), name, font=pf, fill=(255, 255, 255))
            x += w + 12 * K
        y += 56

    right = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    figure(ImageDraw.Draw(right), font)

    lb, rb = left.getbbox(), right.getbbox()
    M = MARGIN * K
    lx, ly = M - lb[0], (H - (lb[3] - lb[1])) // 2 - lb[1]
    rx, ry = W - M - rb[2], (H - (rb[3] - rb[1])) // 2 - rb[1]
    assert lb[2] + lx + GAP * K <= rb[0] + rx, "左の文字と右の図が近すぎる"
    assert ly + lb[1] >= M // 2, "上下の余白が狭すぎる"
    im.paste(left, (lx, ly), left)
    im.paste(right, (rx, ry), right)
    im.resize((1200, 630), Image.LANCZOS).save(REPO / OUT, optimize=True)
    print(f"{OUT} を書き出した")


if __name__ == "__main__":
    main()
