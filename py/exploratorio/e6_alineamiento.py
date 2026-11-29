"""E6: alineamiento local (Smith-Waterman) de QU1001 contra cada ficha, con valor, posición y color.

Pre-registro en exploratorio/README.md. Vectorizado sobre permutaciones: la DP recorre referencia × objetivo y
cada celda opera sobre un vector de P alineamientos (observado + nulos).
"""
import argparse
import csv
import json
import zlib
from math import comb
from pathlib import Path

import numpy as np

from quipu_huanuco.cargar import cargar_ficha, modelo_murra, modelo_rojas

RAIZ = Path(__file__).resolve().parents[1]
SAL = RAIZ / "exploratorio" / "e6_resultados"
SAL.mkdir(parents=True, exist_ok=True)
GAP, B_B, B_C, C_EQ, C_NE = 1.0, 1.0, -3.0, 0.5, -0.25
TOP5 = ["QU0485#1", "QU0392#1", "QU0431#1", "QU0501#1", "QU0231#1"]


def rangos(v):
    """Rango percentil (0..1) de cada valor dentro de la ficha; NaN se conserva."""
    r = np.full(len(v), np.nan)
    ok = ~np.isnan(v)
    if ok.sum() == 1:
        r[ok] = 0.5
    elif ok.sum() > 1:
        x = v[ok]
        orden = np.argsort(np.argsort(x, kind="stable"), kind="stable").astype(float)
        # empates: promedio de rangos
        for u in np.unique(x):
            m = x == u
            orden[m] = orden[m].mean()
        r[ok] = orden / (ok.sum() - 1)
    return r


def tokens(f, codigos):
    """(es_frontera[m], indice_cuerda[m] (-1 en frontera))."""
    fr, idx, k = [], [], 0
    for g, s in enumerate(f.group_sizes):
        if g > 0:
            fr.append(True)
            idx.append(-1)
        for _ in range(s):
            fr.append(False)
            idx.append(k)
            k += 1
    return np.array(fr), np.array(idx)


def color_ids(colors, codigos):
    return np.array([codigos.setdefault(c, len(codigos)) if c else -1 for c in colors])


def sw_lote(ref, R, C, fr_t):
    """Smith-Waterman local. ref = (fr_r[k], r_r[k], c_r[k]); R, C = (P, m) objetivo (NaN/-1 en fronteras).
    Devuelve el puntaje máximo por fila (P,)."""
    fr_r, r_r, c_r = ref
    P, m = R.shape
    H_prev = np.zeros((P, m + 1))
    best = np.zeros(P)
    for i in range(len(fr_r)):
        H = np.zeros((P, m + 1))
        if fr_r[i]:
            s_row = np.where(fr_t, B_B, B_C) if fr_t.ndim == 2 else np.where(fr_t, B_B, B_C)[None, :].repeat(P, 0)
        else:
            dv = np.abs(R - r_r[i])
            sv = np.where(np.isnan(dv), 0.0, np.maximum(-2.0, 1 - 4 * dv))
            if c_r[i] < 0:
                sc = np.zeros_like(sv)
            else:
                sc = np.where(C < 0, 0.0, np.where(C == c_r[i], C_EQ, C_NE))
            s_row = np.where(fr_t if fr_t.ndim == 2 else fr_t[None, :], B_C, sv + sc)
        diag = H_prev[:, :-1] + s_row
        up = H_prev[:, 1:] - GAP
        base = np.maximum(0.0, np.maximum(diag, up))
        # H[:, j] = max(base_j, H[:, j-1] - GAP), secuencial en j
        for j in range(m):
            H[:, j + 1] = np.maximum(base[:, j], H[:, j] - GAP)
        best = np.maximum(best, H.max(1))
        H_prev = H
    return best


def preparar_ref(f, codigos):
    fr, idx = tokens(f, codigos)
    r = rangos(f.values)
    c = color_ids(f.colors, codigos)
    return fr, np.where(idx >= 0, r[np.maximum(idx, 0)], np.nan), np.where(idx >= 0, c[np.maximum(idx, 0)], -1)


def evaluar_grupos(f, refs, codigos, n_perm, semilla):
    """E6b: nulo de grupos (permuta grupos enteros con su orden interno; las fronteras se mueven)."""
    r = rangos(f.values)
    c = color_ids(f.colors, codigos)
    sizes = list(f.group_sizes)
    ini = np.concatenate([[0], np.cumsum(sizes)])
    rng = np.random.default_rng(semilla)
    m = f.n + len(sizes) - 1
    FR = np.zeros((n_perm + 1, m), bool)
    R = np.full((n_perm + 1, m), np.nan)
    C = np.full((n_perm + 1, m), -1)
    for k in range(n_perm + 1):
        orden = np.arange(len(sizes)) if k == 0 else rng.permutation(len(sizes))
        j = 0
        for t, g in enumerate(orden):
            if t > 0:
                FR[k, j] = True
                j += 1
            for i in range(ini[g], ini[g + 1]):
                R[k, j], C[k, j] = r[i], c[i]
                j += 1
    out = {}
    for nombre, ref in refs.items():
        s = sw_lote(ref, R, C, FR)
        out[nombre] = (float(s[0]), float((1 + (s[1:] >= s[0] - 1e-9).sum()) / (n_perm + 1)))
    return out


def evaluar(f, refs, codigos, n_perm, semilla):
    fr_t, idx = tokens(f, codigos)
    r = rangos(f.values)
    c = color_ids(f.colors, codigos)
    rng = np.random.default_rng(semilla)
    perms = np.vstack([np.arange(f.n)] + [rng.permutation(f.n) for _ in range(n_perm)])
    R = np.full((n_perm + 1, len(fr_t)), np.nan)
    C = np.full((n_perm + 1, len(fr_t)), -1)
    pos = np.where(~fr_t)[0]
    R[:, pos] = r[perms]
    C[:, pos] = c[perms]
    out = {}
    for nombre, ref in refs.items():
        s = sw_lote(ref, R, C, fr_t)
        out[nombre] = (float(s[0]), float((1 + (s[1:] >= s[0] - 1e-9).sum()) / (n_perm + 1)))
    return out


def bh(p):
    p = np.asarray(p)
    o = np.argsort(p)
    q = p[o] * len(p) / np.arange(1, len(p) + 1)
    q = np.minimum.accumulate(q[::-1])[::-1]
    out = np.empty_like(q)
    out[o] = np.minimum(q, 1)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n-perm", type=int, default=1000)
    a = ap.parse_args()
    codigos = {}
    rojas, murra = modelo_rojas(), modelo_murra()
    refs = {"rojas": preparar_ref(rojas, codigos), "murra": preparar_ref(murra, codigos)}
    auto = {k: float(sw_lote(v, v[1][None, :], v[2][None, :], v[0])[0]) for k, v in refs.items()}

    # control pre-registrado: el modelo como ficha
    ctrl = evaluar(rojas, refs, codigos, a.n_perm, [20261128, 6, zlib.crc32(b"QU1001-Rojas")])
    print("control Rojas como ficha:", ctrl, "autopuntaje:", auto)

    filas = []
    for x in csv.DictReader(open(RAIZ / "resultados_v2" / "fichas.csv")):
        if x["evaluable"] != "True":
            continue
        f = cargar_ficha(x["quipu_id"], int(x["record_index"]))
        e = evaluar(f, refs, codigos, a.n_perm, [20261128, 6, zlib.crc32(f.ficha_id.encode())])
        filas.append(dict(ficha=f.ficha_id, procedencia=x["procedencia"], n_cuerdas=f.n,
                          score_rojas=round(e["rojas"][0], 3), pct_rojas=round(100 * e["rojas"][0] / auto["rojas"], 1),
                          p_rojas=e["rojas"][1], score_murra=round(e["murra"][0], 3),
                          pct_murra=round(100 * e["murra"][0] / auto["murra"], 1), p_murra=e["murra"][1],
                          pasa_v2=x["pasa_alguna"] == "True"))
    q = bh([f["p_rojas"] for f in filas])
    for f, qi in zip(filas, q):
        f["q_rojas"] = round(float(qi), 4)
    filas.sort(key=lambda f: (f["p_rojas"], -f["score_rojas"]))
    N = len(filas)

    # (a) exceso a nivel corpus
    k = sum(f["p_rojas"] <= 0.05 for f in filas)
    p_a = sum(comb(N, i) * 0.05 ** i * 0.95 ** (N - i) for i in range(k, N + 1))
    km = sum(f["p_murra"] <= 0.05 for f in filas)
    p_am = sum(comb(N, i) * 0.05 ** i * 0.95 ** (N - i) for i in range(km, N + 1))
    # (b)
    e4b = {r["ficha"] for r in csv.DictReader(open(RAIZ / "exploratorio" / "e4b_resultados" / "lista.csv"))}
    def hiper(kk, K, n=30):
        return sum(comb(K, i) * comb(N - K, n - i) for i in range(kk, min(K, n) + 1)) / comb(N, n)
    top30 = filas[:30]
    K_e, k_e = sum(f["ficha"] in e4b for f in filas), sum(f["ficha"] in e4b for f in top30)
    K_v, k_v = sum(f["pasa_v2"] for f in filas), sum(f["pasa_v2"] for f in top30)
    # (c)
    pos = {f["ficha"]: i + 1 for i, f in enumerate(filas)}
    pct = np.array([(pos[t] - 0.5) / N for t in TOP5])
    rng = np.random.default_rng(20261128)
    sims = np.array([(rng.choice(N, 5, replace=False) + 0.5).mean() / N for _ in range(10_000)])
    p_c = float((1 + (sims <= pct.mean()).sum()) / 10_001)
    # acuerdo Rojas-Murra
    pr = np.array([f["p_rojas"] for f in filas])
    pm = np.array([f["p_murra"] for f in filas])
    rr = np.argsort(np.argsort(pr))
    rm = np.argsort(np.argsort(pm))
    spearman = float(np.corrcoef(rr, rm)[0, 1])

    res = dict(control_rojas_como_ficha=dict(score=ctrl["rojas"][0], p=ctrl["rojas"][1],
                                             pasa=ctrl["rojas"][1] <= 0.05),
               autopuntaje=auto, fichas=N,
               a_exceso=dict(rojas=dict(p_le_005=k, esperado=round(0.05 * N, 1), p_binomial=round(p_a, 4)),
                             murra=dict(p_le_005=km, esperado=round(0.05 * N, 1), p_binomial=round(p_am, 4))),
               b_top30=dict(e4b=dict(k=k_e, K=K_e, esperado=round(30 * K_e / N, 2), p=round(hiper(k_e, K_e), 4)),
                            v2=dict(k=k_v, K=K_v, esperado=round(30 * K_v / N, 2), p=round(hiper(k_v, K_v), 4))),
               c_embudo=dict(puestos={t: pos[t] for t in TOP5}, percentil_medio=round(float(pct.mean()), 3),
                             p=round(p_c, 4)),
               q_min=min(f["q_rojas"] for f in filas),
               spearman_rojas_murra=round(spearman, 3),
               corrobora=bool(hiper(k_e, K_e) <= 0.05 or p_c <= 0.05),
               top15=filas[:15])
    with open(SAL / "ranking.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(filas[0]))
        w.writeheader()
        w.writerows(filas)
    (SAL / "resumen.json").write_text(json.dumps(res, indent=2, ensure_ascii=False))
    print(json.dumps({k: v for k, v in res.items() if k != "top15"}, indent=2, ensure_ascii=False))
    for f in filas[:15]:
        print(f["ficha"], f["procedencia"], f["n_cuerdas"], f["pct_rojas"], round(f["p_rojas"], 4),
              f["pct_murra"], round(f["p_murra"], 4), f["q_rojas"])


if __name__ == "__main__":
    main()
