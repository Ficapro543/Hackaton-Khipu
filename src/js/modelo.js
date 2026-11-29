// Modelo etnohistórico de Huánuco (QU1001): visita a los chupaychu, 1549.
// Valores de la reconstrucción de Alejo Rojas y de la traducción de John Murra del mismo documento.
// No contiene datos del corpus arqueológico.

export const ROJAS = {
  nombre: "Lectura de Rojas",
  valores: [400, 400, 150, 150, 200, 200, 120, 60, 120, 60, 400, 40, 240, 40, 40, 40, 60, 40, 40, 40, 40, 68, 40, 40, 500, 500],
  grupos: [6, 15, 3, 1, 1],
};

export const MURRA = {
  nombre: "Lectura de Murra",
  valores: [400, 400, 150, 150, 10, 200, 200, 20, 120, 60, 400, 40, 240, 40, 40, 60, 60, 40, 40, 40, 40, 68, 80, 40, 500, 500],
  grupos: [8, 13, 3, 1, 1],
};

// Seis categorías de la reconstrucción de Rojas (cuerdas, 1 = primera).
export const CATEGORIAS = [
  { id: "A", nombre: "Estatal 1", desde: 1, hasta: 2, color: "#c41e3a",
    texto: "Paredes y chacras en el Cusco: 400 + 400 (un total de 800 dividido en dos)." },
  { id: "B", nombre: "Estatal 2", desde: 3, hasta: 6, color: "#d9a21b",
    texto: "Yanaconas de Huayna Cápac y guarda de Tupa Inca (150 + 150); mitmas a Chachapoyas y a Quito (200 + 200)." },
  { id: "C", nombre: "Local 1", desde: 7, hasta: 12, color: "#3a5aa8",
    texto: "Extractores (oro, plata, plumas, miel) y tejedores con tintoreros (400 + 40)." },
  { id: "D", nombre: "Local 2", desde: 13, hasta: 21, color: "#7f9c3c",
    texto: "Pastores (240), productores de alimentos (maíz, ají, sal, coca), cazadores y artesanos." },
  { id: "E", nombre: "Cierre estatal", desde: 25, hasta: 25, color: "#efe3cc",
    texto: "500 para ir a la guerra con el Inka y cargar sus hamacas." },
  { id: "F", nombre: "Cierre local", desde: 26, hasta: 26, color: "#b88a5a",
    texto: "500 para sembrar sin salir de su tierra." },
];

export const FUERA = { desde: 22, hasta: 24,
  texto: "Cuerdas de tambo y de las vírgenes del Inka: quedan fuera de las sumas." };

export const PERFIL = [800, 700, 800, 580, 500, 500];   // A-F
export const PERFIL_MURRA = [800, 730, 620, 600, 500, 500];

// Resultados del equipo (sin datos del corpus: solo códigos de catálogo, procedencia y estadísticos).
export const CANDIDATOS = [
  { codigo: "QU0118", museo: "Ethnologisches Museum, Berlín", sitio: "Marquez", cuerdas: 29, p: 0.0132,
    pruebas: [3, 4], rotas: "1 de 18", especifico: "7.º de 180", destacado: true,
    lectura: "El más sólido: su reparto calza con el orden real de Huánuco mejor que con 173 de 179 reordenamientos, con números del orden del modelo y casi sin cuerdas rotas." },
  { codigo: "QU0155", museo: "Ethnologisches Museum, Berlín", sitio: "Ica", cuerdas: 30, p: 0.0145,
    pruebas: [1, 4], rotas: "1 de 10", especifico: "101.º de 180",
    lectura: "Aparece con las dos formas de leer las cuerdas sin nudos, pero su parecido es solo numérico: calza igual con otros órdenes." },
  { codigo: "QU0485", museo: "Complejo arqueológico Inkawasi, Cañete", sitio: "Inkawasi", cuerdas: 211, p: 0.0151,
    pruebas: [2, 3], rotas: "5 de 10", especifico: "86.º de 180",
    lectura: "Dos secciones que suman igual (195 y 195) en un centro administrativo inca; la mitad de esas cuerdas están rotas." },
  { codigo: "QU0432", museo: "Ethnologisches Museum, Berlín", sitio: "Pisco", cuerdas: 71, p: 0.0313,
    pruebas: [3, 4], rotas: "3 de 21", especifico: "1.º de 180",
    lectura: "El parecido más específico del corpus: calza con el orden real mejor que con cualquier otro. Sus números son muy chicos." },
  { codigo: "QU0198", museo: "Ethnologisches Museum, Berlín", sitio: "sin procedencia", cuerdas: 32, p: 0.0334,
    pruebas: [1, 4], rotas: "0 de 15", especifico: "15.º de 180",
    lectura: "Sin cuerdas rotas y aparece una sola vez en el quipu, pero con números chicos y poco específico." },
];

export const VALIDACION = {
  etiquetas: ["sin error", "10 %", "20 %", "30 %"],
  series: [
    { nombre: "Lectura de Rojas", color: "#c41e3a", v: [1.0, 1.0, 0.97, 0.93] },
    { nombre: "Lectura de Murra", color: "#d9a21b", v: [0.98, 0.93, 0.92, 0.78] },
    { nombre: "Reparto distinto", color: "#7f9c3c", v: [0.93, 0.93, 0.85, null] },
  ],
  falsasAlarmas: 0.033,
  corpus: { observados: 13, total: 281, esperados: 14 },
};
