// Demostración en vivo: se sube el cords.csv de la edición Medium (se lee solo en el navegador, no se envía a
// ningún servidor). Versión rápida: un quipu, 300 desórdenes. Versión completa: todo el corpus, 1000 desórdenes.
import { leerCords, leerQuipus, analizar } from "./detector.js";
import { KhipuVivo } from "./khipu-vivo.js";
import { CATEGORIAS } from "./modelo.js";

const $ = (s) => document.querySelector(s);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const OBJ = [800, 700, 800, 580, 500, 500];
// Candidatos que la respuesta oficial excluye por tener más de la mitad de sus cuerdas rotas (edición Large).
const ROTAS = { "QU0049#1": "6 de 10 cuerdas rotas", "QU0491#1": "13 de 13 cuerdas rotas" };
let fichas = [], meta = new Map(), vivo = null, trabajadores = [];

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function cargarArchivos(lista) {
  const archivos = [...lista];
  const cords = archivos.find((f) => /cord/i.test(f.name)) || archivos[0];
  const quipus = archivos.find((f) => f !== cords && /quipu/i.test(f.name));
  $("#d-estado").textContent = `Leyendo ${cords.name}…`;
  try {
    fichas = leerCords(await cords.text());
    if (quipus) meta = leerQuipus(await quipus.text());
  } catch (e) { $("#d-estado").textContent = e.message; return; }
  const ev = fichas.filter((f) => f.evaluable);
  $("#d-estado").innerHTML = `<b>${fichas.length}</b> fichas leídas · <b>${ev.length}</b> evaluables (≥ 4 grupos y ≥ 10 cuerdas)` +
    (quipus ? " · con museo y procedencia" : "") + ". Nada sale de esta computadora.";
  $("#d-lista").innerHTML = ev.map((f) => `<option value="${f.id}">`).join("");
  $("#d-paneles").hidden = false;
  if (!$("#d-quipu").value) $("#d-quipu").value = ev.find((f) => f.id === "QU0118#1") ? "QU0118#1" : ev[0]?.id || "";
}

/* ---------- versión rápida ---------- */
function colores(f, mejor) {
  const c = Array(f.n).fill("#8d7a63");
  if (!mejor) return c;
  const pinta = (a, b, col) => { for (let i = a; i < b; i++) c[i] = col; };
  const col = Object.fromEntries(CATEGORIAS.map((k) => [k.id, k.color]));
  ["A", "B", "C", "D"].forEach((k) => pinta(mejor.pos[k][0], mejor.pos[k][1], col[k]));
  c[mejor.pos.E] = col.E; c[mejor.pos.F] = col.F;
  return c;
}

function barras(mejor) {
  if (!mejor) return `<p class="nota">Este quipu no tiene la estructura completa de seis categorías.</p>`;
  const tq = mejor.sumas.reduce((a, b) => a + b, 0), th = OBJ.reduce((a, b) => a + b, 0);
  return `<div class="seis">${CATEGORIAS.map((k, i) => {
    const q = mejor.sumas[i] / tq, h = OBJ[i] / th;
    return `<div class="col-seis"><div class="par"><i style="height:${h * 300}%" class="huanuco"></i><i style="height:${q * 300}%;background:${k.color}"></i></div><b>${k.id}</b><span>${Math.round(mejor.sumas[i])}</span></div>`;
  }).join("")}</div><p class="nota">Gris: reparto de Huánuco · color: el quipu subido (alturas = proporción del total).</p>`;
}

function histograma(nulos, real, hasta) {
  const B = 24, W = 1000, H = 170, cuentas = Array(B).fill(0);
  for (let i = 0; i < hasta; i++) cuentas[Math.min(B - 1, Math.floor(nulos[i] * B))]++;
  const max = Math.max(8, ...cuentas);
  let s = cuentas.map((c, i) => { const h = (H - 40) * c / max;
    return `<rect x="${30 + i * (W - 60) / B}" y="${H - 26 - h}" width="${(W - 60) / B - 4}" height="${h}" rx="3" class="barra-h"/>`; }).join("");
  s += `<text x="30" y="${H - 6}" class="eje" style="text-anchor:start">0 · nada parecido</text><text x="${W - 30}" y="${H - 6}" class="eje" style="text-anchor:end">1 · idéntico</text>`;
  if (hasta === nulos.length && real > 0) {
    const x = 30 + real * (W - 60);
    s += `<line x1="${x}" y1="6" x2="${x}" y2="${H - 26}" class="real"/><text x="${x > W - 240 ? x - 8 : x + 8}" y="20" class="eje real-t" style="text-anchor:${x > W - 240 ? "end" : "start"}">quipu real · ${real.toFixed(2)}</text>`;
  }
  $("#d-hist").setAttribute("viewBox", `0 0 ${W} ${H}`);
  $("#d-hist").innerHTML = s;
  $("#d-contador").textContent = hasta;
}

async function rapida() {
  const id = $("#d-quipu").value.trim().toUpperCase().replace(/^(QU\d{4})$/, "$1#1");
  const f = fichas.find((x) => x.id === id);
  if (!f) { $("#d-veredicto").textContent = "No encuentro ese quipu en el CSV. Escribe un código como QU0118."; return; }
  $("#d-rapida").disabled = true;
  $("#d-veredicto").className = "veredicto"; $("#d-veredicto").textContent = "Analizando…";
  await new Promise((r) => setTimeout(r, 30));
  const r = analizar(f, 300, 20261128);
  const m = meta.get(f.quipu);
  $("#d-titulo").innerHTML = `<b>${esc(f.id)}</b> · ${f.n} cuerdas · ${f.grupos.length} grupos${m ? ` · ${esc(m.museo)}${m.sitio ? ` · ${esc(m.sitio)}` : ""}` : ""}`;
  const opts = { valores: Array.from(f.valores, (x) => (Number.isNaN(x) ? 0 : x)), grupos: f.grupos, colores: colores(f, r.mejor), ritmo: Math.min(55, 2200 / f.n) };
  if (!vivo) vivo = new KhipuVivo($("#d-khipu"), opts); else vivo.armar(opts);
  $("#d-barras").innerHTML = barras(r.mejor);
  const nul = r.nulForma || [];
  for (let k = 0; k <= nul.length; k += reduce ? nul.length || 1 : 10) { histograma(nul, r.forma, Math.min(k, nul.length)); await new Promise((res) => setTimeout(res, 25)); }
  histograma(nul, r.forma, nul.length);
  const v = $("#d-veredicto");
  if (r.p >= 1) { v.className = "veredicto no"; v.innerHTML = "<b>Sin la estructura del modelo.</b> El detector no encuentra dos secciones y dos cierres comparables."; }
  else {
    v.className = `veredicto ${r.p <= 0.05 ? "si" : "no"}`;
    v.innerHTML = `${r.p <= 0.05 ? "<b>No parece casualidad.</b>" : "<b>Puede ser casualidad.</b>"} Parecido de seis categorías ${r.forma.toFixed(2)} · probabilidad de azar <b>1 en ${Math.round(1 / r.p)}</b> (p = ${r.p.toFixed(3)}, lente: ${esc(r.lente)}).` +
      (ROTAS[f.id] ? ` <br>Ojo: en la respuesta oficial se excluye por ${ROTAS[f.id]}.` : "") +
      `<br><span class="nota">Versión rápida: 300 desórdenes. El resultado oficial usa 1000 a 10 000.</span>`;
  }
  $("#d-rapida").disabled = false;
}

/* ---------- versión completa ---------- */
function completa() {
  const ev = fichas.filter((f) => f.evaluable).sort((a, b) => b.n - a.n);
  const nT = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
  const porciones = Array.from({ length: nT }, () => []);
  ev.forEach((f, i) => porciones[i % nT].push({ id: f.id, valores: Array.from(f.valores), grupos: f.grupos }));
  const res = [], t0 = performance.now();
  let terminados = 0;
  $("#d-completa").disabled = true; $("#d-detener").hidden = false;
  $("#d-res-completa").innerHTML = "";
  trabajadores = porciones.map((p) => {
    const w = new Worker(new URL("./trabajador.js", import.meta.url), { type: "module" });
    w.onmessage = ({ data }) => {
      if (data.tipo === "uno") {
        res.push(data);
        const k = res.length / ev.length, seg = (performance.now() - t0) / 1000;
        $("#d-barra").style.width = `${k * 100}%`;
        $("#d-progreso").textContent = `${res.length} de ${ev.length} quipus · ${Math.round(seg)} s` + (k > 0.05 ? ` · faltan ~${Math.round(seg / k - seg)} s` : "");
      } else if (++terminados === trabajadores.length) mostrarCompleta(res, ev.length);
    };
    w.postMessage({ fichas: p, nPerm: 1000 });
    return w;
  });
}

function mostrarCompleta(res, total) {
  trabajadores = [];
  $("#d-completa").disabled = false; $("#d-detener").hidden = true;
  const con = res.filter((r) => r.p < 1).sort((a, b) => a.p - b.p || b.forma - a.forma);
  const k = con.filter((r) => r.p <= 0.05).length, esp = 0.05 * con.length;
  const oficial = ["QU0118#1", "QU0155#1", "QU0485#1", "QU0432#1", "QU0198#1"];   // respuesta oficial (10 000 desórdenes)
  const p118 = con.findIndex((r) => r.id === "QU0118#1") + 1;
  const fila = (r, i) => `<tr class="${oficial.includes(r.id) ? "top" : ""}"><td>${i + 1}</td><td><b>${esc(r.id)}</b>${ROTAS[r.id] ? `<br><span class="nota">excluido: ${ROTAS[r.id]}</span>` : ""}</td>
    <td>${esc(meta.get(r.id.split("#")[0])?.sitio || "")}</td><td>${r.p.toFixed(3)}</td><td>1 en ${Math.round(1 / r.p)}</td><td>${esc(r.lente)}</td><td>${r.forma.toFixed(2)}</td></tr>`;
  $("#d-res-completa").innerHTML = `
    <div class="cifras-demo"><div><b>${k}</b><span>quipus con p ≤ 0.05 de ${con.length} con estructura</span></div>
      <div><b>${esp.toFixed(1)}</b><span>esperados por azar</span></div><div><b>${p118 ? `${p118}.º` : "—"}</b><span>puesto de QU0118, nuestro mejor candidato</span></div></div>
    <p class="nota">Resaltada: la lista oficial, fijada con 10 000 desórdenes y sin los candidatos montados sobre cuerdas rotas. Con 1000 desórdenes el orden puede variar un poco.</p>
    <div class="tabla"><table><thead><tr><th>#</th><th>Quipu</th><th>Procedencia</th><th>p</th><th>Azar</th><th>Lente</th><th>Seis cat.</th></tr></thead>
    <tbody>${con.slice(0, 15).map(fila).join("")}</tbody></table></div>
    <button id="d-descargar" class="btn-ghost">Descargar resultados (CSV)</button>`;
  $("#d-descargar").addEventListener("click", () => {
    const csv = "ficha,p,lente,forma\n" + con.map((r) => `${r.id},${r.p},${r.lente},${r.forma}`).join("\n");
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: "resultados_detector.csv" });
    a.click();
  });
}

export function iniciarDemo() {
  const zona = $("#d-zona"), input = $("#d-archivo");
  zona.addEventListener("click", () => input.click());
  zona.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
  input.addEventListener("change", () => input.files.length && cargarArchivos(input.files));
  ["dragenter", "dragover"].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.add("encima"); }));
  ["dragleave", "drop"].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.remove("encima"); }));
  zona.addEventListener("drop", (e) => e.dataTransfer.files.length && cargarArchivos(e.dataTransfer.files));
  document.querySelectorAll("[data-pestana]").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("[data-pestana]").forEach((x) => x.classList.toggle("activo", x === b));
    $("#d-p-rapida").hidden = b.dataset.pestana !== "rapida";
    $("#d-p-completa").hidden = b.dataset.pestana !== "completa";
  }));
  $("#d-rapida").addEventListener("click", rapida);
  $("#d-quipu").addEventListener("keydown", (e) => { if (e.key === "Enter") rapida(); });
  $("#d-completa").addEventListener("click", completa);
  $("#d-detener").addEventListener("click", () => {
    trabajadores.forEach((w) => w.terminate()); trabajadores = [];
    $("#d-completa").disabled = false; $("#d-detener").hidden = true; $("#d-progreso").textContent += " · detenido";
  });
  document.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() === "d" && !/input|textarea|select/i.test(document.activeElement.tagName)) {
      $("#demo").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
    }
  });
}
