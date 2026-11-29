// Demostración en vivo: se sube el cords.csv de la edición Medium (se lee solo en el navegador, no se envía a
// ningún servidor). Versión rápida: un quipu, 300 desórdenes. Versión completa: todo el corpus, 1000 desórdenes.
import { leerCords, leerQuipus, analizar, estadisticos, especificidad, seRepite, esconder, bh, semilla, leerRotas, posicionesCandidato, contarRotas } from "./detector.js";
import { KhipuVivo } from "./khipu-vivo.js";
import { CATEGORIAS, ROJAS, MURRA } from "./modelo.js";

const $ = (s) => document.querySelector(s);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const OBJ = [800, 700, 800, 580, 500, 500];
// Candidatos que la respuesta oficial excluye por tener más de la mitad de sus cuerdas rotas (edición Large).
const ROTAS = { "QU0049#1": "6 de 10 cuerdas rotas", "QU0491#1": "13 de 13 cuerdas rotas" };
let fichas = [], meta = new Map(), vivo = null, trabajadores = [], rotasLarge = null;

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function cargarArchivos(lista) {
  const archivos = [...lista];
  const okr = archivos.find((f) => /okr_cord/i.test(f.name));
  const cords = archivos.find((f) => f !== okr && /cords?\.csv$/i.test(f.name)) || archivos.find((f) => f !== okr);
  const quipus = archivos.find((f) => f !== cords && f !== okr && /quipu/i.test(f.name));
  $("#d-estado").textContent = `Leyendo ${cords.name}…`;
  try {
    fichas = leerCords(await cords.text());
    if (quipus) meta = leerQuipus(await quipus.text());
    if (okr) { $("#d-estado").textContent = "Leyendo la edición Large (okr_cord.csv)…"; rotasLarge = leerRotas(await okr.text()); }
  } catch (e) { $("#d-estado").textContent = e.message; return; }
  const ev = fichas.filter((f) => f.evaluable);
  $("#d-estado").innerHTML = `<b>${fichas.length}</b> fichas leídas · <b>${ev.length}</b> evaluables (≥ 4 grupos y ≥ 10 cuerdas)` +
    (quipus ? " · con museo y procedencia" : "") + (rotasLarge ? ` · <b>edición Large</b>: ${rotasLarge.size} cuerdas rotas, se revisan en vivo` : " · sin la edición Large: las cuerdas rotas usan el dato oficial") + ". Nada sale de esta computadora.";
  $("#d-lista").innerHTML = ev.map((f) => `<option value="${f.id}">`).join("");
  $("#d-paneles").hidden = false;
  if (!$("#d-quipu").value) $("#d-quipu").value = ev.find((f) => f.id === "QU0118#1") ? "QU0118#1" : ev[0]?.id || "";
}


/** Cuerdas rotas del candidato: en vivo con la edición Large, o el dato oficial si no se subió. */
function estadoRotas(f, lente) {
  if (rotasLarge && f) {
    const c = contarRotas(f, posicionesCandidato(f, lente), rotasLarge);
    return { texto: `${c.rotas} de ${c.cuerdas} cuerdas rotas`, excluido: c.cuerdas > 0 && c.rotas / c.cuerdas > 0.5, vivo: true };
  }
  return ROTAS[f?.id] ? { texto: ROTAS[f.id], excluido: true, vivo: false } : { texto: "", excluido: false, vivo: false };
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
      (() => { const e = estadoRotas(f, r.lente); return e.texto ? `<br>Cuerdas del candidato: ${e.texto}${e.vivo ? " (edición Large, en vivo)" : ""}${e.excluido ? " → <b>se excluye</b> (más de la mitad rotas)." : "."}` : ""; })() +
      `<br><span class="nota">Versión rápida: 300 desórdenes. El resultado oficial usa 1000 a 10 000.</span>`;
  }
  $("#d-rapida").disabled = false;
}

/* ---------- ejecución en paralelo (Web Workers) ---------- */
const OFICIAL = { "QU0118#1": 0.0132, "QU0155#1": 0.0145, "QU0485#1": 0.0151, "QU0432#1": 0.0313, "QU0198#1": 0.0334 };
const LISTA_OFICIAL = Object.keys(OFICIAL);

function enParalelo(tareas, alAvanzar) {
  return new Promise((resolver) => {
    const nT = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
    const porciones = Array.from({ length: nT }, () => []);
    [...tareas].sort((a, b) => b.valores.length - a.valores.length).forEach((t, i) => porciones[i % nT].push(t));
    const res = [];
    let fin = 0;
    trabajadores = porciones.filter((p) => p.length).map((p, _, todas) => {
      const w = new Worker(new URL("./trabajador.js", import.meta.url), { type: "module" });
      w.onmessage = ({ data }) => {
        if (data.tipo === "uno") { res.push(data); alAvanzar(res.length, tareas.length); }
        else if (++fin === todas.length) { trabajadores = []; resolver(res); }
      };
      w.postMessage({ tareas: p });
      return w;
    });
  });
}

function progreso(prefijo, t0) {
  return (k, n) => {
    const seg = (performance.now() - t0) / 1000, f = k / n;
    $("#d-barra").style.width = `${f * 100}%`;
    $("#d-progreso").textContent = `${prefijo}: ${k} de ${n} · ${Math.round(seg)} s` + (f > 0.05 && f < 1 ? ` · faltan ~${Math.round(seg / f - seg)} s` : "");
  };
}

const tareaDe = (f, nPerm, extra = {}) => ({ id: f.id, valores: Array.from(f.valores), grupos: f.grupos, nPerm, ...extra });

function tablaRanking(con, conOficial) {
  const fila = (r, i) => `<tr class="${r.oficialVivo ? "top" : ""}"><td>${i + 1}</td><td><b>${esc(r.id)}</b>${r.rot?.texto ? `<br><span class="nota">${r.rot.excluido ? "excluido: " : ""}${r.rot.texto}</span>` : ""}</td>
    <td>${esc(meta.get(r.id.split("#")[0])?.sitio || "")}</td><td>${r.p.toFixed(3)} · 1 en ${Math.round(1 / r.p)}</td>
    ${conOficial ? `<td>${OFICIAL[r.id] ? `${OFICIAL[r.id].toFixed(3)} · 1 en ${Math.round(1 / OFICIAL[r.id])}` : ""}</td>` : ""}
    <td>${esc(r.lente)}</td><td>${r.forma.toFixed(2)}</td>${r.extra ?? ""}</tr>`;
  return `<div class="tabla"><table><thead><tr><th>#</th><th>Quipu</th><th>Procedencia</th><th>p en vivo</th>${conOficial ? "<th>p oficial (10 000)</th>" : ""}<th>Lente</th><th>Seis cat.</th>${con[0]?.extraCab ?? ""}</tr></thead>
    <tbody>${con.map(fila).join("")}</tbody></table></div>`;
}

function descargar(con) {
  const csv = "ficha,p,lente,forma\n" + con.map((r) => `${r.id},${r.p},${r.lente},${r.forma}`).join("\n");
  Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: "resultados_detector.csv" }).click();
}

function bloquear(si) {
  ["#d-completa", "#d-absoluta"].forEach((s) => { $(s).disabled = si; });
  $("#d-detener").hidden = !si;
}

/* ---------- versión completa ---------- */
async function completa() {
  const ev = fichas.filter((f) => f.evaluable);
  bloquear(true); $("#d-res-completa").innerHTML = "";
  const res = await enParalelo(ev.map((f) => tareaDe(f, 1000)), progreso("Proceso completo", performance.now()));
  bloquear(false);
  const con = res.filter((r) => r.p < 1).sort((a, b) => a.p - b.p || b.forma - a.forma);
  const k = con.filter((r) => r.p <= 0.05).length;
  const p118 = con.findIndex((r) => r.id === "QU0118#1") + 1;
  let n = 0;
  for (const r of con.slice(0, 20)) { r.rot = estadoRotas(fichas.find((f) => f.id === r.id), r.lente); if (!r.rot.excluido && n < 5) { r.oficialVivo = true; n++; } }
  $("#d-res-completa").innerHTML = `
    <div class="cifras-demo"><div><b>${k}</b><span>quipus con p ≤ 0.05 de ${con.length} con estructura</span></div>
      <div><b>${(0.05 * con.length).toFixed(1)}</b><span>esperados por azar</span></div>
      <div><b>${p118 ? `${p118}.º` : "—"}</b><span>puesto de QU0118, nuestro mejor candidato</span></div></div>
    <p class="nota">Resaltados: los cinco primeros sin cuerdas rotas de más (la regla oficial). El p en vivo usa 1000 desórdenes y varía un poco en cada corrida
      (margen ≈ ±0.004 cerca de 0.013); el oficial usa 10 000 (margen ≈ ±0.001).</p>
    ${tablaRanking(con.slice(0, 12), true)}
    <button id="d-descargar" class="btn-ghost">Descargar resultados (CSV)</button>`;
  $("#d-descargar").addEventListener("click", () => descargar(con));
}

/* ---------- versión absoluta: proceso completo + validaciones ---------- */
async function absoluta() {
  const ev = fichas.filter((f) => f.evaluable);
  bloquear(true); $("#d-res-completa").innerHTML = "";
  const t0 = performance.now();
  // 1. Patrones escondidos: el modelo (Rojas y Murra, 0-30 % de error) en 60 quipus reales; y falsas alarmas.
  const rnd = semilla(37);
  const huespedes = [...ev].sort(() => rnd() - 0.5).slice(0, 60);
  const tareasV = [];
  huespedes.forEach((h, hi) => {
    tareasV.push(tareaDe(h, 500, { id: `nada|${hi}`, sem: 1000 + hi }));
    [["rojas", ROJAS], ["murra", MURRA]].forEach(([nom, mod], li) => [0, 0.1, 0.2, 0.3].forEach((sg, si) => {
      const f = esconder({ valores: Array.from(h.valores), grupos: h.grupos }, mod, sg, semilla(hi * 97 + li * 13 + si + 1));
      tareasV.push({ id: `${nom}|${sg}|${hi}`, valores: f.valores, grupos: f.grupos, nPerm: 500, sem: 5000 + hi * 31 + li * 7 + si });
    }));
  });
  const resV = await enParalelo(tareasV, progreso("1/3 · Patrones escondidos en 60 quipus", t0));
  const tasa = (pref) => { const g = resV.filter((r) => r.id.startsWith(pref)); return g.filter((r) => r.p <= 0.05).length / g.length; };
  // 2. Proceso completo (1000 desórdenes) y corrección por comparaciones múltiples.
  const res = await enParalelo(ev.map((f) => tareaDe(f, 1000)), progreso("2/3 · Proceso completo", t0));
  const con = res.filter((r) => r.p < 1);
  const q = bh(con.map((r) => r.p));
  // 3. 10 000 desórdenes para los quipus con p ≤ 0.10.
  const mejores = con.filter((r) => r.p <= 0.10).map((r) => fichas.find((f) => f.id === r.id));
  const res10 = await enParalelo(mejores.map((f) => tareaDe(f, 10000)), progreso("3/3 · 10 000 desórdenes para los mejores", t0));
  bloquear(false);
  // Específico y una sola vez (rápidos, en el hilo principal).
  res10.sort((a, b) => a.p - b.p || b.forma - a.forma);
  res10.forEach((r) => {
    const f = fichas.find((x) => x.id === r.id);
    const { mejor } = estadisticos(f.valores, f.grupos, undefined, true);
    const e = mejor ? especificidad(f.valores, f.grupos) : null;
    const rep = mejor ? seRepite(f.valores, f.grupos, mejor.pos.A[0]) : false;
    r.rot = estadoRotas(f, r.lente);
    r.extra = `<td>${e ? `${e.puesto}.º de ${e.de}` : "—"}</td><td>${mejor ? (rep ? "✗ se repite" : "✓") : "—"}</td>`;
    r.extraCab = "<th>Específico</th><th>Una sola vez</th>";
  });
  const lista = res10.filter((r) => !r.rot.excluido).slice(0, 5);
  lista.forEach((r) => { r.oficialVivo = true; });
  const igual = lista.every((r) => OFICIAL[r.id]) && lista.length === 5;
  const pct = (x) => `${Math.round(x * 100)} %`;
  const seg = Math.round((performance.now() - t0) / 1000);
  const k = con.filter((r) => r.p <= 0.05).length;
  $("#d-res-completa").innerHTML = `
    <h3>Validación: ¿el método encuentra el patrón cuando está?</h3>
    <div class="tabla"><table><thead><tr><th>Escondido</th><th>sin error</th><th>10 %</th><th>20 %</th><th>30 %</th></tr></thead><tbody>
      <tr><td>Lectura de Rojas</td>${[0, 0.1, 0.2, 0.3].map((s) => `<td>${pct(tasa(`rojas|${s}|`))}</td>`).join("")}</tr>
      <tr><td>Lectura de Murra</td>${[0, 0.1, 0.2, 0.3].map((s) => `<td>${pct(tasa(`murra|${s}|`))}</td>`).join("")}</tr>
    </tbody></table></div>
    <div class="cifras-demo">
      <div><b>${pct(tasa("nada|"))}</b><span>falsas alarmas en los 60 quipus sin nada escondido</span></div>
      <div><b>${k} / ${(0.05 * con.length).toFixed(1)}</b><span>quipus con p ≤ 0.05 frente a los esperados por azar (de ${con.length})</span></div>
      <div><b>${Math.min(...q).toFixed(2)}</b><span>q mínimo tras corregir por comparaciones múltiples (≤ 0.05 sería un hallazgo)</span></div>
    </div>
    <h3>Lista final calculada en vivo</h3>
    <p class="grande">${lista.map((r) => `<b>${esc(r.id.split("#")[0])}</b>`).join(" · ")}</p>
    <p class="nota">${igual ? "✓ Son los mismos cinco de la respuesta oficial (las fichas de candidatos)." : "La lista en vivo difiere en algún puesto de la oficial: los p de los últimos lugares están muy juntos y cada corrida desordena al azar."}
      Cuerdas rotas: ${rotasLarge ? "calculadas en vivo con la edición Large" : "dato oficial (sube okr_cord.csv para calcularlas en vivo)"}.</p>
    <h3>Los mejores, con 10 000 desórdenes</h3>
    ${tablaRanking(res10.slice(0, 12), true)}
    <p class="nota">Proceso terminado en ${seg} s.</p>
    <button id="d-descargar" class="btn-ghost">Descargar resultados (CSV)</button>`;
  $("#d-descargar").addEventListener("click", () => descargar(res10));
}


/* ---------- versión absoluta: scripts originales en Python (Pyodide) ---------- */
let pyTrabajador = null;
async function absolutaPython() {
  const m = $("#py-medium").files[0], l = $("#py-large").files[0];
  if (!m || !l) { $("#py-estado").textContent = "Sube las dos bases: quipus.sqlite de la Medium y de la Large."; return; }
  $("#py-correr").disabled = true; $("#py-detener").hidden = false; $("#py-salida").textContent = ""; $("#py-res").innerHTML = "";
  const t0 = performance.now();
  const [medium, large] = await Promise.all([m.arrayBuffer(), l.arrayBuffer()]);
  pyTrabajador = new Worker(new URL("./python-worker.js", import.meta.url));
  const reloj = () => { const s = Math.round((performance.now() - t0) / 1000); return `${Math.floor(s / 60)} min ${s % 60} s`; };
  pyTrabajador.onmessage = ({ data }) => {
    if (data.tipo === "estado") $("#py-estado").textContent = `${data.texto} · ${reloj()}`;
    else if (data.tipo === "salida") { $("#py-salida").textContent += data.texto + "\n"; }
    else if (data.tipo === "avance") {
      const peso = { x29: [0, 0.45], x31: [0.45, 0.97], final: [0.97, 1] }[data.paso] || [0, 1];
      const f = peso[0] + (peso[1] - peso[0]) * data.k / data.n;
      $("#py-barra").style.width = `${f * 100}%`;
      $("#py-estado").textContent = `${data.paso === "x29" ? "1/3 · x29" : data.paso === "x31" ? "2/3 · x31" : "3/3"}: ${data.k} de ${data.n} · ${reloj()}`;
    } else if (data.tipo === "fin") { terminarPython(); mostrarPython(data, reloj()); }
    else if (data.tipo === "error") { terminarPython(); $("#py-estado").textContent = `Error: ${data.texto}`; }
  };
  pyTrabajador.postMessage({ medium, large }, [medium, large]);
}
function terminarPython() {
  pyTrabajador?.terminate(); pyTrabajador = null;
  $("#py-correr").disabled = false; $("#py-detener").hidden = true;
}
function mostrarPython({ final, x29, x31 }, tiempo) {
  const igual = final.lista_oficial.length === 5 && final.lista_oficial.every((f) => OFICIAL[f]);
  $("#py-barra").style.width = "100%";
  $("#py-estado").textContent = `Terminado en ${tiempo}.`;
  $("#py-res").innerHTML = `
    <h3>Lista oficial calculada por los scripts originales</h3>
    <p class="grande">${final.lista_oficial.map((f) => `<b>${esc(f.split("#")[0])}</b>`).join(" · ")}</p>
    <p class="nota">${igual ? "✓ Son los mismos cinco de la respuesta oficial." : "Difiere de la respuesta oficial: revisa la salida de los scripts."}
      Corpus (x29): ${x29.p_le_005} de ${x29.con_candidato} quipus con p ≤ 0.05, ${x29.esperado} esperados por azar.</p>
    <div class="tabla"><table><thead><tr><th>Quipu</th><th>Procedencia</th><th>p (10 000)</th><th>p oficial</th><th>Lente</th><th>Cuerdas rotas</th></tr></thead><tbody>
    ${final.filas.map((r) => `<tr class="${final.lista_oficial.includes(r.ficha) ? "top" : ""}"><td><b>${esc(r.ficha)}</b>${r.excluido ? '<br><span class="nota">excluido</span>' : ""}</td>
      <td>${esc(r.procedencia)}</td><td>${r.p_10000.toFixed(4)}</td><td>${OFICIAL[r.ficha] ? OFICIAL[r.ficha].toFixed(4) : ""}</td><td>${esc(r.lente)}</td><td>${r.rotas} de ${r.cuerdas}</td></tr>`).join("")}
    </tbody></table></div>`;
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
  $("#d-absoluta").addEventListener("click", absoluta);
  $("#py-correr").addEventListener("click", absolutaPython);
  $("#py-detener").addEventListener("click", () => { terminarPython(); $("#py-estado").textContent += " · detenido"; });
  $("#d-detener").addEventListener("click", () => {
    trabajadores.forEach((w) => w.terminate()); trabajadores = [];
    bloquear(false); $("#d-progreso").textContent += " · detenido";
  });
  document.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() === "d" && !/input|textarea|select/i.test(document.activeElement.tagName)) {
      $("#demo").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
    }
  });
}
