"""Firma v2: grilla de 9 variantes (3 niveles × 3 tolerancias) con búsqueda corregida.

Ver firma_v2.md. No modifica la v1 (firma.py), que sigue siendo el resultado principal.
"""

from __future__ import annotations

import zlib
from dataclasses import dataclass

import numpy as np

from .cargar import Ficha

NIVELES = ("N1", "N2", "N3")
TOLS = (0.10, 0.20, 0.30)
VARIANTES = [(n, t) for n in NIVELES for t in TOLS]       # índice v = 3*nivel + tol
MIN_MITAD, MIN_BLOQUE, SALTO = 4, 2, 3
N_PERM, SEMILLA, LOTE = 10_000, 20261128, 500


def vi(nivel: str, t: float) -> int:
    return VARIANTES.index((nivel, t))


@dataclass(frozen=True)
class Par:
    a0: int
    a1: int
    b0: int
    b1: int
    ga: int
    gb: int


@dataclass(frozen=True)
class Total:
    s1: int
    s2: int
    n1: bool          # cumple la regla estricta (grupos sueltos contiguos)


def estructura(group_sizes: list[int]) -> list[tuple[Par, list[Total]]]:
    """Pares (HA, HB) válidos y, para cada uno, los totales (S1, S2) admitidos por N2 (marcando N1)."""
    ini = np.concatenate([[0], np.cumsum(group_sizes)]).astype(int)
    G, n = len(group_sizes), int(ini[-1])
    grupo_de = np.repeat(np.arange(G), group_sizes)
    out = []
    for ga in range(G - 1):
        gb = ga + 1
        if group_sizes[ga] < MIN_MITAD or group_sizes[gb] < MIN_MITAD:
            continue
        par = Par(int(ini[ga]), int(ini[ga + 1]), int(ini[gb]), int(ini[gb + 1]), ga, gb)
        tots = []
        for s1 in range(par.b1, n - 1):
            g1 = int(grupo_de[s1])
            if g1 > gb + SALTO:
                break
            s2 = s1 + 1
            g2 = int(grupo_de[s2])
            n1 = (group_sizes[g1] == 1 and group_sizes[g2] == 1 and g2 == g1 + 1)
            tots.append(Total(s1, s2, n1))
        out.append((par, tots))
    return out


def _rel(x, y):
    m = np.maximum(x, y)
    with np.errstate(invalid="ignore", divide="ignore"):
        r = np.abs(x - y) / m
    return np.where(m > 0, r, 1.0)


def _mitad(H: np.ndarray):
    """completo, suma, máx b2 entre cortes con b1 > b2 (−inf si no hay), existe corte con b1 > b2."""
    m = H.shape[1]
    comp = ~np.isnan(H).any(1)
    pref = np.cumsum(H, axis=1)
    tot = pref[:, -1]
    ks = np.arange(MIN_BLOQUE, m - MIN_BLOQUE + 1)
    b1 = pref[:, ks - 1]
    b2 = tot[:, None] - b1
    with np.errstate(invalid="ignore"):
        valido = b1 > b2
    mmax = np.where(valido, b2, -np.inf).max(1)
    return comp, tot, mmax, valido.any(1)


def puntajes_grilla(V: np.ndarray, est) -> np.ndarray:
    """Matriz (9 × P): mejor puntaje de cada variante para cada fila de V. 0 = no pasa."""
    P = V.shape[0]
    out = np.zeros((len(VARIANTES), P))
    with np.errstate(invalid="ignore"):
        for par, tots in est:
            cA, sA, mA, vA = _mitad(V[:, par.a0:par.a1])
            cB, sB, mB, vB = _mitad(V[:, par.b0:par.b1])
            d3 = _rel(sA, sB)
            ok3 = cA & cB & vA & vB
            for ti, t in enumerate(TOLS):
                v = vi("N3", t)
                out[v] = np.maximum(out[v], np.where(ok3 & (d3 <= t), 1 - d3, 0.0))
            for tot in tots:
                S1, S2 = V[:, tot.s1], V[:, tot.s2]
                comp = cA & cB & ~np.isnan(S1) & ~np.isnan(S2)
                d = _rel(sA + S1, sB + S2)
                e = _rel(S1, S2)
                ok = comp & (mA > S1) & (mB > S2)
                sc = 1 - (d + e) / 2
                for t in TOLS:
                    val = np.where(ok & (d <= t) & (e <= t), sc, 0.0)
                    out[vi("N2", t)] = np.maximum(out[vi("N2", t)], val)
                    if tot.n1:
                        out[vi("N1", t)] = np.maximum(out[vi("N1", t)], val)
    return out


def semilla_ficha(ficha_id: str) -> np.random.Generator:
    return np.random.default_rng([SEMILLA, zlib.crc32(ficha_id.encode())])


def nulo_grilla(f: Ficha, n_perm: int = N_PERM) -> tuple[np.ndarray, np.ndarray, int]:
    """(observado 9, nulo 9 × n_perm, n_candidatos). Baraja cuerdas completas; grupos fijos."""
    est = estructura(f.group_sizes)
    n_cand = sum(1 + len(t) for _, t in est)
    obs = puntajes_grilla(f.values[None, :], est)[:, 0]
    nulo = np.zeros((len(VARIANTES), n_perm))
    if est:
        rng = semilla_ficha(f.ficha_id)
        for i in range(0, n_perm, LOTE):
            P = min(LOTE, n_perm - i)
            idx = np.argsort(rng.random((P, f.n)), axis=1)
            nulo[:, i:i + P] = puntajes_grilla(f.values[idx], est)
    return obs, nulo, n_cand


def _conteo_ge(nulo_v: np.ndarray, x: np.ndarray) -> np.ndarray:
    """#{nulo_v ≥ x} para cada x."""
    s = np.sort(nulo_v)
    return len(s) - np.searchsorted(s, x - 1e-12, side="left")


def p_variantes(obs: np.ndarray, nulo: np.ndarray, positivo: bool = True) -> np.ndarray:
    """p de cada variante. Si positivo, una observación ≤ 0 tiene p = 1."""
    N = nulo.shape[1]
    p = (1 + np.array([_conteo_ge(nulo[v], np.array([obs[v]]))[0] for v in range(len(obs))])) / (N + 1)
    if positivo:
        p = np.where(obs > 0, p, 1.0)
    return p


def min_p_calibrado(obs: np.ndarray, nulo: np.ndarray, positivo: bool = True) -> tuple[float, int]:
    """Westfall-Young: p del mínimo sobre variantes, calibrado con el mínimo de cada permutación.

    Devuelve (p_corregido, variante del mínimo observado).
    """
    N = nulo.shape[1]
    p_obs = p_variantes(obs, nulo, positivo)
    vmin = int(np.argmin(p_obs))
    if p_obs[vmin] >= 1.0:
        return 1.0, vmin
    p_null = np.empty_like(nulo)
    for v in range(nulo.shape[0]):
        p_null[v] = (1 + _conteo_ge(nulo[v], nulo[v])) / (N + 1)
        if positivo:
            p_null[v] = np.where(nulo[v] > 0, p_null[v], 1.0)
    minp_null = p_null.min(0)
    return float((1 + np.sum(minp_null <= p_obs[vmin] + 1e-15)) / (N + 1)), vmin


def nivel_mas_estricto(obs: np.ndarray) -> str | None:
    for n in NIVELES:
        if any(obs[vi(n, t)] > 0 for t in TOLS):
            return n
    return None


def detalle(f: Ficha, v: int) -> dict | None:
    """Mejor candidato observado para la variante v, en formato legible (posiciones 1-indexadas)."""
    nivel, t = VARIANTES[v]
    V = f.values[None, :]
    mejor = None
    with np.errstate(invalid="ignore"):
        for par, tots in estructura(f.group_sizes):
            HA, HB = f.values[par.a0:par.a1], f.values[par.b0:par.b1]
            if np.isnan(HA).any() or np.isnan(HB).any():
                continue
            sA, sB = HA.sum(), HB.sum()
            opciones = [(None, None)] if nivel == "N3" else [
                (x.s1, x.s2) for x in tots if (nivel == "N2" or x.n1)]
            for s1, s2 in opciones:
                S1 = f.values[s1] if s1 is not None else 0.0
                S2 = f.values[s2] if s2 is not None else 0.0
                if np.isnan(S1) or np.isnan(S2):
                    continue
                A, B = sA + S1, sB + S2
                d = float(_rel(np.array(A), np.array(B)))
                e = float(_rel(np.array(S1), np.array(S2))) if s1 is not None else 0.0
                lim_a = S1 if s1 is not None else -np.inf
                lim_b = S2 if s2 is not None else -np.inf
                ca = [k for k in range(MIN_BLOQUE, len(HA) - MIN_BLOQUE + 1)
                      if HA[:k].sum() > HA[k:].sum() > lim_a]
                cb = [k for k in range(MIN_BLOQUE, len(HB) - MIN_BLOQUE + 1)
                      if HB[:k].sum() > HB[k:].sum() > lim_b]
                if not ca or not cb or d > t or e > t:
                    continue
                sc = 1 - d if nivel == "N3" else 1 - (d + e) / 2
                if mejor is None or sc > mejor["puntaje"]:
                    mejor = dict(variante=f"{nivel}@{t:.2f}", puntaje=sc, d=d, e=e, A=A, B=B,
                                 HA=f"{par.a0 + 1}-{par.a1}", HB=f"{par.b0 + 1}-{par.b1}",
                                 S1=(s1 + 1) if s1 is not None else None,
                                 S2=(s2 + 1) if s2 is not None else None,
                                 valS1=S1 if s1 is not None else None,
                                 valS2=S2 if s2 is not None else None,
                                 cortes_a=ca, cortes_b=cb, sumHA=sA, sumHB=sB)
    return mejor
