"""Lista final: aplica la regla de adopción de X37 (Ronda 17 del README de experimentos) a los resultados de X31.

Regla (pre-registrada en 3f6afe6): la lista oficial es el orden de X31 (10 000 permutaciones, lectura "sin nudos = 0"),
excluyendo las fichas cuyo candidato tiene más de la mitad de sus cuerdas rotas (edición Large). Las posiciones del
candidato y el conteo de cuerdas rotas usan las mismas funciones que la evidencia oficial (x30_oficial_ceros.evidencia).
"""
import csv
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "exploratorio"))
import x30_oficial_ceros as x30  # noqa: E402  (aplica sin nudos = 0)
from x24_evidencia_final import cuerdas_rotas, rango  # noqa: E402

from quipu_huanuco.firma_v3 import puntaje  # noqa: E402


def posiciones(f, variante):
    """Igual que x30_oficial_ceros.evidencia: candidato de seis categorías o del embudo, según la lente."""
    _, d = puntaje(f.values, f.group_sizes, W=[1.0], detalle=True)
    if variante == "v3-forma" and d is not None:
        return sum((rango(*d.pos[k]) for k in "ABCD"), []) + [d.pos["S1"], d.pos["S2"]]
    det = x30.detalle_np(f, variante)
    pos = []
    if det:
        pos = rango(det["det_HA"], None) + rango(det["det_HB"], None)
        if det["det_S1"] != "":
            pos += [int(det["det_S1"]), int(det["det_S2"])]
    return pos


def main():
    variante = {x["ficha"]: x["variante"] for x in csv.DictReader(open(RAIZ / "exploratorio" / "x29_resultados" / "corpus.csv", encoding="utf-8"))}
    orden = list(csv.DictReader(open(RAIZ / "exploratorio" / "x31_resultados" / "orden.csv", encoding="utf-8")))
    orden.sort(key=lambda x: (float(x["p_10000"]), -float(x["forma"])))
    filas, lista = [], []
    for x in orden:
        q, r = x["ficha"].split("#")
        f = x30.cg.cargar_ficha(q, int(r))
        pos = posiciones(f, variante[x["ficha"]])
        au = cuerdas_rotas(q, int(r), pos) if pos else None
        rotas, n = (au["rotas"], au["cuerdas"]) if au else (0, 0)
        excluido = n > 0 and rotas / n > 0.5
        filas.append(dict(ficha=x["ficha"], procedencia=x["procedencia"], p_10000=float(x["p_10000"]),
                          lente=variante[x["ficha"]], rotas=rotas, cuerdas=n, excluido=excluido))
        if not excluido and len(lista) < 5:
            lista.append(x["ficha"])
        if len(lista) == 5 and len(filas) >= 12:
            break
    out = dict(lista_oficial=lista, filas=filas)
    (RAIZ / "exploratorio" / "lista_final.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
