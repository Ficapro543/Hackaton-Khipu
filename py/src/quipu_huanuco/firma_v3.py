"""Firma v3 (integrada): perfil de seis categorías + redondez, mitades no paralelas, nulo de grupos.

Ver firma_v3.md. Reutiliza la estructura N2 de la v2 (firma_v2.estructura). No modifica v1 ni v2.

El puntaje es separable: con T = A + B + C + D + S1 + S2 fijo por (par, totales), el mejor corte de HA
y el mejor corte de HB se eligen por separado. Eso permite evaluar todos los cortes en bloque con numpy.
"""

from __future__ import annotations

import zlib
from dataclasses import dataclass

import numpy as np

from .cargar import Ficha
from .firma_v2 import MIN_BLOQUE, estructura

OBJETIVO = np.array([800, 700, 800, 580, 500, 500], dtype=float)   # A, B, C, D, S1 (E), S2 (F)
T_OBJ = T_GLOBAL = OBJETIVO / OBJETIVO.sum()
W_FORMA = 0.7                       # S = W·forma + (1 − W)·redondez
W_ROBUSTEZ = (0.7, 0.6, 0.8, 1.0)   # el primero es el oficial
N_PERM, SEMILLA = 1000, 20261128
SIM_PARALELO = 0.8


def no_paralelo(HA: np.ndarray, HB: np.ndarray) -> bool:
    """Como E2/E5: paralelo = mismo largo Y similitud ≥ 0.8."""
    if len(HA) != len(HB):
        return True
    den = (HA + HB).sum()
    sim = 1 - np.abs(HA - HB).sum() / den if den > 0 else 1.0
    return not (sim >= SIM_PARALELO)


def _redondo(x: np.ndarray) -> np.ndarray:
    return ((x > 0) & (np.mod(np.rint(x), 10) == 0)).astype(float)


def _cortes(H: np.ndarray):
    """Sumas (b1, b2) de todos los cortes válidos de una mitad y las posiciones del corte."""
    pref = np.cumsum(H)
    ks = np.arange(MIN_BLOQUE, len(H) - MIN_BLOQUE + 1)
    b1 = pref[ks - 1]
    return b1, pref[-1] - b1, ks


@dataclass
class Mejor:
    S: float
    forma: float
    redondez: float
    sumas: tuple            # A, B, C, D, S1, S2
    pos: dict               # posiciones 1-indexadas (inclusive): A, B, C, D, S1, S2


def puntaje(values: np.ndarray, group_sizes: list[int], W=W_ROBUSTEZ, detalle: bool = False,
            est=None, objetivo=None, t_rango=None):
    """Mejor S de la ficha para cada peso de W (array). Con detalle=True devuelve también el Mejor del W[0]."""
    W = np.atleast_1d(np.asarray(W, float))
    est = estructura(list(group_sizes)) if est is None else est
    T_OBJ = T_GLOBAL if objetivo is None else np.asarray(objetivo, float) / np.sum(objetivo)
    best = np.zeros(len(W))
    arg = None
    for par, tots in est:
        HA, HB = values[par.a0:par.a1], values[par.b0:par.b1]
        if np.isnan(HA).any() or np.isnan(HB).any() or not no_paralelo(HA, HB):
            continue
        if not tots:
            continue
        s1 = np.array([t.s1 for t in tots])
        s2 = np.array([t.s2 for t in tots])
        S1, S2 = values[s1], values[s2]
        ok = ~np.isnan(S1) & ~np.isnan(S2)
        if not ok.any():
            continue
        s1, s2, S1, S2 = s1[ok], s2[ok], S1[ok], S2[ok]
        a, b, ka = _cortes(HA)
        c, d, kc = _cortes(HB)
        T = HA.sum() + HB.sum() + S1 + S2                       # (nt,)
        if not (T > 0).any():
            continue
        Tn = np.where(T > 0, T, np.nan)[:, None]
        # distancias L1 parciales (nt, n_cortes)
        lab = np.abs(a[None] / Tn - T_OBJ[0]) + np.abs(b[None] / Tn - T_OBJ[1])
        lcd = np.abs(c[None] / Tn - T_OBJ[2]) + np.abs(d[None] / Tn - T_OBJ[3])
        lef = np.abs(S1 / Tn[:, 0] - T_OBJ[4]) + np.abs(S2 / Tn[:, 0] - T_OBJ[5])
        rab = (_redondo(a) + _redondo(b))[None]
        rcd = (_redondo(c) + _redondo(d))[None]
        ref = _redondo(S1) + _redondo(S2)
        for wi, w in enumerate(W):
            gab = -0.5 * w * lab + (1 - w) / 6 * rab          # (nt, na)
            gcd = -0.5 * w * lcd + (1 - w) / 6 * rcd
            ia, ic = np.nanargmax(np.nan_to_num(gab, nan=-9), 1), np.nanargmax(np.nan_to_num(gcd, nan=-9), 1)
            r = np.arange(len(T))
            tot = w + gab[r, ia] + gcd[r, ic] - 0.5 * w * lef + (1 - w) / 6 * ref
            tot = np.where(T > 0, tot, -np.inf)
            if t_rango is not None:                                    # ventana de magnitud (X25)
                tot = np.where((T >= t_rango[0]) & (T <= t_rango[1]), tot, -np.inf)
            it = int(np.argmax(tot))
            if tot[it] > best[wi]:
                best[wi] = tot[it]
                if wi == 0 and detalle:
                    A, B = a[ia[it]], b[ia[it]]
                    C, D = c[ic[it]], d[ic[it]]
                    x = np.array([A, B, C, D, S1[it], S2[it]])
                    forma = 1 - 0.5 * np.abs(x / x.sum() - T_OBJ).sum()
                    kA, kC = int(ka[ia[it]]), int(kc[ic[it]])
                    arg = Mejor(float(tot[it]), float(forma), float(_redondo(x).mean()),
                                tuple(float(v) for v in x),
                                dict(A=(par.a0 + 1, par.a0 + kA), B=(par.a0 + kA + 1, par.a1),
                                     C=(par.b0 + 1, par.b0 + kC), D=(par.b0 + kC + 1, par.b1),
                                     S1=int(s1[it]) + 1, S2=int(s2[it]) + 1,
                                     HA=(par.a0 + 1, par.a1), HB=(par.b0 + 1, par.b1)))
    return (best, arg) if detalle else best


def nulo_grupos(f: Ficha, n_perm: int = N_PERM, W=W_ROBUSTEZ, rng=None, t_rango=None) -> np.ndarray:
    """(len(W), n_perm): mejor S con el orden de los grupos barajado (cada grupo conserva su contenido)."""
    W = np.atleast_1d(np.asarray(W, float))
    rng = rng if rng is not None else semilla(f.ficha_id)
    sizes = np.array(f.group_sizes)
    ini = np.concatenate([[0], np.cumsum(sizes)])
    bloques = [np.arange(ini[g], ini[g + 1]) for g in range(len(sizes))]
    out, cache = np.zeros((len(W), n_perm)), {}
    for j in range(n_perm):
        orden = rng.permutation(len(sizes))
        gs = tuple(int(sizes[g]) for g in orden)
        if gs not in cache:
            cache[gs] = estructura(list(gs))
        if cache[gs]:
            idx = np.concatenate([bloques[g] for g in orden])
            out[:, j] = puntaje(f.values[idx], gs, W, est=cache[gs], t_rango=t_rango)
    return out


def semilla(ficha_id: str, extra: int = 3) -> np.random.Generator:
    return np.random.default_rng([SEMILLA, extra, zlib.crc32(ficha_id.encode())])


def p_valor(obs: np.ndarray, nulo: np.ndarray) -> np.ndarray:
    """p por peso; 1 si la ficha no tiene candidato (obs = 0)."""
    N = nulo.shape[1]
    p = (1 + (nulo >= obs[:, None] - 1e-12).sum(1)) / (N + 1)
    return np.where(obs > 0, p, 1.0)


def forma_multi(values: np.ndarray, group_sizes, objetivos: np.ndarray, est=None) -> np.ndarray:
    """Mejor forma (W = 1.0) de la ficha contra cada uno de K objetivos (K × 6). 0 si no hay candidato."""
    O = np.asarray(objetivos, float)
    O = O / O.sum(1, keepdims=True)                     # (K, 6)
    est = estructura(list(group_sizes)) if est is None else est
    best = np.zeros(len(O))
    for par, tots in est:
        HA, HB = values[par.a0:par.a1], values[par.b0:par.b1]
        if np.isnan(HA).any() or np.isnan(HB).any() or not no_paralelo(HA, HB) or not tots:
            continue
        s1 = np.array([t.s1 for t in tots])
        S1, S2 = values[s1], values[s1 + 1]
        ok = ~np.isnan(S1) & ~np.isnan(S2)
        if not ok.any():
            continue
        S1, S2 = S1[ok], S2[ok]
        a, b, _ = _cortes(HA)
        c, d, _ = _cortes(HB)
        T = HA.sum() + HB.sum() + S1 + S2
        if not (T > 0).any():
            continue
        T = np.where(T > 0, T, np.nan)
        pa, pb = a[None] / T[:, None], b[None] / T[:, None]          # (nt, na)
        pc, pd = c[None] / T[:, None], d[None] / T[:, None]
        lab = (np.abs(pa[None] - O[:, 0, None, None]) + np.abs(pb[None] - O[:, 1, None, None])).min(2)   # (K, nt)
        lcd = (np.abs(pc[None] - O[:, 2, None, None]) + np.abs(pd[None] - O[:, 3, None, None])).min(2)
        lef = np.abs((S1 / T)[None] - O[:, 4, None]) + np.abs((S2 / T)[None] - O[:, 5, None])
        L = np.nan_to_num(lab + lcd + lef, nan=9.0).min(1)
        best = np.maximum(best, 1 - 0.5 * L)
    return best
