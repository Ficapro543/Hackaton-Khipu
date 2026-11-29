// Dibujo de un quipu en SVG: cuerda principal, colgantes con nudos agrupados por posición decimal,
// separación entre grupos y bandas de color para las categorías.

const NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

// Nudos de un valor: millares, centenas, decenas (nudos simples) y unidades (nudo largo).
function digitos(v) {
  const s = String(Math.max(0, Math.round(v))).padStart(4, "0").slice(-4);
  return s.split("").map(Number);
}

/**
 * dibujar(svg, { valores, grupos, bandas, resaltar, etiquetas, onHover })
 * bandas: [{ desde, hasta, color, id }] en cuerdas 1-indexadas.
 * resaltar: { desde, hasta } (0-indexado, exclusivo) para marcar un tramo escondido.
 */
export function dibujar(svg, { valores, grupos, bandas = [], resaltar = null, etiquetas = false, onHover = null, alto = 230 }) {
  svg.innerHTML = "";
  const n = valores.length;
  const gap = 14;
  const ancho = Math.max(620, n * 22 + grupos.length * gap + 40);
  const paso = (ancho - 40 - (grupos.length - 1) * gap) / n;
  svg.setAttribute("viewBox", `0 0 ${ancho} ${alto}`);
  const xs = [];
  let x = 20, i = 0;
  grupos.forEach((g, gi) => {
    for (let j = 0; j < g; j++, i++) { xs.push(x + paso / 2); x += paso; }
    if (gi < grupos.length - 1) x += gap;
  });
  const top = 26;
  for (const b of bandas) {
    const a = xs[b.desde - 1], z = xs[b.hasta - 1];
    if (a === undefined || z === undefined) continue;
    el("rect", { x: a - paso / 2 + 1, y: top + 4, width: z - a + paso - 2, height: alto - top - 30, rx: 6,
      fill: b.color, opacity: 0.16 }, svg);
    const t = el("text", { x: (a + z) / 2, y: alto - 8, class: "eje", fill: b.color }, svg);
    t.textContent = b.id;
  }
  if (resaltar) {
    const a = xs[resaltar.desde], z = xs[resaltar.desde + resaltar.largo - 1];
    el("rect", { x: a - paso / 2, y: top + 2, width: z - a + paso, height: alto - top - 26, rx: 6,
      fill: "none", stroke: "#8c3b2b", "stroke-width": 2, "stroke-dasharray": "5 4" }, svg);
  }
  el("line", { x1: 8, y1: top, x2: ancho - 8, y2: top, class: "principal" }, svg);
  const vmax = Math.max(1, ...valores);
  valores.forEach((v, k) => {
    const largo = 40 + (alto - top - 80) * Math.log1p(v) / Math.log1p(vmax);
    const g = el("g", { class: "cuerda", tabindex: 0 }, svg);
    el("line", { x1: xs[k], y1: top, x2: xs[k], y2: top + largo, class: "colgante" }, g);
    digitos(v).forEach((d, pos) => {
      if (!d) return;
      const y0 = top + 14 + pos * ((largo - 18) / 4);
      if (pos === 3) {
        el("rect", { x: xs[k] - 3, y: y0, width: 6, height: 4 + d * 1.6, rx: 2, class: "nudo" }, g);
      } else {
        for (let q = 0; q < d; q++) el("circle", { cx: xs[k], cy: y0 + q * 3.2, r: 2.1, class: "nudo" }, g);
      }
    });
    if (etiquetas) {
      const t = el("text", { x: xs[k], y: top + largo + 13, class: "valor" }, g);
      t.textContent = v;
    }
    if (onHover) {
      g.addEventListener("mouseenter", () => onHover(k, v));
      g.addEventListener("focus", () => onHover(k, v));
    }
  });
}
