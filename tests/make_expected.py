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


def main():
    out = {"two": [], "rigid": []}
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
    for c in out["two"]:
        print(c["name"], round(c["betaL"], 2), c["u"][-1])


if __name__ == "__main__":
    main()
