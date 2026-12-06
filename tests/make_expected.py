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


def main():
    out = {"two": [], "rigid": [], "curl": []}
    for c in CURL:
        kA, kB = 2 * 0.3 / c["a"] ** 2, 2 * 0.2 / c["a"] ** 2
        u = curl_beams(c["EIA"], c["EIB"], c["k"], c["L"], c["a"], kA, kB)
        xs = np.linspace(-c["L"] / 2, c["L"] / 2, 9)
        comp = 1 / c["EIA"] + (0 if not np.isfinite(c["EIB"]) else 1 / c["EIB"])
        beta = (c["k"] * comp / 4) ** 0.25
        out["curl"].append({**c, "EIB": None if not np.isfinite(c["EIB"]) else c["EIB"], "kappa": kA + kB, "betaL": beta * c["L"], "betaA": beta * c["a"], "x": xs.tolist(), "u": u(xs).tolist()})
    for c in CASES:
        sol = two_beams(c["EIA"], c["EIB"], c["k"], c["L"], c["kA"], c["kB"])
        xs = np.linspace(0, c["L"] / 2, 6)
        u = sol.sol(xs)[0] - sol.sol(xs)[4]
        beta = (c["k"] * (1 / c["EIA"] + 1 / c["EIB"]) / 4) ** 0.25
        out["two"].append({**c, "betaL": beta * c["L"], "x": xs.tolist(), "u": u.tolist()})
    for c in CASES[:2]:
        sol = one_beam(c["EIA"], c["k"], c["L"], c["kA"] + c["kB"])
        xs = np.linspace(0, c["L"] / 2, 6)
        out["rigid"].append({"name": c["name"] + " 相手が剛体", "EIA": c["EIA"], "k": c["k"], "L": c["L"], "kappa": c["kA"] + c["kB"], "x": xs.tolist(), "u": sol.sol(xs)[0].tolist()})
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{OUT.name} を書き出した")
    for c in out["two"] + out["curl"]:
        print(c["name"], round(c["betaL"], 2), c["u"][-1])


if __name__ == "__main__":
    main()
