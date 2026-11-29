"""X30 (antes X28; renumerado al juntar ramas): validación y evidencia del detector integrado con la lectura oficial "sin nudos = 0". Pre-registro: README, Ronda 13.

Uso:
  python exploratorio/x30_oficial_ceros.py validar [--procesos 8]
  python exploratorio/x30_oficial_ceros.py evidencia
  python exploratorio/x30_oficial_ceros.py magnitud
  python exploratorio/x30_oficial_ceros.py ataques
  python exploratorio/x30_oficial_ceros.py oficial     # después de X31
"""
import argparse
import csv
import json
import sys
import zlib
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parents[1]
EX = RAIZ / "exploratorio"
sys.path.insert(0, str(EX))
import quipu_huanuco.cargar as cg  # noqa: E402

_orig = cg._ficha_desde_filas


def _con_ceros(ficha_id, filas, group_sizes=None):
    filas = [(0 if s == "no_knots" else v, "available" if s == "no_knots" else s, c, g) for v, s, c, g in filas]
    return _orig(ficha_id, filas, group_sizes)


cg._ficha_desde_filas = _con_ceros  # se aplica también en cada proceso hijo, al importar este módulo

import x23_integrado as x23  # noqa: E402
from e5_no_paralelas import no_paralelo  # noqa: E402
from x22_color_relativo import bloques as bloques_color  # noqa: E402
from x22_color_relativo import evaluar as color_relativo  # noqa: E402
from x22_color_relativo import firma as firma_color  # noqa: E402
from x24_evidencia_final import OBJS, REAL, cuerdas_rotas, rango  # noqa: E402

from quipu_huanuco.firma_v2 import MIN_BLOQUE, _rel, estructura  # noqa: E402
from quipu_huanuco.firma_v3 import forma_multi, puntaje  # noqa: E402

SAL = EX / "x30_resultados"
ANTERIOR = ["QU0271#1", "QU0485#1", "QU0155#1", "QU0501#1", "QU0411#1"]


def detalle_np(f, variante):  # copia de E4b, que corre al importarse
    nivel, t = variante.split("@")
    t = float(t)
    mejor = None
    for par, tots in estructura(f.group_sizes):
        HA, HB = f.values[par.a0:par.a1], f.values[par.b0:par.b1]
        if np.isnan(HA).any() or np.isnan(HB).any() or not no_paralelo(HA[None], HB[None])[0]:
            continue
        sA, sB = HA.sum(), HB.sum()
        ops = [(None, None)] if nivel == "N3" else [(x.s1, x.s2) for x in tots if nivel == "N2" or x.n1]
        for s1, s2 in ops:
            S1 = f.values[s1] if s1 is not None else 0.0
            S2 = f.values[s2] if s2 is not None else 0.0
            if np.isnan(S1) or np.isnan(S2):
                continue
            A, B = sA + S1, sB + S2
            d = float(_rel(np.array(A), np.array(B)))
            e = float(_rel(np.array(S1), np.array(S2))) if s1 is not None else 0.0
            la = S1 if s1 is not None else -np.inf
            lb = S2 if s2 is not None else -np.inf
            ca = [k for k in range(MIN_BLOQUE, len(HA) - 1) if HA[:k].sum() > HA[k:].sum() > la]
            cb = [k for k in range(MIN_BLOQUE, len(HB) - 1) if HB[:k].sum() > HB[k:].sum() > lb]
            if not ca or not cb or d > t or e > t:
                continue
            sc = 1 - d if nivel == "N3" else 1 - (d + e) / 2
            if mejor is None or sc > mejor["det_puntaje"]:
                mejor = dict(det_puntaje=sc, det_d=d, det_e=e, det_A=A, det_B=B,
                             det_HA=f"{par.a0 + 1}-{par.a1}", det_HB=f"{par.b0 + 1}-{par.b1}",
                             det_S1=(s1 + 1) if s1 is not None else "", det_S2=(s2 + 1) if s2 is not None else "",
                             det_valS1=S1 if s1 is not None else "", det_valS2=S2 if s2 is not None else "",
                             det_cortes_a=" ".join(map(str, ca)), det_cortes_b=" ".join(map(str, cb)),
                             det_sumHA=sA, det_sumHB=sB)
    return mejor


def repeticiones(sizes, g0, g1):
    """Veces que la secuencia de tamaños de grupo del candidato (grupos g0..g1-1) aparece en el quipu."""
    pat, n = list(sizes[g0:g1]), len(sizes)
    return sum(list(sizes[i:i + len(pat)]) == pat for i in range(n - len(pat) + 1))


def grupos_de(sizes, posiciones):
    ini = np.concatenate([[0], np.cumsum(sizes)])
    gs = sorted({int(np.searchsorted(ini, p - 1, side="right") - 1) for p in posiciones})
    return gs[0], gs[-1] + 1


def evidencia():
    filas = list(csv.DictReader(open(EX / "x29_resultados" / "corpus.csv", encoding="utf-8")))
    con = [x for x in filas if float(x["p"]) < 1]
    p = np.array([float(x["p"]) for x in con])
    o = np.argsort(p, kind="stable")
    q = np.minimum.accumulate((p[o] * len(p) / np.arange(1, len(p) + 1))[::-1])[::-1]
    qbh = {con[j]["ficha"]: float(min(q[i], 1)) for i, j in enumerate(o)}
    puesto = {x["ficha"]: i + 1 for i, x in enumerate(filas)}
    r31 = EX / "x31_resultados" / "resumen.json"     # si ya corrió X31, también su top 6
    top31 = [x["ficha"] for x in json.loads(r31.read_text(encoding="utf-8"))["fichas"][:6]] if r31.exists() else []
    fichas = list(dict.fromkeys([x["ficha"] for x in filas[:6]] + top31 + ANTERIOR))

    r = cg.modelo_rojas()
    _, dr = puntaje(r.values, r.group_sizes, W=[1.0], detalle=True)
    ref_color = firma_color(r.colors, bloques_color(dr))
    out = []
    for fid in fichas:
        x = next(y for y in filas if y["ficha"] == fid)
        qid, ri = fid.split("#")
        f = cg.cargar_ficha(qid, int(ri))
        fila = dict(ficha=fid, puesto=puesto[fid], procedencia=x["procedencia"], p=float(x["p"]), q_bh=qbh.get(fid),
                    lente=x["variante"])
        _, d = puntaje(f.values, f.group_sizes, W=[1.0], detalle=True)
        if d is not None:
            m = forma_multi(f.values, f.group_sizes, OBJS)
            fila.update(forma_v3=round(d.forma, 4), sumas_v3=[int(v) for v in d.sumas],
                        especificidad=f"{int(1 + (m > m[REAL] + 1e-12).sum())} de {len(OBJS)}")
            col = color_relativo(f, bloques_color(d), ref_color, [20261128, 22, zlib.crc32(fid.encode())])
            fila["color_relativo_p"] = round(col["p"], 4) if col else None
        if x["variante"] == "v3-forma" and d is not None:
            pos = sum((rango(*d.pos[k]) for k in "ABCD"), []) + [d.pos["S1"], d.pos["S2"]]
        else:
            det = detalle_np(f, x["variante"])
            pos = []
            if det:
                pos = rango(det["det_HA"], None) + rango(det["det_HB"], None)
                if det["det_S1"] != "":
                    pos += [int(det["det_S1"]), int(det["det_S2"])]
                fila.update(mitades=f'{det["det_HA"]} | {det["det_HB"]}',
                            sumas_embudo=f'{int(det["det_A"])} / {int(det["det_B"])}')
        if pos:
            fila["auditoria"] = cuerdas_rotas(qid, int(ri), pos)
            g0, g1 = grupos_de(f.group_sizes, pos)
            fila["grupos_candidato"] = list(f.group_sizes[g0:g1])
            fila["veces_que_aparece"] = repeticiones(f.group_sizes, g0, g1)
        out.append(fila)
        print(fid, fila["puesto"], fila["lente"], round(fila["p"], 3), fila.get("especificidad"),
              (fila.get("auditoria") or {}).get("rotas"), "/", len(pos), fila.get("veces_que_aparece"),
              fila.get("color_relativo_p"))
    SAL.mkdir(exist_ok=True)
    (SAL / "evidencia.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")


def magnitud():
    """Agregado después de ver la evidencia (QU0049 tiene sumas de 2 a 5): X25 con la lectura de ceros, solo la lista."""
    from x25_magnitud import una as una25
    ev = json.loads((SAL / "evidencia.json").read_text(encoding="utf-8"))
    out = {}
    for x in ev:
        q, r = x["ficha"].split("#")
        out[x["ficha"]] = una25((q, int(r)))
        print(x["ficha"], out[x["ficha"]])
    (SAL / "magnitud.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")


def ataques():
    """Agregado al juntar ramas: regla "una sola vez" (X28) y ataques de una propuesta pública (X26), con la lectura de ceros."""
    from x26_ataques_bw import una as una26
    from x28_una_vez import grupo_de, grupos, repeticiones as rep28
    ev = json.loads((SAL / "evidencia.json").read_text(encoding="utf-8"))
    out = {}
    for x in ev:
        q, r = x["ficha"].split("#")
        f = cg.cargar_ficha(q, int(r))
        if x["lente"] == "v3-forma":
            _, d = puntaje(f.values, f.group_sizes, W=[1.0], detalle=True)
            ha = d.pos["HA"][0] - 1
        else:
            ha = int(x["mitades"].split(" | ")[0].split("-")[0]) - 1
        ga = grupo_de(grupos(f), ha)
        rep = rep28(f, ga)
        out[x["ficha"]] = dict(grupos_del_bloque=[ga + 1, ga + 2], repeticiones=rep, formato_tabla=bool(rep),
                               **{k: v for k, v in una26(q).items() if k != "ficha"})
        print(x["ficha"], out[x["ficha"]])
    (SAL / "ataques.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")


def oficial():
    """Junta X29 (corpus), X30 (evidencia, magnitud, ataques) y X31 (orden con 10 000 permutaciones): lista oficial."""
    x31 = json.loads((EX / "x31_resultados" / "resumen.json").read_text(encoding="utf-8"))
    p10 = {x["ficha"]: x for x in x31["fichas"]}
    ev = {x["ficha"]: x for x in json.loads((SAL / "evidencia.json").read_text(encoding="utf-8"))}
    mag = json.loads((SAL / "magnitud.json").read_text(encoding="utf-8"))
    ata = json.loads((SAL / "ataques.json").read_text(encoding="utf-8"))
    orden = [x["ficha"] for x in x31["fichas"]]
    out = []
    for fid in list(dict.fromkeys(orden[:6] + list(ev))):
        x = dict(ev.get(fid, {"ficha": fid}))
        x["puesto"] = orden.index(fid) + 1 if fid in orden else None
        x["p_1000"] = x.pop("p", None)
        x["p_integrado"] = p10[fid]["p_10000"] if fid in p10 else x["p_1000"]
        x["veces_top5_de_10"] = p10.get(fid, {}).get("veces_top5_de_10")
        if x.get("especificidad"):
            x["rango_modelo_real"] = int(x["especificidad"].split()[0])
        if fid in mag:
            x["magnitud_p"] = mag[fid]["p"]
        if fid in ata:
            a = ata[fid]
            x.update(formato_tabla=a["formato_tabla"], p_corridas=a["p_corridas"], p_al_reves=a["p_al_reves"])
        out.append(x)
    out.sort(key=lambda x: x["puesto"] or 999)
    (SAL / "oficial.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    for x in out:
        print(x["puesto"], x["ficha"], x["p_integrado"], x.get("rango_modelo_real"), x.get("magnitud_p"), x.get("p_corridas"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("que", choices=["validar", "evidencia", "magnitud", "ataques", "oficial"])
    ap.add_argument("--procesos", type=int, default=8)
    a = ap.parse_args()
    SAL.mkdir(exist_ok=True)
    if a.que == "validar":
        x23.SAL = SAL
        x23.validar(a.procesos)
    elif a.que == "evidencia":
        evidencia()
    elif a.que == "magnitud":
        magnitud()
    elif a.que == "ataques":
        ataques()
    else:
        oficial()


if __name__ == "__main__":
    main()
