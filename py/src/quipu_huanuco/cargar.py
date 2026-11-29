"""Carga de fichas (nivel 1) desde el corpus y desde el modelo de Huánuco.

Una *ficha* es un registro KH de un quipu: (quipu_id, record_index).
Solo se usan cuerdas de nivel 1, ordenadas por recorded_order (firma.md §3).
"""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parents[2]
CORPUS = RAIZ / "datos" / "corpus" / "medium" / "quipus.sqlite"
MODELO = RAIZ / "datos" / "huanuco_QU1001" / "quipus.sqlite"


@dataclass
class Ficha:
    """Cuerdas de nivel 1 de una ficha, en orden.

    values: valor de cada cuerda; NaN si no hay valor (vacío ≠ 0).
    status: value_status de cada cuerda (available, no_knots, ...).
    colors: color_pattern de cada cuerda (None si falta).
    group_sizes: tamaño de cada grupo registrado, en orden.
    """

    ficha_id: str
    values: np.ndarray
    status: list[str]
    colors: list[str | None]
    group_sizes: list[int]

    def __post_init__(self) -> None:
        n = len(self.values)
        if not (len(self.status) == len(self.colors) == n == sum(self.group_sizes)):
            raise ValueError(f"{self.ficha_id}: longitudes inconsistentes")

    @property
    def n(self) -> int:
        return len(self.values)

    @property
    def available(self) -> np.ndarray:
        return np.array([s == "available" for s in self.status])


def grupos_desde_ids(group_ids: list) -> list[int]:
    """Tamaños de las corridas consecutivas de un mismo okr_group_id."""
    tamaños: list[int] = []
    previo = object()
    for g in group_ids:
        if g == previo and g is not None:
            tamaños[-1] += 1
        else:
            tamaños.append(1)
        previo = g
    return tamaños


SIN_NUDOS_CERO = False
"""Lectura oficial desde la Ronda 13 (X29-X31): una cuerda `no_knots` vale 0. Por defecto sigue apagada para que los
experimentos anteriores (E1-X28) se reproduzcan tal cual; la activan `usar_sin_nudos_cero()`, la demo y las láminas."""


def usar_sin_nudos_cero(activar: bool = True) -> None:
    global SIN_NUDOS_CERO
    SIN_NUDOS_CERO = activar


def _ficha_desde_filas(ficha_id: str, filas: list[tuple], group_sizes: list[int] | None = None) -> Ficha:
    if SIN_NUDOS_CERO:
        filas = [(0 if s == "no_knots" else v, "available" if s == "no_knots" else s, c, g) for v, s, c, g in filas]
    values = np.array(
        [float(v) if (v is not None and s == "available") else np.nan for v, s, _, _ in filas]
    )
    status = [s for _, s, _, _ in filas]
    colors = [c if c else None for _, _, c, _ in filas]
    if group_sizes is None:
        group_sizes = grupos_desde_ids([g for _, _, _, g in filas])
    return Ficha(ficha_id, values, status, colors, group_sizes)


_SQL_FICHA = """
SELECT total_value, value_status, color_pattern, okr_group_id
FROM cord
WHERE quipu_id = ? AND record_index = ? AND okr_level = 1
ORDER BY recorded_order, cord_id
"""


def cargar_ficha(quipu_id: str, record_index: int = 1, db: Path = CORPUS) -> Ficha:
    with sqlite3.connect(db) as con:
        filas = con.execute(_SQL_FICHA, (quipu_id, record_index)).fetchall()
    return _ficha_desde_filas(f"{quipu_id}#{record_index}", filas)


def listar_fichas(db: Path = CORPUS) -> list[tuple[str, int]]:
    """Todas las fichas con al menos una cuerda de nivel 1."""
    with sqlite3.connect(db) as con:
        return con.execute(
            "SELECT DISTINCT quipu_id, record_index FROM cord WHERE okr_level = 1 "
            "ORDER BY quipu_id, record_index"
        ).fetchall()


# --- Modelo de Huánuco -------------------------------------------------------

# Grupos de la ficha física de Rojas (1-6, 7-21) + CSV para 22-26 (firma.md §3).
GRUPOS_ROJAS = [6, 15, 3, 1, 1]


def modelo_rojas(db: Path = MODELO, grupos: list[int] | None = None) -> Ficha:
    """QU1001 tal como lo publica la organización, con los grupos de la ficha física.

    `grupos` permite probar agrupaciones alternativas (p. ej. 22-26 en un solo grupo: [6, 15, 5]).
    """
    with sqlite3.connect(db) as con:
        filas = con.execute(
            "SELECT total_value, value_status, color_pattern, NULL FROM cord "
            "WHERE quipu_id = 'QU1001' AND okr_level = 1 ORDER BY recorded_order"
        ).fetchall()
    return _ficha_desde_filas("QU1001-Rojas", filas, grupos or GRUPOS_ROJAS)


# Valores de la traducción de Murra (lecturas/visita_1549_chupaychu.md).
# Cuerda 16: "60 y a veces 45" → 60. Cuerda 23: 80. Sin colores (el texto no los da).
VALORES_MURRA = [400, 400, 150, 150, 10, 200, 200, 20,                        # 1-8 estatal
                 120, 60, 400, 40, 240, 40, 40, 60, 60, 40, 40, 40, 40,       # 9-21 local
                 68, 80, 40,                                                  # 22-24 fuera
                 500, 500]                                                    # 25, 26
GRUPOS_MURRA = [8, 13, 3, 1, 1]


def modelo_murra() -> Ficha:
    n = len(VALORES_MURRA)
    return Ficha("QU1001-Murra", np.array(VALORES_MURRA, dtype=float),
                 ["available"] * n, [None] * n, GRUPOS_MURRA)
