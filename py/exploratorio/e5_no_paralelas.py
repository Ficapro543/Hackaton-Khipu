"""E5: grilla v2 restringida a mitades NO paralelas, con la restricción aplicada también en el nulo.

Uso: uv run python exploratorio/e5_no_paralelas.py [--nulo cuerdas|grupos] [--n-perm N]
"""
import argparse
import csv
import json
import zlib
from pathlib import Path

import numpy as np

from quipu_huanuco.cargar import cargar_ficha
from quipu_huanuco.firma_v2 import (TOLS, VARIANTES, _mitad, _rel, estructura, min_p_calibrado,
                                    p_variantes, vi)

RAIZ = Path(__file__).resolve().parents[1]
ETQ = [f"{n}@{t:.2f}" for n, t in VARIANTES]


def no_paralelo(HA, HB):
    """(P,) True si las mitades NO son paralelas (mismo largo y similitud ≥ 0.8 → paralelo)."""
    m = min(HA.shape[1], HB.shape[1])
    a, b = HA[:, :m], HB[:, :m]
    den = (a + b).sum(1)
    with np.errstate(invalid="ignore", divide="ignore"):
        sim = np.where(den > 0, 1 - np.abs(a - b).sum(1) / den, 1.0)
    if HA.shape[1] != HB.shape[1]:
        return np.ones(HA.shape[0], bool)
    return ~(sim >= 0.8)


def puntajes_np(V, est):
    P = V.shape[0]
    out = np.zeros((len(VARIANTES), P))
    with np.errstate(invalid="ignore"):
        for par, tots in est:
            HA, HB = V[:, par.a0:par.a1], V[:, par.b0:par.b1]
            cA, sA, mA, vA = _mitad(HA)
            cB, sB, mB, vB = _mitad(HB)
            npar = no_paralelo(HA, HB)
            d3 = _rel(sA, sB)
            ok3 = cA & cB & vA & vB & npar
            for t in TOLS:
                v = vi("N3", t)
                out[v] = np.maximum(out[v], np.where(ok3 & (d3 <= t), 1 - d3, 0.0))
            for tot in tots:
                S1, S2 = V[:, tot.s1], V[:, tot.s2]
                comp = cA & cB & ~np.isnan(S1) & ~np.isnan(S2)
                d, e = _rel(sA + S1, sB + S2), _rel(S1, S2)
                ok = comp & (mA > S1) & (mB > S2) & npar
                sc = 1 - (d + e) / 2
                for t in TOLS:
                    val = np.where(ok & (d <= t) & (e <= t), sc, 0.0)
                    out[vi("N2", t)] = np.maximum(out[vi("N2", t)], val)
                    if tot.n1:
                        out[vi("N1", t)] = np.maximum(out[vi("N1", t)], val)
    return out


def nulo(f, n_perm, tipo, rng):
    if tipo == "cuerdas":
        est = estructura(f.group_sizes)
        out = np.zeros((len(VARIANTES), n_perm))
        if not est:
            return out
        for i in range(0, n_perm, 500):
            P = min(500, n_perm - i)
            idx = np.argsort(rng.random((P, f.n)), axis=1)
            out[:, i:i + P] = puntajes_np(f.values[idx], est)
        return out
    sizes = np.array(f.group_sizes)
    ini = np.concatenate([[0], np.cumsum(sizes)])
    bloques = [np.arange(ini[g], ini[g + 1]) for g in range(len(sizes))]
    out, cache = np.zeros((len(VARIANTES), n_perm)), {}
    for j in range(n_perm):
        orden = rng.permutation(len(sizes))
        gs = tuple(int(sizes[g]) for g in orden)
        if gs not in cache:
            cache[gs] = estructura(list(gs))
        if cache[gs]:
            idx = np.concatenate([bloques[g] for g in orden])
            out[:, j] = puntajes_np(f.values[idx][None, :], cache[gs])[:, 0]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--nulo", choices=["cuerdas", "grupos"], default="cuerdas")
    ap.add_argument("--n-perm", type=int, default=10000)
    a = ap.parse_args()
    sal = RAIZ / "exploratorio" / "e5_resultados"
    sal.mkdir(parents=True, exist_ok=True)
    ev = [x for x in csv.DictReader(open(RAIZ / "resultados_v2" / "fichas.csv")) if x["evaluable"] == "True"]
    X_obs, X_nulo, filas = np.zeros(len(VARIANTES)), np.zeros((len(VARIANTES), a.n_perm)), []
    for x in ev:
        f = cargar_ficha(x["quipu_id"], int(x["record_index"]))
        est = estructura(f.group_sizes)
        obs = puntajes_np(f.values[None, :], est)[:, 0] if est else np.zeros(len(VARIANTES))
        rng = np.random.default_rng([20261128, 5, zlib.crc32(f.ficha_id.encode())])
        nu = nulo(f, a.n_perm, a.nulo, rng)
        X_obs += obs > 0
        X_nulo += nu > 0
        if (obs > 0).any():
            p, v = min_p_calibrado(obs, nu)
            filas.append(dict(ficha=f.ficha_id, procedencia=x["procedencia"], variante=ETQ[v], p_ficha=p,
                              puntaje=float(obs[v])))
    pg, vg = min_p_calibrado(X_obs, X_nulo, positivo=False)
    pv = p_variantes(X_obs, X_nulo, positivo=False)
    res = dict(nulo=a.nulo, n_perm=a.n_perm, p_global=pg, variante_global=ETQ[vg],
               por_variante={e: dict(X=int(X_obs[v]), esperado=round(float(X_nulo[v].mean()), 2),
                                     p=round(float(pv[v]), 4)) for v, e in enumerate(ETQ)},
               fichas_que_pasan=len(filas))
    filas.sort(key=lambda r: (r["p_ficha"], -r["puntaje"]))
    with open(sal / f"fichas_{a.nulo}.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(filas[0]))
        w.writeheader()
        w.writerows(filas)
    (sal / f"resumen_{a.nulo}.json").write_text(json.dumps(res, indent=2, ensure_ascii=False))
    print(json.dumps(res, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
