"""X24: ficha de evidencia de la respuesta final (top 6 del detector integrado X23, más QU0244 y el núcleo v3).

Descriptivo: no cambia la lista. Junta, para cada quipu, lo que dicen todas las pruebas del repo:
lente que lo elige, forma v3, especificidad (X16), embudo (E5 y A1), auditoría física (Large), consenso (X15),
alineamiento (E6b), color relativo (X22) y notas del catálogo.

Uso: python exploratorio/x24_evidencia_final.py
"""
import csv
import json
import sqlite3
import sys
import zlib
from itertools import permutations
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parents[1]
EX = RAIZ / "exploratorio"
sys.path.insert(0, str(EX))
from x22_color_relativo import bloques as bloques_color  # noqa: E402
from x22_color_relativo import evaluar as color_relativo  # noqa: E402
from x22_color_relativo import firma as firma_color  # noqa: E402

from quipu_huanuco.cargar import CORPUS, cargar_ficha, modelo_rojas  # noqa: E402
from quipu_huanuco.firma_v3 import OBJETIVO, forma_multi, puntaje  # noqa: E402

LARGE = RAIZ / "datos" / "corpus" / "large" / "quipus.sqlite"
SAL = EX / "x24_resultados"
OBJS = np.array(sorted(set(permutations(OBJETIVO.tolist()))))
REAL = int(np.where((OBJS == OBJETIVO).all(1))[0][0])


def leer_csv(p):
    return list(csv.DictReader(open(p, encoding="utf-8")))


def cuerdas_rotas(q, r, posiciones):
    md, lg = sqlite3.connect(CORPUS), sqlite3.connect(LARGE)
    ids = [x[0] for x in md.execute(
        "SELECT cord_id FROM cord WHERE quipu_id=? AND record_index=? AND okr_level=1 ORDER BY recorded_order, cord_id", (q, r))]
    okr = [int(ids[p - 1].split(":")[-1]) for p in posiciones if ids[p - 1].startswith("okr:cord:")]
    if not okr:
        return None
    ph = ",".join("?" * len(okr))
    rotas = lg.execute(f"SELECT COUNT(*) FROM okr_cord WHERE CORD_ID IN ({ph}) AND upper(trim(TERMINATION)) IN ('B','C')",
                       okr).fetchone()[0]
    nota = lg.execute("SELECT NOTES FROM okr_khipu_main WHERE quipu_id=?", (q,)).fetchone()
    return dict(rotas=int(rotas), cuerdas=len(posiciones), nota=(nota[0] or "")[:300] if nota else "")


def rango(lo, hi):
    a, b = map(int, str(lo).split("-")) if hi is None else (lo, hi)
    return list(range(a, b + 1))


def main():
    SAL.mkdir(exist_ok=True)
    x23 = leer_csv(EX / "x23_resultados" / "corpus.csv")
    v3 = {x["ficha"]: x for x in leer_csv(RAIZ / "resultados_v3" / "fichas.csv")}
    e4b = {x["ficha"]: x for x in leer_csv(EX / "e4b_resultados" / "lista.csv")}
    a1 = {x["ficha"]: x for x in leer_csv(EX / "a12_resultados" / "orden.csv")} if (EX / "a12_resultados" / "orden.csv").exists() else {}
    x15 = {x["ficha"]: x for x in leer_csv(EX / "x15_resultados" / "consenso.csv")}
    e6b = sorted(leer_csv(EX / "e6b_resultados" / "ranking.csv"), key=lambda x: float(x["p_rojas"]))
    e6r = {x["ficha"]: i + 1 for i, x in enumerate(e6b)}
    p23 = {x["ficha"]: x for x in x23}

    fichas = [x["ficha"] for x in x23[:6]]
    for extra in ("QU0244#1", "QU0054#1", "QU0100#1", "QU0501#1"):
        if extra not in fichas:
            fichas.append(extra)

    r = modelo_rojas()
    _, dr = puntaje(r.values, r.group_sizes, W=[1.0], detalle=True)
    ref_color = firma_color(r.colors, bloques_color(dr))

    out = []
    for fid in fichas:
        q, ri = fid.split("#")
        f = cargar_ficha(q, int(ri))
        _, d = puntaje(f.values, f.group_sizes, W=[1.0], detalle=True)
        fila = dict(ficha=fid, puesto=next((i + 1 for i, x in enumerate(x23) if x["ficha"] == fid), None),
                    procedencia=p23.get(fid, {}).get("procedencia", ""), p_integrado=float(p23[fid]["p"]) if fid in p23 else None,
                    lente=p23.get(fid, {}).get("variante"))
        if d is not None:
            m = forma_multi(f.values, f.group_sizes, OBJS)
            fila.update(forma_v3=round(d.forma, 4), p_v3=float(v3[fid]["p_w1.0"]) if fid in v3 else None,
                        sumas_v3=[int(x) for x in d.sumas], rango_modelo_real=int(1 + (m > m[REAL] + 1e-12).sum()))
            col = color_relativo(f, bloques_color(d), ref_color, [20261128, 22, zlib.crc32(fid.encode())])
            fila["color_relativo_p"] = round(col["p"], 4) if col else None
        if fid in e4b:
            e = e4b[fid]
            fila.update(p_embudo=float(e["p_ficha_grupos"]), mitades=f'{e["det_HA"]} | {e["det_HB"]}',
                        sumas_embudo=f'{int(float(e["det_A"]))} / {int(float(e["det_B"]))}',
                        totales_embudo=f'{e["det_valS1"]} / {e["det_valS2"]}' if e.get("det_S1") else "",
                        similitud_mitades=float(e["similitud"]))
        if fid in a1:
            fila.update(p_embudo_10000=float(a1[fid]["p_10000"]), top5_de_10_semillas=int(a1[fid]["veces_en_top5_de_10"]))
        # cuerdas auditadas: las del candidato de la lente que eligió la ficha
        if fila.get("lente") == "v3-forma" or fid not in e4b:
            pos = [] if d is None else sum((rango(*d.pos[k]) for k in "ABCD"), []) + [d.pos["S1"], d.pos["S2"]]
        else:
            e = e4b[fid]
            pos = rango(e["det_HA"], None) + rango(e["det_HB"], None)
            if e.get("det_S1"):
                pos += [int(float(e["det_S1"])), int(float(e["det_S2"]))]
        if pos:
            fila["auditoria"] = cuerdas_rotas(q, int(ri), pos)
        fila.update(consenso_k=int(x15[fid]["k"]) if fid in x15 else None, alineamiento_puesto=e6r.get(fid))
        out.append(fila)
        print(fid, fila.get("puesto"), fila.get("lente"), fila.get("p_integrado"), fila.get("rango_modelo_real"),
              (fila.get("auditoria") or {}).get("rotas"), fila.get("color_relativo_p"))
    (SAL / "evidencia.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
