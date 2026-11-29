"""X25: v3-forma con ventana de magnitud (T entre 388 y 38 800). Pre-registro: README, Ronda 8."""
import csv
import json
from concurrent.futures import ProcessPoolExecutor
from math import comb
from pathlib import Path

from quipu_huanuco.cargar import cargar_ficha
from quipu_huanuco.firma_v3 import nulo_grupos, p_valor, puntaje

RAIZ = Path(__file__).resolve().parents[1]
SAL = RAIZ / "exploratorio" / "x25_resultados"
VENTANA = (388.0, 38800.0)
RESPUESTA = ["QU0271#1", "QU0485#1", "QU0155#1", "QU0501#1", "QU0411#1", "QU0054#1", "QU0100#1"]


def una(qr):
    q, r = qr
    f = cargar_ficha(q, r)
    obs, d = puntaje(f.values, f.group_sizes, W=[1.0], detalle=True, t_rango=VENTANA)
    if d is None:
        return dict(ficha=f.ficha_id, forma=0.0, p=1.0, total=None, sumas="")
    nu = nulo_grupos(f, 1000, W=[1.0], t_rango=VENTANA)
    return dict(ficha=f.ficha_id, forma=round(float(obs[0]), 5), p=float(p_valor(obs, nu)[0]),
                total=int(sum(d.sumas)), sumas=" / ".join(str(int(x)) for x in d.sumas))


def main():
    SAL.mkdir(exist_ok=True)
    ev = [x for x in csv.DictReader(open(RAIZ / "resultados_v2" / "fichas.csv", encoding="utf-8")) if x["evaluable"] == "True"]
    with ProcessPoolExecutor(12) as ex:
        filas = list(ex.map(una, [(x["quipu_id"], int(x["record_index"])) for x in ev], chunksize=4))
    con = [x for x in filas if x["forma"] > 0]
    n, k = len(con), sum(x["p"] <= 0.05 for x in con)
    top = sorted([x for x in con if x["p"] <= 0.05], key=lambda x: -x["forma"])
    res = dict(ventana=VENTANA, con_candidato=n, p_le_005=k, esperado=round(0.05 * n, 1),
               p_binomial=sum(comb(n, i) * 0.05 ** i * 0.95 ** (n - i) for i in range(k, n + 1)),
               con_p_le_005=top, respuesta={f: next(x for x in filas if x["ficha"] == f) for f in RESPUESTA})
    with open(SAL / "fichas.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(filas[0]))
        w.writeheader()
        w.writerows(sorted(filas, key=lambda x: (x["p"], -x["forma"])))
    (SAL / "resumen.json").write_text(json.dumps(res, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(res, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
