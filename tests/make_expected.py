import json
import pathlib

import numpy as np
from scipy.integrate import solve_bvp

OUT = pathlib.Path(__file__).resolve().parent / "expected.json"


def two_beams(EIA, EIB, k, L, kA, kB):
    h = L / 2

    def f(x, y):
        u = y[0] - y[4]
        return np.vstack([y[1], y[2], y[3], -k * u / EIA, y[5], y[6], y[7], k * u / EIB])

    def bc(ya, yb):
        return np.array([
            ya[1], ya[3], ya[5], ya[4],
            yb[2] - kA, yb[3], yb[6] + kB, yb[7],
        ])

    x = np.linspace(0, h, 2001)
    y = np.zeros((8, x.size))
    sol = solve_bvp(f, bc, x, y, tol=1e-10, max_nodes=200000)
    assert sol.success, sol.message
    return sol


def one_beam(EI, k, L, kappa):
    h = L / 2

    def f(x, y):
        return np.vstack([y[1], y[2], y[3], -k * y[0] / EI])

    def bc(ya, yb):
        return np.array([ya[1], ya[3], yb[2] - kappa, yb[3]])

    x = np.linspace(0, h, 2001)
    sol = solve_bvp(f, bc, x, np.zeros((4, x.size)), tol=1e-10, max_nodes=200000)
    assert sol.success, sol.message
    return sol


CASES = [
    {"name": "PC2+ABS3 L150", "EIA": 2400 * 30 * 2**3 / 12 / (1 - 0.37**2), "EIB": 2300 * 30 * 3**3 / 12 / (1 - 0.35**2), "k": 1.0 / 0.8 * 12, "L": 150, "kA": 8 * 0.3 / 150**2, "kB": 8 * 0.2 / 150**2},
    {"name": "短い L20", "EIA": 2400 * 30 * 2**3 / 12 / (1 - 0.37**2), "EIB": 2300 * 30 * 3**3 / 12 / (1 - 0.35**2), "k": 1.0 / 0.8 * 12, "L": 20, "kA": 8 * 0.05 / 20**2, "kB": 0.0},
    {"name": "厚板 L40", "EIA": 3300 * 50 * 5**3 / 12 / (1 - 0.37**2), "EIB": 1400 * 50 * 4**3 / 12 / (1 - 0.42**2), "k": 1.0 / 2.0 * 20, "L": 40, "kA": 8 * 0.1 / 40**2, "kB": 8 * 0.1 / 40**2},
    {"name": "中間 L60", "EIA": 2400 * 20 * 1.5**3 / 12 / (1 - 0.37**2), "EIB": 2400 * 20 * 1.5**3 / 12 / (1 - 0.37**2), "k": 1.0 / 1.2 * 10, "L": 60, "kA": 8 * 0.2 / 60**2, "kB": 8 * 0.1 / 60**2},
]


def curl_beams(EIA, EIB, k, L, a, kA, kB):
    """片端（x = L/2 − a 〜 L/2）だけ元の曲率を持つ 2 本の梁を、左端から右端へ積分する射撃法で解く（solve_bvp とは別の解き方）。
    各梁の状態は [w, θ, M, V]、w' = θ、θ' = M/EI + κ(x)、M' = V、V' = ∓k(wA − wB)。B は下の板で曲率は −κB。
    左端：A は M = V = 0（w・θ は未知）、B は w = θ = 0（2 枚まとめての並進・回転を止める）で M・V が未知。
    右端：A・B とも M = V = 0 の 4 つの条件で、4 つの未知を連立で決める（式は線形なので重ね合わせで解く）。
    EIB が無限大なら B は動かない地面として、自分の反りの形 wB0(x) = −κB(x − xj)²/2（x > xj）のまま固定し、
    A の w・θ の 2 つの未知を右端の M = V = 0 で決める（実装の「κ0 = κA + κB を剛体の相手に与える」前提を使わずに解く）。"""
    from scipy.integrate import solve_ivp
    rigid = not np.isfinite(EIB)
    h = L / 2
    xj = h - a

    def rhs(x, y, with_kappa):
        on = 1.0 if (with_kappa and x > xj) else 0.0
        wA, tA, MA, VA = y[0:4]
        if rigid:
            u = wA - (-kB * (x - xj) ** 2 / 2 if (with_kappa and x > xj) else 0.0)
            return [tA, MA / EIA + on * kA, VA, -k * u]
        wB, tB, MB, VB = y[4:8]
        u = wA - wB
        return [tA, MA / EIA + on * kA, VA, -k * u, tB, MB / EIB - on * kB, VB, k * u]

    def run(y0, with_kappa, xs=None):
        y = np.array(y0, dtype=float)
        segs = [(-h, xj), (xj, h)] if xj > -h else [(-h, h)]
        out = {}
        for x0, x1 in segs:
            te = None if xs is None else [x for x in xs if x0 <= x <= x1]
            sol = solve_ivp(lambda x, yy: rhs(x, yy, with_kappa and x0 >= xj - 1e-12), (x0, x1), y, method="DOP853", rtol=1e-13, atol=1e-16, dense_output=True)
            if te:
                for x in te:
                    out[x] = sol.sol(x)
            y = sol.y[:, -1]
        return y, out

    n = 4 if rigid else 8
    unk = [0, 1] if rigid else [0, 1, 6, 7]
    cond = [2, 3] if rigid else [2, 3, 6, 7]
    base_end, _ = run(np.zeros(n), True)
    Mx = np.zeros((len(cond), len(unk)))
    for jx, uix in enumerate(unk):
        e = np.zeros(n); e[uix] = 1.0
        end, _ = run(e, False)
        Mx[:, jx] = end[cond]
    coef = np.linalg.solve(Mx, -base_end[cond])
    y0 = np.zeros(n)
    for c, uix in zip(coef, unk):
        y0[uix] = c

    def u(xs):
        _, vals = run(y0, True, list(xs))
        return np.array([vals[x][0] - ((-kB * (x - xj) ** 2 / 2 if x > xj else 0.0) if rigid else vals[x][4]) for x in xs])
    return u


CURL = [
    {"name": "片端 PC2+ABS3 L150 a30", "EIA": CASES[0]["EIA"], "EIB": CASES[0]["EIB"], "k": CASES[0]["k"], "L": 150, "a": 30},
    {"name": "片端 PC2+ABS3 L150 a90", "EIA": CASES[0]["EIA"], "EIB": CASES[0]["EIB"], "k": CASES[0]["k"], "L": 150, "a": 90},
    {"name": "片端 短い L20 a5", "EIA": CASES[1]["EIA"], "EIB": CASES[1]["EIB"], "k": CASES[1]["k"], "L": 20, "a": 5},
    {"name": "片端 厚板 L40 a12", "EIA": CASES[2]["EIA"], "EIB": CASES[2]["EIB"], "k": CASES[2]["k"], "L": 40, "a": 12},
    {"name": "片端 中間 L60 a54", "EIA": CASES[3]["EIA"], "EIB": CASES[3]["EIB"], "k": CASES[3]["k"], "L": 60, "a": 54},
    {"name": "片端 短い反り L150 a8", "EIA": CASES[0]["EIA"], "EIB": CASES[0]["EIB"], "k": CASES[0]["k"], "L": 150, "a": 8},
    {"name": "片端 硬いテープ L100 a20", "EIA": CASES[0]["EIA"], "EIB": CASES[0]["EIB"], "k": 5 * 12, "L": 100, "a": 20},
    {"name": "片端 相手が剛体 L150 a40", "EIA": CASES[0]["EIA"], "EIB": float("inf"), "k": CASES[0]["k"], "L": 150, "a": 40},
]


def bolt_beams(EIA, EIB, k, L, x1, x2, xj, kA, kB, support):
    """片端（x = 0）をボルトで留め、x1〜x2 だけにテープがある 2 本の梁を、x = 0 から L へ積分する射撃法で解く。
    元の曲率は x > xj だけにある（弓なりは xj = 0）。各梁の状態は [w, θ, M, V]、w' = θ、θ' = M/EI + κ(x)、M' = V、
    V' = ∓k(wA − wB)（テープのある範囲だけ）。A は上の板で曲率 +κA、B は下の板で曲率 −κB。
    固定：x = 0 で A・B とも w = θ = 0、M・V の 4 つが未知。ピン：A は w = θ = 0（並進と回転を止める）・M = 0、
    B は w = 0・M = 0 で θB が未知、A・B の V も未知（3 つ）。右端は A・B とも M = V = 0（ピンでは 4 つのうち 1 つは
    全体の釣り合いで自動的に満たされるので、最小二乗で解いて残差が 0 であることを確かめる）。
    EIB が無限大なら B は動かず、ボルトで留めた自分の反りの形 wB(x) = −κB·(x − xj)²/2（x > xj）のまま。
    固定なら A の M・V、ピンなら A の θ・V が未知で、右端の A の M = V = 0 で決める。
    実装（開き u の 1 本の式、モーメントの和が 0 であることを使う）とは別に、2 本を別々に解く。"""
    from scipy.integrate import solve_ivp
    rigid = not np.isfinite(EIB)

    def kap(x, which):
        return (kA if which == 0 else kB) if x > xj else 0.0

    def wB0(x):
        return -kB * (x - xj) ** 2 / 2 if x > xj else 0.0

    def rhs(x, y, on_k, with_kappa):
        kk = k if on_k else 0.0
        wA, tA, MA, VA = y[0:4]
        ka = kap(x, 0) if with_kappa else 0.0
        if rigid:
            u = wA - (wB0(x) if with_kappa else 0.0)
            return [tA, MA / EIA + ka, VA, -kk * u]
        wB, tB, MB, VB = y[4:8]
        kb = kap(x, 1) if with_kappa else 0.0
        u = wA - wB
        return [tA, MA / EIA + ka, VA, -kk * u, tB, MB / EIB - kb, VB, kk * u]

    br = sorted(set([0.0, L, x1, x2] + ([xj] if 0 < xj < L else [])))

    def run(y0, with_kappa, xs=()):
        y = np.array(y0, dtype=float)
        vals = {}
        for a_, b_ in zip(br[:-1], br[1:]):
            mid = (a_ + b_) / 2
            on_k = x1 <= mid <= x2
            sol = solve_ivp(lambda x, yy: rhs(x, yy, on_k, with_kappa and mid > xj), (a_, b_), y, method="DOP853", rtol=1e-13, atol=1e-16, dense_output=True)
            for x in xs:
                if a_ <= x <= b_ and x not in vals:
                    vals[x] = sol.sol(x)
            y = sol.y[:, -1]
        return y, vals

    n = 4 if rigid else 8
    if rigid:
        unk = [2, 3] if support == "clamp" else [1, 3]
        cond = [2, 3]
    else:
        unk = [2, 3, 6, 7] if support == "clamp" else [3, 5, 7]
        cond = [2, 3, 6, 7]
    base_end, _ = run(np.zeros(n), True)
    Mx = np.zeros((len(cond), len(unk)))
    for jx, uix in enumerate(unk):
        e = np.zeros(n); e[uix] = 1.0
        end, _ = run(e, False)
        Mx[:, jx] = end[cond]
    coef, *_ = np.linalg.lstsq(Mx, -base_end[cond], rcond=None)
    resid = np.abs(Mx @ coef + base_end[cond]).max()
    assert resid < 1e-9 * max(1.0, np.abs(base_end[cond]).max()), resid
    y0 = np.zeros(n)
    for c, uix in zip(coef, unk):
        y0[uix] = c

    def u(xs):
        _, vals = run(y0, True, list(xs))
        return np.array([vals[x][0] - (wB0(x) if rigid else vals[x][4]) for x in xs])
    return u


def tint_from_end(uvec, x_end, x_far, n=20001):
    """端 x_end から内側へ、伸び u が最初に 0 以下になる所までの u の積分（端の引張の合計 ÷ k_s）。
    0 にならなければ x_far まで。細かい格子の台形則で、0 の所は前後の点の直線で補う。"""
    xs = np.linspace(x_end, x_far, n)
    u = np.asarray(uvec(xs), dtype=float)
    neg = np.nonzero(u <= 0)[0]
    if neg.size:
        i = neg[0]
        z = xs[i - 1] + (xs[i] - xs[i - 1]) * u[i - 1] / (u[i - 1] - u[i])
        xs = np.append(xs[:i], z); u = np.append(u[:i], 0.0)
    return float(abs(np.trapezoid(u, xs)))


def tint_positive(uvec, x1, x2, n=20001):
    """x1〜x2 の u の正の部分の積分（ボルトの形のテープの帯）。"""
    xs = np.linspace(x1, x2, n)
    u = np.asarray(uvec(xs), dtype=float)
    up = np.maximum(u, 0.0)
    return float(np.trapezoid(up, xs))


def point_cantilever(L, xc, xs):
    """x = 0 で固定（w = w' = 0）、x = L が自由端（M = V = 0）の片持ち梁（EI = 1）の x = xc に下向きの力 1 を掛けたときのたわみ。
    [0, xc] と [xc, L] を s ∈ [0, 1] に写した 2 本を 8 つの状態 [w, w', w'', w'''] で並べ、solve_bvp で解く。
    xc で w・w'・w'' が連続、せん断 w''' が 1 だけ跳ぶ（EI·w''' = −V）。公式を使わずに解く。"""
    l1, l2 = xc, L - xc

    def f(s, y):
        return np.vstack([y[1] * l1, y[2] * l1, y[3] * l1, 0 * s, y[5] * l2, y[6] * l2, y[7] * l2, 0 * s])

    def bc(ya, yb):
        return np.array([ya[0], ya[1], yb[0] - ya[4], yb[1] - ya[5], yb[2] - ya[6], ya[7] - yb[3] - 1.0, yb[6], yb[7]])

    s = np.linspace(0, 1, 41)
    sol = solve_bvp(f, bc, s, np.zeros((8, s.size)), tol=1e-12, max_nodes=100000)
    assert sol.success, sol.message
    out = []
    for x in xs:
        y = sol.sol(x / l1)[0] if x <= xc else sol.sol((x - xc) / l2)[4]
        out.append(float(y))
    return out


def point_press(c):
    """ボルトで固定した 2 枚を、テープの帯の中央を 1 点で押したときに、テープの内側・外側の縁の元の隙間を閉じるのに要る力。
    元の隙間は、ボルトの所で接線が平らな形 δ·g(x)（弓なり g = 4(x/L)²、片端 g = ((x − (L − a))/a)²、x > L − a）。
    押すのは部品 A で、B は動かない（A だけが曲がる）。閉じられる量 = P·w(x)/EI_A + P/(ℓ·b)·h/E_t。反りの合計 δ = 0.5 mm で要る力を出す。"""
    L, a = c["L"], c["a"]
    x2 = L - c["e"]; x1 = x2 - c["b"]; xc = (x1 + x2) / 2
    w = point_cantilever(L, xc, [x1, x2, xc])
    comp = 1 / c["EIA"]
    tape = c["h"] / c["Et"] / (c["ell"] * c["b"])

    def g(x):
        if a is None:
            return 4 * (x / L) ** 2
        return ((x - (L - a)) / a) ** 2 if x > L - a else 0.0
    per = [comp * w[0] + tape, comp * w[1] + tape]
    need = max(0.5 * g(x) / p for x, p in zip([x1, x2], per))
    return {"x1": x1, "x2": x2, "xc": xc, "w": w, "Preq": need}


E_PC = 2400 * 30 * 2**3 / 12 / (1 - 0.37**2)
E_ABS = 2300 * 30 * 3**3 / 12 / (1 - 0.35**2)
BOLT = [
    {"name": "ボルト 固定 弓なり 例", "EIA": E_PC, "EIB": E_ABS, "Et": 0.4, "h": 0.8, "ell": 30, "L": 150, "b": 12, "e": 0, "a": None, "support": "clamp"},
    {"name": "ボルト 固定 片端 a40", "EIA": E_PC, "EIB": E_ABS, "Et": 0.4, "h": 0.8, "ell": 30, "L": 150, "b": 12, "e": 0, "a": 40, "support": "clamp"},
    {"name": "ボルト 固定 端から 20", "EIA": E_PC, "EIB": E_ABS, "Et": 0.4, "h": 0.8, "ell": 25, "L": 120, "b": 19, "e": 20, "a": None, "support": "clamp"},
    {"name": "ボルト 固定 相手が剛体", "EIA": E_PC, "EIB": float("inf"), "Et": 0.4, "h": 0.8, "ell": 30, "L": 150, "b": 12, "e": 0, "a": None, "support": "clamp"},
    {"name": "ボルト 固定 柔らかいテープ", "EIA": E_PC, "EIB": E_ABS, "Et": 0.01, "h": 2.0, "ell": 30, "L": 80, "b": 6, "e": 0, "a": None, "support": "clamp"},
    {"name": "ボルト 固定 硬いテープ", "EIA": E_PC, "EIB": E_ABS, "Et": 5.0, "h": 0.4, "ell": 30, "L": 150, "b": 25, "e": 5, "a": None, "support": "clamp"},
    {"name": "ボルト ピン 弓なり 例", "EIA": E_PC, "EIB": E_ABS, "Et": 0.4, "h": 0.8, "ell": 30, "L": 150, "b": 12, "e": 0, "a": None, "support": "pin"},
    {"name": "ボルト ピン 片端 a60 端から 10", "EIA": E_PC, "EIB": E_ABS, "Et": 0.4, "h": 0.8, "ell": 30, "L": 150, "b": 19, "e": 10, "a": 60, "support": "pin"},
    {"name": "ボルト ピン 相手が剛体", "EIA": E_PC, "EIB": float("inf"), "Et": 0.4, "h": 0.8, "ell": 30, "L": 150, "b": 12, "e": 0, "a": None, "support": "pin"},
]


def main():
    out = {"two": [], "rigid": [], "curl": [], "bolt": [], "point": []}
    for c in [x for x in BOLT if x["support"] == "clamp"]:
        out["point"].append({**c, "EIB": None if not np.isfinite(c["EIB"]) else c["EIB"], "dsum": 0.5, **point_press(c)})
    for c in BOLT:
        L, a = c["L"], c["a"]
        xj = 0.0 if a is None else L - a
        span = L if a is None else a
        f = 8 if a is None else 2
        kA, kB = f * 0.3 / span ** 2, f * 0.2 / span ** 2
        k = c["Et"] / c["h"] * c["ell"]
        x2 = L - c["e"]; x1 = x2 - c["b"]
        u = bolt_beams(c["EIA"], c["EIB"], k, L, x1, x2, xj, kA, kB, c["support"])
        xs = sorted(set(np.linspace(x1, x2, 9).tolist() + np.linspace(0, x1, 5).tolist() + ([L] if c["e"] > 0 else [])))
        out["bolt"].append({**c, "EIB": None if not np.isfinite(c["EIB"]) else c["EIB"], "dA": 0.3, "dB": 0.2, "k": k, "x1": x1, "x2": x2, "x": xs, "u": u(xs).tolist(), "tint": tint_positive(u, x1, x2)})
    for c in CURL:
        kA, kB = 2 * 0.3 / c["a"] ** 2, 2 * 0.2 / c["a"] ** 2
        u = curl_beams(c["EIA"], c["EIB"], c["k"], c["L"], c["a"], kA, kB)
        xs = np.linspace(-c["L"] / 2, c["L"] / 2, 9)
        comp = 1 / c["EIA"] + (0 if not np.isfinite(c["EIB"]) else 1 / c["EIB"])
        beta = (c["k"] * comp / 4) ** 0.25
        out["curl"].append({**c, "EIB": None if not np.isfinite(c["EIB"]) else c["EIB"], "kappa": kA + kB, "betaL": beta * c["L"], "betaA": beta * c["a"], "x": xs.tolist(), "u": u(xs).tolist(), "tint": tint_from_end(u, c["L"] / 2, -c["L"] / 2)})
    for c in CASES:
        sol = two_beams(c["EIA"], c["EIB"], c["k"], c["L"], c["kA"], c["kB"])
        xs = np.linspace(0, c["L"] / 2, 6)
        u = sol.sol(xs)[0] - sol.sol(xs)[4]
        beta = (c["k"] * (1 / c["EIA"] + 1 / c["EIB"]) / 4) ** 0.25
        uu = lambda z: sol.sol(z)[0] - sol.sol(z)[4]
        out["two"].append({**c, "betaL": beta * c["L"], "x": xs.tolist(), "u": u.tolist(), "tint": tint_from_end(uu, c["L"] / 2, 0.0)})
    for c in CASES[:2]:
        sol = one_beam(c["EIA"], c["k"], c["L"], c["kA"] + c["kB"])
        xs = np.linspace(0, c["L"] / 2, 6)
        out["rigid"].append({"name": c["name"] + " 相手が剛体", "EIA": c["EIA"], "k": c["k"], "L": c["L"], "kappa": c["kA"] + c["kB"], "x": xs.tolist(), "u": sol.sol(xs)[0].tolist()})
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{OUT.name} を書き出した")
    for c in out["two"] + out["curl"]:
        print(c["name"], round(c["betaL"], 2), c["u"][-1])
    for c in out["bolt"]:
        print(c["name"], [round(v * 1000, 3) for v in c["u"]])


if __name__ == "__main__":
    main()
