"""X28: ¿el bloque del candidato aparece una sola vez? (idea duna propuesta pública). Pre-registro: README, Ronda 11."""
import csv
import json
from pathlib import Path

import numpy as np

from quipu_huanuco.cargar import cargar_ficha, modelo_rojas
from quipu_huanuco.firma_v3 import puntaje

RAIZ = Path(__file__).resolve().parents[1]
SAL = RAIZ / "exploratorio" / "x28_resultados"
FICHAS = ["QU0271#1", "QU0485#1", "QU0155#1", "QU0501#1", "QU0411#1", "QU0100#1", "QU0054#1", "QU0244#1"]


def similitud(a, b):
    ok = np.isfinite(a) & np.isfinite(b)
    a, b = a[ok], b[ok]
    den = (a + b).sum()
    return float(1 - np.abs(a - b).sum() / den) if den > 0 else 1.0


def grupos(f):
    ini = np.concatenate([[0], np.cumsum(f.group_sizes)])
    return [(int(ini[g]), int(ini[g + 1])) for g in range(len(f.group_sizes))]


def grupo_de(G, desde):
    """Índice del grupo que empieza en la cuerda `desde` (0-based)."""
    return next(i for i, (a, _) in enumerate(G) if a == desde)


def repeticiones(f, ga):
    G = grupos(f)
    gb = ga + 1
    (a0, a1), (b0, b1) = G[ga], G[gb]
    HA, HB = f.values[a0:a1], f.values[b0:b1]
    CA, CB = f.colors[a0:a1], f.colors[b0:b1]
    out = []
    for g in range(len(G) - 1):
        if g in (ga - 1, ga, gb):
            continue
        (c0, c1), (d0, d1) = G[g], G[g + 1]
        if (c1 - c0, d1 - d0) != (a1 - a0, b1 - b0):
            continue
        col = f.colors[c0:c1] == CA and f.colors[d0:d1] == CB and all(CA + CB)
        sa, sb = similitud(HA, f.values[c0:c1]), similitud(HB, f.values[d0:d1])
        if col or (sa >= 0.8 and sb >= 0.8):
            out.append(dict(grupos=[g + 1, g + 2], colores_iguales=bool(col), sim_HA=round(sa, 3), sim_HB=round(sb, 3)))
    return out


def bloque_candidato(fid, lente, e4b):
    q, r = fid.split("#")
    f = cargar_ficha(q, int(r))
    if lente == "v3-forma" or fid not in e4b:
        _, d = puntaje(f.values, f.group_sizes, W=[1.0], detalle=True)
        ha = d.pos["HA"][0] - 1
    else:
        ha = int(e4b[fid]["det_HA"].split("-")[0]) - 1
    return f, grupo_de(grupos(f), ha)


def main():
    SAL.mkdir(exist_ok=True)
    e4b = {x["ficha"]: x for x in csv.DictReader(open(RAIZ / "exploratorio" / "e4b_resultados" / "lista.csv"))}
    lente = {x["ficha"]: x["variante"] for x in csv.DictReader(open(RAIZ / "exploratorio" / "x23_resultados" / "corpus.csv"))}
    res = {}
    for fid in FICHAS:
        f, ga = bloque_candidato(fid, lente.get(fid), e4b)
        rep = repeticiones(f, ga)
        res[fid] = dict(lente=lente.get(fid), grupos_del_bloque=[ga + 1, ga + 2],
                        tamanos=[int(f.group_sizes[ga]), int(f.group_sizes[ga + 1])],
                        repeticiones=rep, formato_tabla=bool(rep))
    # controles
    m = modelo_rojas()
    _, d = puntaje(m.values, m.group_sizes, W=[1.0], detalle=True)
    gm = grupo_de(grupos(m), d.pos["HA"][0] - 1)
    q9 = cargar_ficha("QU0009", 1)
    ctrl = dict(rojas=dict(grupos_del_bloque=[gm + 1, gm + 2], repeticiones=repeticiones(m, gm)),
                qu0009=dict(grupos_del_bloque=[1, 2], tamanos=[int(x) for x in q9.group_sizes[:2]],
                            repeticiones=repeticiones(q9, 0)))
    ctrl["rojas_pasa"] = not ctrl["rojas"]["repeticiones"]
    ctrl["qu0009_detectado"] = bool(ctrl["qu0009"]["repeticiones"])
    out = dict(controles=ctrl, candidatos=res,
               con_formato_tabla=[k for k, v in res.items() if v["formato_tabla"]])
    (SAL / "resumen.json").write_text(json.dumps(out, indent=2, ensure_ascii=False))
    print(json.dumps(out, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
