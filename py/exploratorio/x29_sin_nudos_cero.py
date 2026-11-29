"""X29 (antes X27; renumerado al juntar ramas): detector integrado con las cuerdas sin nudos como 0 (Rojas, Discord 28-nov). Pre-registro: README, Ronda 12."""
import csv
import json
import sys
import zlib
from concurrent.futures import ProcessPoolExecutor
from math import comb
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "exploratorio"))
import quipu_huanuco.cargar as cg  # noqa: E402

_orig = cg._ficha_desde_filas


def _con_ceros(ficha_id, filas, group_sizes=None):
    filas = [(0 if s == "no_knots" else v, "available" if s == "no_knots" else s, c, g) for v, s, c, g in filas]
    return _orig(ficha_id, filas, group_sizes)


cg._ficha_desde_filas = _con_ceros
from x23_integrado import p_integrado  # noqa: E402

SAL = RAIZ / "exploratorio" / "x29_resultados"
ACTUAL = ["QU0271#1", "QU0485#1", "QU0155#1", "QU0501#1", "QU0411#1"]


def una(qr):
    cg._ficha_desde_filas = _con_ceros
    f = cg.cargar_ficha(*qr)
    p, obs, v = p_integrado(f, 1000, np.random.default_rng([20261128, 23, zlib.crc32(f.ficha_id.encode())]))
    return dict(ficha=f.ficha_id, p=p, variante=v, forma=round(float(obs[9]), 5))


def main():
    SAL.mkdir(exist_ok=True)
    meta = {x["ficha"]: x for x in csv.DictReader(open(RAIZ / "resultados_v2" / "fichas.csv", encoding="utf-8"))}
    ev = [x for x in meta.values() if x["evaluable"] == "True"]
    with ProcessPoolExecutor(12) as ex:
        filas = list(ex.map(una, [(x["quipu_id"], int(x["record_index"])) for x in ev], chunksize=4))
    for x in filas:
        x["procedencia"] = meta[x["ficha"]]["procedencia"]
    filas.sort(key=lambda x: (x["p"], -x["forma"]))
    con = [x for x in filas if x["p"] < 1]
    n, k = len(con), sum(x["p"] <= 0.05 for x in con)
    res = dict(con_candidato=n, p_le_005=k, esperado=round(0.05 * n, 1),
               p_binomial=sum(comb(n, i) * 0.05 ** i * 0.95 ** (n - i) for i in range(k, n + 1)),
               top6=filas[:6], actual={f: next(x for x in filas if x["ficha"] == f) for f in ACTUAL})
    with open(SAL / "corpus.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(filas[0]))
        w.writeheader()
        w.writerows(filas)
    (SAL / "resumen.json").write_text(json.dumps(res, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({k_: v for k_, v in res.items() if k_ != "actual"}, ensure_ascii=False))
    for f, x in res["actual"].items():
        print(f, round(x["p"], 3), x["variante"])


if __name__ == "__main__":
    main()
