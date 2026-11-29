"""X26: ataques 'al revés' y 'corridas' de una propuesta pública sobre el detector integrado. Pre-registro: README, Ronda 9."""
import csv
import json
import sys
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "exploratorio"))
from x23_integrado import estadisticos, p_integrado  # noqa: E402

from quipu_huanuco.cargar import Ficha, cargar_ficha  # noqa: E402
from quipu_huanuco.firma_v2 import estructura, min_p_calibrado  # noqa: E402

SAL = RAIZ / "exploratorio" / "x26_resultados"
NUESTROS = ["QU0271", "QU0485", "QU0155", "QU0501", "QU0411", "QU0054", "QU0100", "QU0244"]
SUYOS = ["QU0479", "QU0007", "QU0465", "QU0128"]


def al_reves(f):
    return Ficha(f.ficha_id + "-rev", f.values[::-1].copy(), f.status[::-1], f.colors[::-1], list(f.group_sizes)[::-1])


def p_corridas(f, n, rng):
    est = estructura(list(f.group_sizes))
    obs = estadisticos(f.values, f.group_sizes, est)
    if not (obs > 0).any():
        return 1.0
    v = f.values
    cortes = [0] + [i for i in range(1, len(v)) if not (v[i] == v[i - 1])] + [len(v)]
    piezas = [np.arange(cortes[i], cortes[i + 1]) for i in range(len(cortes) - 1)]
    nulo = np.zeros((10, n))
    for j in range(n):
        idx = np.concatenate([piezas[k] for k in rng.permutation(len(piezas))])
        nulo[:, j] = estadisticos(v[idx], f.group_sizes, est)
    return float(min_p_calibrado(obs, nulo)[0])


def una(q):
    f = cargar_ficha(q, 1)
    s = zlib.crc32(q.encode())
    p0 = p_integrado(f, 500, np.random.default_rng([20261128, 26, s, 0]))[0]
    pr = p_integrado(al_reves(f), 500, np.random.default_rng([20261128, 26, s, 1]))[0]
    pc = p_corridas(f, 500, np.random.default_rng([20261128, 26, s, 2]))
    return dict(ficha=q, p_integrado=p0, p_al_reves=pr, p_corridas=pc,
                pasa_al_reves=pr <= 0.05, pasa_corridas=pc <= 0.05)


def main():
    SAL.mkdir(exist_ok=True)
    with ProcessPoolExecutor(12) as ex:
        filas = list(ex.map(una, NUESTROS + SUYOS))
    for x in filas:
        x["grupo"] = "nuestro" if x["ficha"] in NUESTROS else "una propuesta pública"
    with open(SAL / "ataques.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(filas[0]))
        w.writeheader()
        w.writerows(filas)
    for x in filas:
        print(x["grupo"], x["ficha"], round(x["p_integrado"], 3), round(x["p_al_reves"], 3), round(x["p_corridas"], 3))


if __name__ == "__main__":
    main()
