import { ROJAS, MURRA, CATEGORIAS, FUERA, PERFIL, PERFIL_MURRA, CANDIDATOS, VALIDACION } from "./modelo.js";
import { normalizar, puntaje, pValor, semilla, quipuSintetico, esconder } from "./firma.js";
import { dibujar } from "./quipu-svg.js";
import { iniciarBitacora } from "./bitacora.js";

const PERFILES = [normalizar(PERFIL), normalizar(PERFIL_MURRA)];
const $ = (s) => document.querySelector(s);

/* ---------- 1. El modelo ---------- */
let lectura = ROJAS;

function categoriaDe(cuerda) {
  if (lectura === ROJAS) {
    const c = CATEGORIAS.find((c) => cuerda >= c.desde && cuerda <= c.hasta);
    if (c) return c;
    if (cuerda >= FUERA.desde && cuerda <= FUERA.hasta) return { nombre: "Fuera de las sumas", texto: FUERA.texto, color: "#8a8378" };
  }
  return null;
}

function pintarModelo() {
  const bandas = lectura === ROJAS ? CATEGORIAS.map((c) => ({ ...c })) : [];
  dibujar($("#svg-modelo"), {
    valores: lectura.valores, grupos: lectura.grupos, bandas, etiquetas: true, alto: 260,
    onHover: (k, v) => {
      const c = categoriaDe(k + 1);
      $("#info-cuerda").innerHTML = `<b>Cuerda ${k + 1}: ${v}</b>` +
        (c ? `<br><span style="color:${c.color}">●</span> ${c.nombre}. ${c.texto}` : "");
    },
  });
  $("#leyenda-modelo").innerHTML = lectura === ROJAS
    ? CATEGORIAS.map((c) => `<span class="ley"><i style="background:${c.color}"></i>${c.id} · ${c.nombre}</span>`).join("")
    : `<span class="mut">La traducción de Murra agrega dos cuerdas (10 y 20) que Rojas considera añadidas después. Por eso validamos con las dos lecturas.</span>`;
}

document.querySelectorAll("[data-lectura]").forEach((b) =>
  b.addEventListener("click", () => {
    lectura = b.dataset.lectura === "murra" ? MURRA : ROJAS;
    document.querySelectorAll("[data-lectura]").forEach((x) => x.classList.toggle("activo", x === b));
    pintarModelo();
  }));

/* ---------- 2. Simulador: ¿es casualidad? ---------- */
const sim = { semilla: 7, ruido: 0.1, esconder: true, datos: null };

function generar() {
  const rnd = semilla(sim.semilla);
  const host = quipuSintetico(rnd, 6 + Math.floor(rnd() * 4));
  sim.datos = sim.esconder ? esconder(host, ROJAS, sim.ruido, rnd) : { ...host, desde: null, largo: 0 };
  dibujar($("#svg-sim"), {
    valores: sim.datos.valores, grupos: sim.datos.grupos,
    resaltar: sim.datos.desde === null ? null : { desde: sim.datos.desde, largo: sim.datos.largo },
  });
  $("#sim-res").innerHTML = `<span class="mut">Pulsa “Medir” para comparar el quipu real con 300 versiones desordenadas.</span>`;
  $("#svg-hist").innerHTML = "";
}

function histograma(nulos, real) {
  const svg = $("#svg-hist"), W = 560, H = 150, B = 20;
  const cuentas = Array(B).fill(0);
  nulos.forEach((f) => cuentas[Math.min(B - 1, Math.floor(f * B))]++);
  const max = Math.max(...cuentas, 1);
  let html = "";
  cuentas.forEach((c, i) => {
    const h = (H - 30) * c / max;
    html += `<rect x="${20 + i * (W - 40) / B}" y="${H - 20 - h}" width="${(W - 40) / B - 2}" height="${h}" fill="#b9b2a4" rx="2"/>`;
  });
  const xr = 20 + real * (W - 40);
  html += `<line x1="${xr}" y1="8" x2="${xr}" y2="${H - 20}" stroke="#8c3b2b" stroke-width="3"/>
    <text x="${Math.min(xr + 6, W - 120)}" y="20" class="eje" fill="#8c3b2b" style="text-anchor:start">quipu real ${real.toFixed(2)}</text>
    <text x="20" y="${H - 4}" class="eje" style="text-anchor:start">0 (nada parecido)</text>
    <text x="${W - 20}" y="${H - 4}" class="eje" style="text-anchor:end">1 (idéntico)</text>`;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = html;
}

function medir() {
  const { valores, grupos } = sim.datos;
  const r = pValor(valores, grupos, PERFILES, 300, semilla(sim.semilla * 31 + 1));
  histograma(r.nulos, r.real);
  const veredicto = r.p <= 0.05
    ? `<b class="ok">Difícil de atribuir al azar</b>: solo ${r.k} de ${r.n} desórdenes se parecen tanto.`
    : `<b class="warn">Puede ser casualidad</b>: ${r.k} de ${r.n} desórdenes se parecen igual o más.`;
  $("#sim-res").innerHTML = `Parecido con Huánuco: <b>${r.real.toFixed(2)}</b> · probabilidad de azar <b>p = ${r.p.toFixed(3)}</b><br>${veredicto}`;
}

$("#sim-ruido").addEventListener("input", (e) => {
  sim.ruido = Number(e.target.value) / 100;
  $("#sim-ruido-v").textContent = `${e.target.value} %`;
  generar();
});
$("#sim-esconder").addEventListener("change", (e) => { sim.esconder = e.target.checked; generar(); });
$("#sim-otro").addEventListener("click", () => { sim.semilla++; generar(); });
$("#sim-medir").addEventListener("click", medir);

/* ---------- 3. Prueba tu propio quipu (se procesa solo en el navegador) ---------- */
$("#tuyo-medir").addEventListener("click", () => {
  const texto = $("#tuyo").value.trim();
  const partes = texto.split("|").map((g) => g.trim().split(/[\s,;]+/).filter(Boolean).map(Number));
  if (!texto || partes.some((g) => !g.length || g.some((v) => !Number.isFinite(v) || v < 0))) {
    $("#tuyo-res").textContent = "Revisa el formato: números separados por espacios y grupos separados por |";
    return;
  }
  const valores = partes.flat(), grupos = partes.map((g) => g.length);
  dibujar($("#svg-tuyo"), { valores, grupos, etiquetas: valores.length <= 40 });
  const r = pValor(valores, grupos, PERFILES, 300, semilla(17));
  $("#tuyo-res").innerHTML = r.real === 0
    ? "No tiene la estructura del modelo: hacen falta dos grupos seguidos de 4 o más cuerdas y dos cuerdas después."
    : `Parecido con Huánuco: <b>${r.real.toFixed(2)}</b> · probabilidad de azar <b>p = ${r.p.toFixed(3)}</b>`;
});
$("#tuyo-ejemplo").addEventListener("click", () => {
  $("#tuyo").value = "12 8 5 9 | 40 40 15 15 20 20 | 12 6 12 6 40 4 24 4 4 4 6 4 4 4 4 | 7 4 4 | 50 | 50 | 9 3";
});

/* ---------- 4. Candidatos ---------- */
$("#candidatos").innerHTML = CANDIDATOS.map((c, i) => `
  <article class="cand ${c.destacado ? "destacado" : ""}">
    <div class="cand-top"><span class="num">${i + 1}</span><h3>${c.codigo}</h3>${c.destacado ? '<span class="tag">más evidencia</span>' : ""}</div>
    <p class="mut">${c.museo} · ${c.sitio} · ${c.cuerdas} cuerdas</p>
    <dl>
      <div><dt>Probabilidad de azar</dt><dd>1 en ${Math.round(1 / c.p)}</dd></div>
      <div><dt>Pruebas que resiste</dt><dd>${c.pruebas[0]} de ${c.pruebas[1]}</dd></div>
      <div><dt>Cuerdas rotas</dt><dd>${c.rotas}</dd></div>
      <div><dt>Específico</dt><dd>${c.especifico}</dd></div>
    </dl>
    <p>${c.lectura}</p>
    <button class="sec" data-registrar="${c.codigo}">Registrar un avance sobre ${c.codigo}</button>
  </article>`).join("");
document.querySelectorAll("[data-registrar]").forEach((b) =>
  b.addEventListener("click", () => {
    $("#f-qhipu").value = b.dataset.registrar;
    $("#bitacora").scrollIntoView({ behavior: "smooth" });
    $("#f-notas").focus();
  }));

/* ---------- 5. Validación ---------- */
function graficoValidacion() {
  const { etiquetas, series } = VALIDACION;
  const W = 640, H = 240, base = H - 36, alto = H - 70, gw = (W - 60) / etiquetas.length, bw = 30;
  let s = "";
  [0.5, 1].forEach((y) => {
    const yy = base - alto * y;
    s += `<line x1="44" y1="${yy}" x2="${W - 8}" y2="${yy}" stroke="var(--border)"/><text x="38" y="${yy + 4}" class="eje" style="text-anchor:end">${y * 100} %</text>`;
  });
  etiquetas.forEach((et, i) => {
    const x0 = 56 + i * gw;
    series.forEach((se, j) => {
      const v = se.v[i];
      if (v === null) return;
      const h = alto * v, xx = x0 + j * (bw + 4);
      s += `<rect x="${xx}" y="${base - h}" width="${bw}" height="${h}" fill="${se.color}" rx="3"><title>${se.nombre}: ${Math.round(v * 100)} %</title></rect>
        <text x="${xx + bw / 2}" y="${base - h - 5}" class="valor">${Math.round(v * 100)}</text>`;
    });
    s += `<text x="${x0 + 1.5 * (bw + 4)}" y="${base + 20}" class="eje">${et}</text>`;
  });
  $("#svg-val").setAttribute("viewBox", `0 0 ${W} ${H}`);
  $("#svg-val").innerHTML = s;
  $("#leyenda-val").innerHTML = series.map((se) => `<span class="ley"><i style="background:${se.color}"></i>${se.nombre}</span>`).join("");
}

/* ---------- inicio ---------- */
$("#kpi-fa").textContent = `${(VALIDACION.falsasAlarmas * 100).toFixed(1)} %`;
$("#kpi-corpus").textContent = `${VALIDACION.corpus.observados} de ${VALIDACION.corpus.total}`;
$("#kpi-esp").textContent = VALIDACION.corpus.esperados;
$("#tema").addEventListener("click", () => {
  document.documentElement.classList.toggle("oscuro");
  localStorage.setItem("tema", document.documentElement.classList.contains("oscuro") ? "oscuro" : "claro");
});
if (localStorage.getItem("tema") === "oscuro") document.documentElement.classList.add("oscuro");
pintarModelo();
generar();
graficoValidacion();
iniciarBitacora();
