"""X31: X27 (10 000 permutaciones y 10 semillas) con la lectura oficial "sin nudos = 0". Pre-registro: README, Ronda 14."""
import csv
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "exploratorio"))
import x30_oficial_ceros  # noqa: E402,F401  (aplica sin nudos = 0, también en cada proceso hijo)
import x27_precision as x27  # noqa: E402

SAL = RAIZ / "exploratorio" / "x31_resultados"


def main():
    SAL.mkdir(exist_ok=True)
    filas = [x for x in csv.DictReader(open(RAIZ / "exploratorio" / "x29_resultados" / "corpus.csv", encoding="utf-8"))
             if float(x["p"]) <= 0.10]
    with ProcessPoolExecutor(12) as ex:
        res = list(ex.map(x27.una, filas))
    res.sort(key=lambda x: (x["p_10000"], -x["forma"]))
    freq = {x["ficha"]: 0 for x in res}
    for s in range(10):
        for x in sorted(res, key=lambda x: (x["ps"][s], -x["forma"]))[:5]:
            freq[x["ficha"]] += 1
    for x in res:
        x["veces_top5_de_10"] = freq[x["ficha"]]
        x["p_semillas_media"] = round(float(np.mean(x.pop("ps"))), 4)
    top_1k = [x["ficha"] for x in sorted(res, key=lambda x: (x["p_x23"], -x["forma"]))[:5]]
    out = dict(top5_1000=top_1k, top5_10000=[x["ficha"] for x in res[:5]],
               cambia=set(top_1k) != {x["ficha"] for x in res[:5]},
               p_le_005_10000=sum(x["p_10000"] <= 0.05 for x in res), fichas=res)
    with open(SAL / "orden.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(res[0]))
        w.writeheader()
        w.writerows(res)
    (SAL / "resumen.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    for x in res:
        print(x["ficha"], x["p_x23"], x["p_10000"], x["ee_mc"], x["veces_top5_de_10"])
    print(json.dumps({k: v for k, v in out.items() if k != "fichas"}, ensure_ascii=False))


if __name__ == "__main__":
    main()
