import { ROJAS, MURRA, CATEGORIAS, FUERA, PERFIL, PERFIL_MURRA, CANDIDATOS, VALIDACION } from "./modelo.js";
import { normalizar, puntaje, semilla, quipuSintetico, esconder, pValor } from "./firma.js";
import { dibujar } from "./quipu-svg.js";
import { KhipuVivo } from "./khipu-vivo.js";
import { iniciarBitacora } from "./bitacora.js";
import { iniciarDemo } from "./demo.js";

const $ = (s) => document.querySelector(s);
const PERFILES = [normalizar(PERFIL), normalizar(PERFIL_MURRA)];
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const espera = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));

/* ---------- colores de tinte por cuerda ---------- */
function coloresDe(lect) {
  if (lect === ROJAS) {
    return lect.valores.map((_, i) => {
      const c = CATEGORIAS.find((c) => i + 1 >= c.desde && i + 1 <= c.hasta);
      return c ? c.color : "#6d5a4b";
    });
  }
  const porGrupo = ["#c41e3a", "#3a5aa8", "#6d5a4b", "#efe3cc", "#b88a5a"];
  const out = [];
  lect.grupos.forEach((g, gi) => { for (let k = 0; k < g; k++) out.push(porGrupo[gi]); });
  return out;
}
function categoriaDe(i, lect) {
  if (lect !== ROJAS) return null;
  const c = CATEGORIAS.find((c) => i + 1 >= c.desde && i + 1 <= c.hasta);
  if (c) return c;
  if (i + 1 >= FUERA.desde && i + 1 <= FUERA.hasta) return { id: "·", nombre: "Fuera de las sumas", texto: FUERA.texto, color: "#6d5a4b" };
  return null;
}

/* ---------- 1. Hero: el quipu de Huánuco vivo ---------- */
const etiqueta = $("#etiqueta");
new KhipuVivo($("#khipu-hero"), {
  valores: ROJAS.valores, grupos: ROJAS.grupos, colores: coloresDe(ROJAS),
  onHover: (i) => {
    if (i === null) { etiqueta.classList.remove("visible"); return; }
    const c = categoriaDe(i, ROJAS);
    etiqueta.innerHTML = `<b>Cuerda ${i + 1} · ${ROJAS.valores[i]}</b>${c ? `<span style="--c:${c.color}">${c.nombre}</span>` : ""}`;
    etiqueta.classList.add("visible");
  },
});
$("#khipu-hero").addEventListener("pointermove", (e) => {
  etiqueta.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
});

/* ---------- 2. El documento: explorador del modelo ---------- */
let lectura = ROJAS;
const modelo = new KhipuVivo($("#khipu-modelo"), {
  valores: ROJAS.valores, grupos: ROJAS.grupos, colores: coloresDe(ROJAS),
  onHover: (i) => {
    if (i === null) return;
    const c = categoriaDe(i, lectura);
    $("#ficha-cuerda").innerHTML = `<span class="mono">Cuerda ${i + 1}</span><b>${lectura.valores[i]}</b>` +
      (c ? `<em style="--c:${c.color}">${c.nombre}</em><p>${c.texto}</p>`
         : `<p>Lectura de Murra: el mismo documento, con dos cuerdas añadidas (10 y 20) que Rojas considera posteriores.</p>`);
  },
});
$("#chips").innerHTML = CATEGORIAS.map((c) =>
  `<button class="chip" data-cat="${c.id}" style="--c:${c.color}"><i></i>${c.id} · ${c.nombre}</button>`).join("");
document.querySelectorAll(".chip").forEach((b) => {
  const c = CATEGORIAS.find((x) => x.id === b.dataset.cat);
  const set = new Set(Array.from({ length: c.hasta - c.desde + 1 }, (_, k) => c.desde - 1 + k));
  const on = () => {
    if (lectura !== ROJAS) return;
    modelo.resaltado = set;
    $("#ficha-cuerda").innerHTML = `<span class="mono">Categoría ${c.id}</span><em style="--c:${c.color}">${c.nombre}</em><p>${c.texto}</p>`;
  };
  const off = () => { modelo.resaltado = null; };
  b.addEventListener("mouseenter", on); b.addEventListener("focus", on);
  b.addEventListener("mouseleave", off); b.addEventListener("blur", off);
});
document.querySelectorAll("[data-lectura]").forEach((b) => b.addEventListener("click", () => {
  lectura = b.dataset.lectura === "murra" ? MURRA : ROJAS;
  document.querySelectorAll("[data-lectura]").forEach((x) => x.classList.toggle("activo", x === b));
  modelo.armar({ valores: lectura.valores, grupos: lectura.grupos, colores: coloresDe(lectura) });
  $("#chips").classList.toggle("apagado", lectura !== ROJAS);
}));

/* ---------- 3. ¿Es casualidad? Simulador con desorden animado ---------- */
const sim = { semilla: 11, ruido: 0.1, esconder: true, datos: null, corriendo: false };
const SVGNS = "http://www.w3.org/2000/svg";

function pintarSim(datos) {
  const svg = $("#svg-sim");
  svg.innerHTML = "";
  const { valores, grupos } = datos;
  const W = 1000, H = 250, top = 26, gap = 12;
  const paso = (W - 30 - (grupos.length - 1) * gap) / valores.length;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.insertAdjacentHTML("beforeend", `<line x1="6" y1="${top}" x2="${W - 6}" y2="${top}" class="principal"/>`);
  const vmax = Math.max(...valores, 1);
  const ini = [0]; grupos.forEach((g) => ini.push(ini.at(-1) + g));
  sim.nodos = grupos.map((g, gi) => {
    const el = document.createElementNS(SVGNS, "g");
    el.classList.add("grupo-sim");
    if (datos.desde !== null && ini[gi] >= datos.desde && ini[gi] < datos.desde + datos.largo) el.classList.add("plantado");
    for (let k = 0; k < g; k++) {
      const v = valores[ini[gi] + k];
      const x = k * paso + paso / 2, L = 30 + (H - top - 50) * Math.log1p(v) / Math.log1p(vmax);
      el.insertAdjacentHTML("beforeend", `<line x1="${x}" y1="${top}" x2="${x}" y2="${top + L}" class="hilo"/>`);
      String(Math.round(v)).padStart(4, "0").slice(-4).split("").map(Number).forEach((d, pos) => {
        if (!d) return;
        const y0 = top + 12 + pos * (L - 16) / 4;
        if (pos === 3) el.insertAdjacentHTML("beforeend", `<rect x="${x - 3}" y="${y0}" width="6" height="${3 + d * 1.5}" rx="2" class="nudo"/>`);
        else for (let q = 0; q < d; q++) el.insertAdjacentHTML("beforeend", `<circle cx="${x}" cy="${y0 + q * 3}" r="2" class="nudo"/>`);
      });
    }
    svg.appendChild(el);
    return { el, ancho: g * paso };
  });
  sim.gap = gap;
  colocar(grupos.map((_, i) => i));
}

function colocar(orden) {
  let x = 15;
  orden.forEach((gi) => { sim.nodos[gi].el.style.transform = `translateX(${x}px)`; x += sim.nodos[gi].ancho + sim.gap; });
}

function generar() {
  const rnd = semilla(sim.semilla);
  const host = quipuSintetico(rnd, 6 + Math.floor(rnd() * 4));
  sim.datos = sim.esconder ? esconder(host, ROJAS, sim.ruido, rnd) : { ...host, desde: null, largo: 0 };
  pintarSim(sim.datos);
  $("#veredicto").className = "veredicto";
  $("#veredicto").innerHTML = "Pulsa <b>Desordenar 300 veces</b>: cada desorden cambia el orden de los grupos y vuelve a medir.";
  histo([], null);
}

function histo(nulos, real) {
  const B = 24, W = 1000, H = 190, cuentas = Array(B).fill(0);
  nulos.forEach((f) => cuentas[Math.min(B - 1, Math.floor(f * B))]++);
  const max = Math.max(8, ...cuentas);
  let s = cuentas.map((c, i) => {
    const h = (H - 40) * c / max;
    return `<rect x="${30 + i * (W - 60) / B}" y="${H - 26 - h}" width="${(W - 60) / B - 4}" height="${h}" rx="3" class="barra-h"/>`;
  }).join("");
  s += `<text x="30" y="${H - 6}" class="eje" style="text-anchor:start">0 · nada parecido</text>
        <text x="${W - 30}" y="${H - 6}" class="eje" style="text-anchor:end">1 · idéntico a Huánuco</text>`;
  if (real !== null) {
    const x = 30 + real * (W - 60);
    s += `<line x1="${x}" y1="6" x2="${x}" y2="${H - 26}" class="real"/>
          <text x="${x > W - 260 ? x - 8 : x + 8}" y="22" class="eje real-t" style="text-anchor:${x > W - 260 ? "end" : "start"}">quipu real · ${real.toFixed(2)}</text>`;
  }
  $("#svg-hist").setAttribute("viewBox", `0 0 ${W} ${H}`);
  $("#svg-hist").innerHTML = s;
  $("#contador").textContent = nulos.length;
}

async function medir() {
  if (sim.corriendo) return;
  sim.corriendo = true;
  $("#sim-medir").disabled = true;
  const { valores, grupos } = sim.datos;
  const ini = [0]; grupos.forEach((g) => ini.push(ini.at(-1) + g));
  const real = puntaje(valores, grupos, PERFILES).forma;
  const rnd = semilla(sim.semilla * 31 + 1);
  const nulos = [], N = 300, ordenReal = grupos.map((_, i) => i);
  while (nulos.length < N) {
    const visible = nulos.length < 18;                       // al principio se ve cada desorden
    const lote = visible ? 1 : 12;
    for (let k = 0; k < lote && nulos.length < N; k++) {
      const orden = [...ordenReal];
      for (let i = orden.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [orden[i], orden[j]] = [orden[j], orden[i]]; }
      const vals = orden.flatMap((g) => valores.slice(ini[g], ini[g + 1]));
      nulos.push(puntaje(vals, orden.map((g) => grupos[g]), PERFILES).forma);
      if (visible) colocar(orden);
    }
    histo(nulos, null);
    await espera(visible ? 280 : 16);
  }
  colocar(ordenReal);
  await espera(550);
  const k = nulos.filter((f) => f >= real - 1e-12).length, p = (1 + k) / (N + 1);
  histo(nulos, real);
  const v = $("#veredicto");
  v.className = `veredicto ${p <= 0.05 ? "si" : "no"}`;
  v.innerHTML = p <= 0.05
    ? `<b>No parece casualidad.</b> Parecido ${real.toFixed(2)}; solo ${k} de ${N} desórdenes se parecen tanto (p = ${p.toFixed(3)}).`
    : `<b>Puede ser casualidad.</b> Parecido ${real.toFixed(2)}; ${k} de ${N} desórdenes se parecen igual o más (p = ${p.toFixed(3)}).`;
  sim.corriendo = false;
  $("#sim-medir").disabled = false;
}

$("#sim-ruido").addEventListener("input", (e) => { sim.ruido = e.target.value / 100; $("#sim-ruido-v").textContent = `${e.target.value} %`; generar(); });
$("#sim-esconder").addEventListener("change", (e) => { sim.esconder = e.target.checked; generar(); });
$("#sim-otro").addEventListener("click", () => { sim.semilla++; generar(); });
$("#sim-medir").addEventListener("click", medir);

/* prueba tu quipu (solo en el navegador) */
$("#tuyo-medir").addEventListener("click", () => {
  const texto = $("#tuyo").value.trim();
  const partes = texto.split("|").map((g) => g.trim().split(/[\s,;]+/).filter(Boolean).map(Number));
  if (!texto || partes.some((g) => !g.length || g.some((v) => !Number.isFinite(v) || v < 0))) {
    $("#tuyo-res").textContent = "Revisa el formato: números separados por espacios y grupos separados por |."; return;
  }
  const valores = partes.flat(), grupos = partes.map((g) => g.length);
  dibujar($("#svg-tuyo"), { valores, grupos, etiquetas: valores.length <= 40 });
  const r = pValor(valores, grupos, PERFILES, 300, semilla(17));
  $("#tuyo-res").innerHTML = r.real === 0
    ? "No tiene la estructura del modelo: hacen falta dos grupos seguidos de 4 o más cuerdas y dos cuerdas después."
    : `Parecido con Huánuco <b>${r.real.toFixed(2)}</b> · probabilidad de azar <b>p = ${r.p.toFixed(3)}</b>`;
});
$("#tuyo-ejemplo").addEventListener("click", () => {
  $("#tuyo").value = "12 8 5 9 | 40 40 15 15 20 20 | 12 6 12 6 40 4 24 4 4 4 6 4 4 4 4 | 7 4 4 | 50 | 50 | 9 3";
});

/* ---------- 4. Candidatos: fichas de museo colgadas de la cuerda ---------- */
const nudos = (k, n) => Array.from({ length: n }, (_, i) => `<i class="${i < k ? "lleno" : ""}"></i>`).join("");
$("#candidatos").innerHTML = CANDIDATOS.map((c, i) => `
  <article class="ficha ${c.destacado ? "destacada" : ""}" style="--d:${i * 110}ms">
    <span class="hilo-ficha" aria-hidden="true"></span>
    <header><span class="mono">${i + 1}</span><h3>${c.codigo}</h3>${c.destacado ? "<em>más evidencia</em>" : ""}</header>
    <p class="lugar">${c.museo}<br>${c.sitio} · ${c.cuerdas} cuerdas</p>
    <div class="azar"><b>1 en ${Math.round(1 / c.p)}</b><span>probabilidad de que el parecido sea azar</span></div>
    <div class="pruebas"><span>Pruebas que resiste</span><div class="nudos">${nudos(c.pruebas[0], c.pruebas[1])}</div><b>${c.pruebas[0]}/${c.pruebas[1]}</b></div>
    <dl><div><dt>Cuerdas rotas</dt><dd>${c.rotas}</dd></div><div><dt>Específico</dt><dd>${c.especifico}</dd></div></dl>
    <p class="lectura">${c.lectura}</p>
    <button class="btn-ghost" data-registrar="${c.codigo}">Anotar un avance sobre ${c.codigo}</button>
  </article>`).join("");
document.querySelectorAll("[data-registrar]").forEach((b) => b.addEventListener("click", () => {
  $("#f-qhipu").value = b.dataset.registrar;
  $("#bitacora").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  setTimeout(() => $("#f-notas").focus(), 500);
}));

/* ---------- 5. Validación: cada barra es una cuerda ---------- */
function validacion() {
  const { etiquetas, series } = VALIDACION;
  const W = 900, H = 330, top = 40, alto = H - top - 56, gw = (W - 80) / etiquetas.length;
  let s = `<line x1="20" y1="${top}" x2="${W - 20}" y2="${top}" class="principal"/>`;
  [0.5, 0.8, 1].forEach((y) => {
    const yy = top + alto * y;
    s += `<line x1="44" y1="${yy}" x2="${W - 20}" y2="${yy}" class="guia"/><text x="38" y="${yy + 4}" class="eje" style="text-anchor:end">${y * 100}%</text>`;
  });
  etiquetas.forEach((et, i) => {
    const x0 = 90 + i * gw;
    series.forEach((se, j) => {
      const v = se.v[i]; if (v === null) return;
      const x = x0 + j * 32, L = alto * v;
      s += `<g class="cuerda-val" style="--c:${se.color}; --len:${L.toFixed(1)}px; --d:${(i * 3 + j) * 70}ms">
        <line x1="${x}" y1="${top}" x2="${x}" y2="${top + L}" pathLength="1"/><circle cx="${x}" cy="${top + L}" r="6"/>
        <text x="${x}" y="${top + L + 22}" class="valor">${Math.round(v * 100)}</text></g>`;
    });
    s += `<text x="${x0 + 32}" y="${H - 8}" class="eje">${et}</text>`;
  });
  $("#svg-val").setAttribute("viewBox", `0 0 ${W} ${H}`);
  $("#svg-val").innerHTML = s;
  $("#leyenda-val").innerHTML = series.map((se) => `<span><i style="background:${se.color}"></i>${se.nombre}</span>`).join("");
}

/* ---------- contadores y revelado al hacer scroll ---------- */
function contar(el) {
  const fin = Number(el.dataset.n), dec = Number(el.dataset.dec || 0), suf = el.dataset.suf || "";
  const fmt = (x) => (fin >= 10000 ? x.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, " ") : x.toFixed(dec)) + suf;
  if (reduce) { el.textContent = fmt(fin); return; }
  const t0 = performance.now(), dur = 1500;
  const f = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    el.textContent = fmt(fin * (1 - Math.pow(1 - k, 4)));
    if (k < 1) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}
const io = new IntersectionObserver((entradas) => entradas.forEach((e) => {
  if (!e.isIntersecting) return;
  e.target.classList.add("visto");
  e.target.querySelectorAll("[data-n]").forEach(contar);
  io.unobserve(e.target);
}), { threshold: 0.15 });
document.querySelectorAll(".revela").forEach((el) => io.observe(el));

/* ---------- inicio ---------- */
$("#kpi-corpus").dataset.n = VALIDACION.corpus.observados;
$("#kpi-total").textContent = VALIDACION.corpus.total;
$("#kpi-esp").textContent = VALIDACION.corpus.esperados;
generar();
validacion();
iniciarBitacora();
iniciarDemo();
