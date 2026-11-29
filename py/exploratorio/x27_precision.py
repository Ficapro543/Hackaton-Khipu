"""X27: precisión del orden del detector integrado (10 000 permutaciones). Pre-registro: README, Ronda 10."""
import csv
import json
import sys
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "exploratorio"))
from x23_integrado import p_integrado  # noqa: E402

from quipu_huanuco.cargar import cargar_ficha  # noqa: E402

SAL = RAIZ / "exploratorio" / "x27_resultados"


def una(fila):
    q, r = fila["ficha"].split("#")
    f = cargar_ficha(q, int(r))
    c = zlib.crc32(f.ficha_id.encode())
    p10k = p_integrado(f, 10_000, np.random.default_rng([20261128, 27, c]))[0]
    ps = [p_integrado(f, 1000, np.random.default_rng([20261128, 27, c, s]))[0] for s in range(10)]
    return dict(ficha=fila["ficha"], procedencia=fila["procedencia"], forma=float(fila["forma"]),
                p_x23=round(float(fila["p"]), 4), p_10000=round(p10k, 4),
                ee_mc=round(float(np.sqrt(p10k * (1 - p10k) / 10_000)), 4), ps=ps)


def main():
    SAL.mkdir(exist_ok=True)
    filas = [x for x in csv.DictReader(open(RAIZ / "exploratorio" / "x23_resultados" / "corpus.csv"))
             if float(x["p"]) <= 0.10]
    with ProcessPoolExecutor(12) as ex:
        res = list(ex.map(una, filas))
    res.sort(key=lambda x: (x["p_10000"], -x["forma"]))
    freq = {x["ficha"]: 0 for x in res}
    for s in range(10):
        for x in sorted(res, key=lambda x: (x["ps"][s], -x["forma"]))[:5]:
            freq[x["ficha"]] += 1
    for x in res:
        x["veces_top5_de_10"] = freq[x["ficha"]]
        x["p_semillas_media"] = round(float(np.mean(x.pop("ps"))), 4)
    top_x23 = [x["ficha"] for x in sorted(res, key=lambda x: x["p_x23"])[:5]]
    top_10k = [x["ficha"] for x in res[:5]]
    out = dict(top5_x23=top_x23, top5_10000=top_10k, cambia=set(top_x23) != set(top_10k),
               p_le_005_10000=sum(x["p_10000"] <= 0.05 for x in res), fichas=res)
    with open(SAL / "orden.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(res[0]))
        w.writeheader()
        w.writerows(res)
    (SAL / "resumen.json").write_text(json.dumps(out, indent=2, ensure_ascii=False))
    print(json.dumps({k: v for k, v in out.items() if k != "fichas"}, indent=2, ensure_ascii=False))
    for x in res:
        print(x["ficha"], x["p_x23"], x["p_10000"], x["ee_mc"], x["veces_top5_de_10"])


if __name__ == "__main__":
    main()
