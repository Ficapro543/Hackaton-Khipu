// Web Worker de la versión completa: analiza una porción de fichas con el detector integrado.
import { analizar } from "./detector.js";

self.onmessage = ({ data }) => {
  const { fichas, nPerm } = data;
  for (const f of fichas) {
    const sem = [...f.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 20261128);
    const r = analizar({ valores: Float64Array.from(f.valores), grupos: f.grupos }, nPerm, sem);
    self.postMessage({ tipo: "uno", id: f.id, p: r.p, lente: r.lente, forma: r.forma });
  }
  self.postMessage({ tipo: "fin" });
};
