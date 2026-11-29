// Web Worker: analiza una porción de tareas con el detector integrado.
// Cada tarea: { id, valores, grupos, nPerm, sem? }. Devuelve { id, p, lente, forma }.
import { analizar } from "./detector.js";

self.onmessage = ({ data }) => {
  for (const t of data.tareas) {
    const sem = t.sem ?? [...t.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 20261128);
    const r = analizar({ valores: Float64Array.from(t.valores), grupos: t.grupos }, t.nPerm, sem);
    self.postMessage({ tipo: "uno", id: t.id, p: r.p, lente: r.lente, forma: r.forma });
  }
  self.postMessage({ tipo: "fin" });
};
