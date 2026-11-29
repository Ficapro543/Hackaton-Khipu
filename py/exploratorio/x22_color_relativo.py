"""X22: color relativo ("tu blanco es mi marrón"). Pre-registro: exploratorio/README.md, Ronda 6.

La firma de color compara qué bloques comparten color, no qué color tienen: es invariante a renombrar colores.
"""
import json
import zlib
from collections import Counter
from itertools import combinations
from pathlib import Path

import numpy as np

from quipu_huanuco.cargar import cargar_ficha, modelo_rojas
from quipu_huanuco.firma_v3 import puntaje

RAIZ = Path(__file__).resolve().parents[1]
SAL = RAIZ / "exploratorio" / "x22_resultados"
FICHAS = ["QU0100#1", "QU0054#1", "QU0501#1", "QU0271#1", "QU0411#1", "QU0155#1", "QU0244#1"]
N_PERM = 2000
PARES = list(combinations(range(6), 2))


def bloques(d):
    out = []
    for k in "ABCD":
        a, z = d.pos[k]
        out.append(list(range(a - 1, z)))
    out += [[d.pos["S1"] - 1], [d.pos["S2"] - 1]]
    return out


def firma(colors, bl):
    dist = []
    for b in bl:
        cs = [colors[i] for i in b if colors[i]]
        if not cs:
            return None
        c = Counter(cs)
        dist.append({k: v / len(cs) for k, v in c.items()})
    return np.array([sum(min(dist[i].get(c, 0), dist[j].get(c, 0)) for c in dist[i]) for i, j in PARES])


def similitud(o, ref):
    return 1 - np.abs(o - ref).mean()


def evaluar(f, bl, ref, sem):
    o = firma(f.colors, bl)
    if o is None:
        return None
    s = similitud(o, ref)
    rng = np.random.default_rng(sem)
    cols = list(f.colors)
    ge = 0
    for _ in range(N_PERM):
        perm = [cols[i] for i in rng.permutation(len(cols))]
        on = firma(perm, bl)
        ge += on is not None and similitud(on, ref) >= s - 1e-12
    return dict(similitud=round(float(s), 4), p=(1 + ge) / (N_PERM + 1),
                solapamientos=[round(float(x), 3) for x in o])


def main():
    SAL.mkdir(exist_ok=True)
    r = modelo_rojas()
    _, dr = puntaje(r.values, r.group_sizes, W=[1.0], detalle=True)
    blr = bloques(dr)
    ref = firma(r.colors, blr)
    res = dict(modelo=dict(colores_por_bloque=[[r.colors[i] for i in b] for b in blr],
                           solapamientos=[round(float(x), 3) for x in ref]))
    res["control_QU1001"] = evaluar(r, blr, ref, [20261128, 22, zlib.crc32(b"QU1001")])
    res["control_pasa"] = bool(res["control_QU1001"]["p"] <= 0.05)
    res["fichas"] = {}
    for fid in FICHAS:
        q, ri = fid.split("#")
        f = cargar_ficha(q, int(ri))
        _, d = puntaje(f.values, f.group_sizes, W=[1.0], detalle=True)
        bl = bloques(d)
        out = evaluar(f, bl, ref, [20261128, 22, zlib.crc32(fid.encode())])
        res["fichas"][fid] = (out or {}) | dict(colores_por_bloque=[[f.colors[i] for i in b] for b in bl])
    (SAL / "resumen.json").write_text(json.dumps(res, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({k: v for k, v in res.items() if k != "fichas"}, indent=1, ensure_ascii=False))
    for k, v in res["fichas"].items():
        print(k, v.get("similitud"), v.get("p"), [Counter(c).most_common(2) for c in v["colores_por_bloque"]])


if __name__ == "__main__":
    main()
