"""X23: detector integrado (embudo + v3-forma) con un solo nulo de grupos. Pre-registro: README, Ronda 7.

Uso:
  python exploratorio/x23_integrado.py validar [--procesos 6]   # plantados exactos (X13), alterados (A3) y sin plantar
  python exploratorio/x23_integrado.py corpus [--procesos 6]
"""
import argparse
import csv
import json
import sys
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "exploratorio"))
from e5_no_paralelas import puntajes_np  # noqa: E402
from x13_inyeccion import inyectar  # noqa: E402

from quipu_huanuco.cargar import Ficha, cargar_ficha, modelo_murra, modelo_rojas  # noqa: E402
from quipu_huanuco.firma_v2 import VARIANTES, estructura, min_p_calibrado  # noqa: E402
from quipu_huanuco.firma_v3 import puntaje  # noqa: E402

SAL = RAIZ / "exploratorio" / "x23_resultados"
ETQ = [f"{n}@{t:.2f}" for n, t in VARIANTES] + ["v3-forma"]
SIGMAS = [0.0, 0.10, 0.20, 0.30]
SIGMAS_A3 = [0.0, 0.10, 0.20]
CAT = [(0, 2), (2, 6), (6, 12), (12, 21)]      # A3: categorías 1-2, 3-6, 7-12, 13-21
TOT = (24, 25)


def estadisticos(values, sizes, est):
    obs = np.zeros(10)
    if est:
        obs[:9] = puntajes_np(values[None, :], est)[:, 0]
        obs[9] = puntaje(values, sizes, W=[1.0], est=est)[0]
    return obs


def p_integrado(f: Ficha, n_perm: int, rng):
    est = estructura(list(f.group_sizes))
    obs = estadisticos(f.values, f.group_sizes, est)
    if not (obs > 0).any():
        return 1.0, obs, None
    sizes = np.array(f.group_sizes)
    ini = np.concatenate([[0], np.cumsum(sizes)])
    bloques = [np.arange(ini[g], ini[g + 1]) for g in range(len(sizes))]
    nulo, cache = np.zeros((10, n_perm)), {}
    for j in range(n_perm):
        orden = rng.permutation(len(sizes))
        gs = tuple(int(sizes[g]) for g in orden)
        if gs not in cache:
            cache[gs] = estructura(list(gs))
        if cache[gs]:
            idx = np.concatenate([bloques[g] for g in orden])
            nulo[:, j] = estadisticos(f.values[idx], gs, cache[gs])
    p, v = min_p_calibrado(obs, nulo)
    return float(p), obs, ETQ[v]


# --- plantados con reparto alterado: copia fiel de A3 (rama prueba-ab, a345_potencia_umbrales.py) ---
def bloque_variado(mod, sigma, rng):
    base = mod.values.copy()
    while True:
        m = rng.uniform(0.6, 1.4, 4)
        mt = rng.uniform(0.6, 1.4)
        s = [base[a:b].sum() * m[i] for i, (a, b) in enumerate(CAT)]
        t = base[TOT[0]] * mt
        if s[0] > s[1] > t and s[2] > s[3] > t:
            break
    v = base.copy()
    for i, (a, b) in enumerate(CAT):
        v[a:b] *= m[i]
    v[list(TOT)] *= mt
    k = float(np.exp(rng.uniform(np.log(0.05), np.log(2.0))))
    eps = rng.uniform(-sigma, sigma, len(v)) if sigma > 0 else np.zeros(len(v))
    return np.maximum(0, np.rint(v * k * (1 + eps)))


def insertar(h, vals, colors, sizes, rng):
    G = len(h.group_sizes)
    g = int(rng.integers(0, G + 1))
    c = int(np.sum(h.group_sizes[:g]))
    return Ficha(h.ficha_id + "+H", np.concatenate([h.values[:c], vals, h.values[c:]]),
                 h.status[:c] + ["available"] * len(vals) + h.status[c:],
                 h.colors[:c] + list(colors) + h.colors[c:],
                 list(h.group_sizes[:g]) + list(sizes) + list(h.group_sizes[g:]))


def huesped(qr):
    h = cargar_ficha(*qr)
    sem = zlib.crc32(h.ficha_id.encode())
    filas = [dict(huesped=h.ficha_id, tipo="ninguno", sigma="",
                  p=p_integrado(h, 500, np.random.default_rng([20261128, 23, sem, 0]))[0])]
    for lectura, mod in (("rojas", modelo_rojas()), ("murra", modelo_murra())):
        for si, s in enumerate(SIGMAS):
            f, _ = inyectar(h, mod, s, np.random.default_rng([20261128, 13, sem, 2, si, lectura == "murra"]))  # = X13/X14
            filas.append(dict(huesped=h.ficha_id, tipo=f"exacto_{lectura}", sigma=s,
                              p=p_integrado(f, 500, np.random.default_rng([20261128, 23, sem, 1, si, lectura == "murra"]))[0]))
    mod = modelo_rojas()
    for si, s in enumerate(SIGMAS_A3):
        r = np.random.default_rng([20261128, 103, sem, 2, si])                                            # = A3
        vals = bloque_variado(mod, s, r)
        f = insertar(h, vals, mod.colors, mod.group_sizes, r)
        filas.append(dict(huesped=h.ficha_id, tipo="alterado", sigma=s,
                          p=p_integrado(f, 500, np.random.default_rng([20261128, 23, sem, 2, si]))[0]))
    return filas


def una(qr):
    f = cargar_ficha(*qr)
    p, obs, v = p_integrado(f, 1000, np.random.default_rng([20261128, 23, zlib.crc32(f.ficha_id.encode())]))
    return dict(ficha=f.ficha_id, p=p, variante=v, forma=round(float(obs[9]), 5),
                embudo_max=round(float(obs[:9].max()), 5))


def huespedes():
    ev = [x for x in csv.DictReader(open(RAIZ / "resultados_v2" / "fichas.csv")) if x["evaluable"] == "True"]
    rng = np.random.default_rng(20261128)
    return [(ev[i]["quipu_id"], int(ev[i]["record_index"])) for i in rng.choice(len(ev), 60, replace=False)]


def validar(procesos):
    with ProcessPoolExecutor(procesos) as ex:
        filas = [x for b in ex.map(huesped, huespedes()) for x in b]
    with open(SAL / "validacion.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(filas[0]))
        w.writeheader()
        w.writerows(filas)

    def tasa(tipo, s=None):
        g = [x["p"] for x in filas if x["tipo"] == tipo and (s is None or x["sigma"] == s)]
        return round(float(np.mean(np.array(g) <= 0.05)), 3)

    x14 = json.load(open(RAIZ / "exploratorio" / "x14_resultados_w1" / "resumen.json"))
    x13 = json.load(open(RAIZ / "exploratorio" / "x13_resultados" / "resumen.json"))
    a3 = json.load(open(RAIZ / "exploratorio" / "a345_resultados" / "a3.json", encoding="utf-8"))
    comp, cumple = {}, True
    for lec in ("rojas", "murra"):
        for s in SIGMAS:
            k = f"{lec}@{s:.2f}"
            v3, emb = x14["recuperacion"][k]["v3"], x13["recuperacion"][k]["embudo"]["recuperacion"]
            x = tasa(f"exacto_{lec}", s)
            comp[f"exacto_{k}"] = dict(x23=x, v3_forma=v3, embudo=emb)
            cumple &= x >= max(v3, emb) - 0.05
    for s in SIGMAS_A3:
        k = f"{s:.2f}"
        v3, emb = a3["recuperacion"][k]["v3"], a3["recuperacion"][k]["embudo"]
        x = tasa("alterado", s)
        comp[f"alterado@{k}"] = dict(x23=x, v3_forma=v3, embudo=emb)
        cumple &= x >= max(v3, emb) - 0.05
    fp = tasa("ninguno")
    res = dict(falsos_positivos=dict(x23=fp, v3_forma=x14["falsos_positivos"]["v3"],
                                     embudo=x13["falsos_positivos"]["embudo"]["recuperacion"],
                                     embudo_a3=a3["falsos_positivos"]["embudo"]),
               recuperacion=comp, adoptado=bool(cumple and fp <= 0.05))
    (SAL / "validacion.json").write_text(json.dumps(res, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(res, indent=2, ensure_ascii=False))


def corpus(procesos):
    meta = {x["ficha"]: x for x in csv.DictReader(open(RAIZ / "resultados_v2" / "fichas.csv", encoding="utf-8"))}
    ev = [x for x in meta.values() if x["evaluable"] == "True"]
    with ProcessPoolExecutor(procesos) as ex:
        filas = list(ex.map(una, [(x["quipu_id"], int(x["record_index"])) for x in ev], chunksize=4))
    for x in filas:
        x["procedencia"] = meta[x["ficha"]]["procedencia"]
    con = [x for x in filas if x["p"] < 1]
    p = np.array([x["p"] for x in con])
    o = np.argsort(p)
    q = np.minimum.accumulate((p[o] * len(p) / np.arange(1, len(p) + 1))[::-1])[::-1]
    for i, j in enumerate(o):
        con[j]["q_bh"] = float(min(q[i], 1))
    filas.sort(key=lambda x: (x["p"], -x["forma"]))
    with open(SAL / "corpus.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=["ficha", "procedencia", "p", "q_bh", "variante", "forma", "embudo_max"],
                           extrasaction="ignore")
        w.writeheader()
        w.writerows(filas)
    n, k = len(con), int((p <= 0.05).sum())
    res = dict(con_candidato=n, p_le_005=k, esperado=round(0.05 * n, 1),
               top6=filas[:6], q_min=float(min(x.get("q_bh", 1) for x in filas)))
    (SAL / "corpus.json").write_text(json.dumps(res, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(res, indent=2, ensure_ascii=False))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("que", choices=["validar", "corpus"])
    ap.add_argument("--procesos", type=int, default=6)
    a = ap.parse_args()
    SAL.mkdir(exist_ok=True)
    validar(a.procesos) if a.que == "validar" else corpus(a.procesos)


if __name__ == "__main__":
    main()
