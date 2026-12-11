import math
from qcw_og import EN, K, SOFT, render

OUT = "og.png"
NAME = ["両面テープの", "反り許容計算"]
SUBTITLE = ["反った樹脂板を貼ったあと、", "テープの端に掛かる力から許容量を求める"]
CHIPS = [["3M GT7100", "弾性床上の梁"], ["剥離応力 / 伸び", "許容域の図"]]
FIG_W = 400
if EN:
    OUT = "og-en.png"
    NAME = ["Double-Sided", "Tape Warp", "Calculator"]
    SUBTITLE = ["Allowable warp of bonded plates,", "from the force at the tape edge"]
    CHIPS = [["3M GT7100", "Elastic foundation"], ["Peel stress / Strain", "Bondable range"]]


def figure(d, font):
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


render(OUT, NAME, SUBTITLE, CHIPS, figure)
