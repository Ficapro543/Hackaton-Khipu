"""X13: inyección y recuperación. Pre-registro en exploratorio/README.md.

Inserta un bloque sintético con la estructura del modelo (Rojas o Murra), escalado y con ruido, en fichas
reales, y mide qué fracción detecta (1) el embudo (E5, nulo de grupos) y (2) el alineamiento E6.
"""
import csv
import json
import zlib
from pathlib import Path

import numpy as np

from e5_no_paralelas import nulo as nulo_e5
from e5_no_paralelas import puntajes_np
from e6_alineamiento import evaluar as evaluar_e6
from e6_alineamiento import preparar_ref
from quipu_huanuco.cargar import Ficha, cargar_ficha, modelo_murra, modelo_rojas
from quipu_huanuco.firma_v2 import estructura, min_p_calibrado

RAIZ = Path(__file__).resolve().parents[1]
SAL = RAIZ / "exploratorio" / "x13_resultados"
SAL.mkdir(parents=True, exist_ok=True)
N_HUESPED, N_PERM = 60, 500
SIGMAS = [0.0, 0.10, 0.20, 0.30]


def p_embudo(f, semilla):
    est = estructura(f.group_sizes)
    if not est:
        return 1.0
    obs = puntajes_np(f.values[None, :], est)[:, 0]
    if not (obs > 0).any():
        return 1.0
    nu = nulo_e5(f, N_PERM, "grupos", np.random.default_rng(semilla))
    return float(min_p_calibrado(obs, nu)[0])


def inyectar(h, mod, sigma, rng):
    k = float(np.exp(rng.uniform(np.log(0.05), np.log(2.0))))
    eps = rng.uniform(-sigma, sigma, mod.n) if sigma > 0 else np.zeros(mod.n)
    vals = np.maximum(0, np.rint(mod.values * k * (1 + eps)))
    # frontera de grupo al azar del huésped (0 = al inicio, G = al final)
    G = len(h.group_sizes)
    g = int(rng.integers(0, G + 1))
    corte = int(np.sum(h.group_sizes[:g]))
    values = np.concatenate([h.values[:corte], vals, h.values[corte:]])
    status = h.status[:corte] + ["available"] * mod.n + h.status[corte:]
    colors = h.colors[:corte] + list(mod.colors) + h.colors[corte:]
    sizes = list(h.group_sizes[:g]) + list(mod.group_sizes) + list(h.group_sizes[g:])
    return Ficha(h.ficha_id + "+H", values, status, colors, sizes), k


def main():
    ev = [x for x in csv.DictReader(open(RAIZ / "resultados_v2" / "fichas.csv")) if x["evaluable"] == "True"]
    rng = np.random.default_rng(20261128)
    huespedes = [ev[i] for i in rng.choice(len(ev), N_HUESPED, replace=False)]
    codigos = {}
    rojas, murra = modelo_rojas(), modelo_murra()
    refs = {"rojas": preparar_ref(rojas, codigos)}
    filas = []
    for hi, x in enumerate(huespedes):
        h = cargar_ficha(x["quipu_id"], int(x["record_index"]))
        sem = zlib.crc32(h.ficha_id.encode())
        base_emb = p_embudo(h, [20261128, 13, sem, 0])
        base_e6 = evaluar_e6(h, refs, codigos, N_PERM, [20261128, 13, sem, 1])["rojas"][1]
        filas.append(dict(huesped=h.ficha_id, lectura="ninguna", sigma=None, k=None,
                          p_embudo=base_emb, p_e6=base_e6))
        for lectura, mod in (("rojas", rojas), ("murra", murra)):
            for si, sigma in enumerate(SIGMAS):
                r = np.random.default_rng([20261128, 13, sem, 2, si, lectura == "murra"])
                f, k = inyectar(h, mod, sigma, r)
                pe = p_embudo(f, [20261128, 13, sem, 3, si, lectura == "murra"])
                p6 = evaluar_e6(f, refs, codigos, N_PERM, [20261128, 13, sem, 4, si, lectura == "murra"])["rojas"][1]
                filas.append(dict(huesped=h.ficha_id, lectura=lectura, sigma=sigma, k=round(k, 3),
                                  p_embudo=pe, p_e6=p6))
        print(f"{hi + 1}/{N_HUESPED} {h.ficha_id}", flush=True)

    def tasa(sel, col):
        g = [f for f in filas if sel(f)]
        return dict(n=len(g), recuperacion=round(sum(f[col] <= 0.05 for f in g) / len(g), 3))

    res = dict(n_huespedes=N_HUESPED, n_perm=N_PERM,
               falsos_positivos=dict(embudo=tasa(lambda f: f["lectura"] == "ninguna", "p_embudo"),
                                     e6=tasa(lambda f: f["lectura"] == "ninguna", "p_e6")),
               recuperacion={f"{lec}@{s:.2f}": dict(
                   embudo=tasa(lambda f, lec=lec, s=s: f["lectura"] == lec and f["sigma"] == s, "p_embudo"),
                   e6=tasa(lambda f, lec=lec, s=s: f["lectura"] == lec and f["sigma"] == s, "p_e6"))
                   for lec in ("rojas", "murra") for s in SIGMAS})
    r10 = res["recuperacion"]["rojas@0.10"]["embudo"]["recuperacion"]
    res["veredicto_preregistrado"] = ("informativo" if r10 >= 0.8 else "no concluyente" if r10 < 0.5
                                      else "potencia parcial")
    with open(SAL / "inyecciones.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(filas[0]))
        w.writeheader()
        w.writerows(filas)
    (SAL / "resumen.json").write_text(json.dumps(res, indent=2, ensure_ascii=False))
    print(json.dumps(res, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
