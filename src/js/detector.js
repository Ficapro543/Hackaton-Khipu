// Detector integrado (X23) traducido de Python a JavaScript, con la lectura oficial "sin nudos = 0".
// 10 estadísticas: 9 del embudo (niveles N1, N2, N3 × tolerancias 0.10, 0.20, 0.30, con mitades no paralelas)
// y la forma de seis categorías (v3). Nulo: barajar el orden de los grupos. p corregido por mirar con las 10
// estadísticas (min-p de Westfall-Young). Referencias: src/quipu_huanuco/firma_v2.py, firma_v3.py,
// exploratorio/e5_no_paralelas.py y exploratorio/x23_integrado.py del repositorio del método.

const NIVELES = ["N1", "N2", "N3"];
const TOLS = [0.10, 0.20, 0.30];
export const ETIQUETAS = [...NIVELES.flatMap((n) => TOLS.map((t) => `${n}@${t.toFixed(2)}`)), "seis categorías"];
const MIN_MITAD = 4, MIN_BLOQUE = 2, SALTO = 3;
const OBJ = [800, 700, 800, 580, 500, 500];
const T_OBJ = OBJ.map((x) => x / OBJ.reduce((a, b) => a + b, 0));
const vi = (nivel, ti) => 3 * NIVELES.indexOf(nivel) + ti;

/* ---------- lectura del cords.csv de la edición Medium ---------- */
function filasCSV(texto) {
  const filas = [];
  let campo = "", fila = [], comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (comillas) {
      if (ch === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else comillas = false; }
      else campo += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === ",") { fila.push(campo); campo = ""; }
    else if (ch === "\n") { fila.push(campo); filas.push(fila); fila = []; campo = ""; }
    else if (ch !== "\r") campo += ch;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  return filas;
}

export function grupos(ids) {                       // corridas consecutivas del mismo okr_group_id
  const t = [];
  let previo = Symbol();
  for (const g of ids) {
    if (g === previo && g !== null) t[t.length - 1]++;
    else t.push(1);
    previo = g;
  }
  return t;
}

/** Devuelve [{id, quipu, registro, valores:Float64Array, grupos:number[], n, evaluable}] */
export function leerCords(texto) {
  const filas = filasCSV(texto.replace(/^﻿/, ""));
  const cab = filas.shift().map((c) => c.trim());
  const col = (n) => cab.indexOf(n);
  const need = ["cord_id", "quipu_id", "record_index", "recorded_order", "total_value", "value_status", "okr_level", "okr_group_id"];
  const faltan = need.filter((n) => col(n) < 0);
  if (faltan.length) throw new Error(`Al CSV le faltan columnas: ${faltan.join(", ")}. ¿Es el cords.csv de la edición Medium?`);
  const fichas = new Map();
  for (const f of filas) {
    if (f.length < cab.length || f[col("okr_level")] !== "1") continue;
    const id = `${f[col("quipu_id")]}#${f[col("record_index")]}`;
    if (!fichas.has(id)) fichas.set(id, []);
    fichas.get(id).push(f);
  }
  const out = [];
  for (const [id, fs] of fichas) {
    fs.sort((a, b) => (+a[col("recorded_order")] - +b[col("recorded_order")]) || (a[col("cord_id")] < b[col("cord_id")] ? -1 : 1));
    const valores = Float64Array.from(fs, (f) => {
      const s = f[col("value_status")], v = f[col("total_value")];
      if (s === "no_knots") return 0;                              // lectura oficial: sin nudos = 0
      return s === "available" && v !== "" ? +v : NaN;
    });
    const g = grupos(fs.map((f) => f[col("okr_group_id")] || null));
    const [quipu, registro] = id.split("#");
    out.push({ id, quipu, registro, valores, grupos: g, n: valores.length, evaluable: g.length >= 4 && valores.length >= 10 });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

export function leerQuipus(texto) {                 // quipus.csv: museo y procedencia (opcional)
  const filas = filasCSV(texto.replace(/^﻿/, ""));
  const cab = filas.shift();
  const m = new Map();
  for (const f of filas) if (f.length >= 4) m.set(f[cab.indexOf("quipu_id")], { museo: f[cab.indexOf("museum")], sitio: f[cab.indexOf("provenance")] });
  return m;
}

/* ---------- estructura y estadísticas ---------- */
export function estructura(gs) {
  const ini = [0]; for (const g of gs) ini.push(ini.at(-1) + g);
  const n = ini.at(-1), G = gs.length;
  const grupoDe = new Int32Array(n); gs.forEach((g, gi) => grupoDe.fill(gi, ini[gi], ini[gi + 1]));
  const out = [];
  for (let ga = 0; ga < G - 1; ga++) {
    const gb = ga + 1;
    if (gs[ga] < MIN_MITAD || gs[gb] < MIN_MITAD) continue;
    const par = { a0: ini[ga], a1: ini[ga + 1], b0: ini[gb], b1: ini[gb + 1], ga, gb };
    const tots = [];
    for (let s1 = par.b1; s1 < n - 1; s1++) {
      const g1 = grupoDe[s1];
      if (g1 > gb + SALTO) break;
      const s2 = s1 + 1, g2 = grupoDe[s2];
      tots.push({ s1, s2, n1: gs[g1] === 1 && gs[g2] === 1 && g2 === g1 + 1 });
    }
    out.push({ par, tots });
  }
  return out;
}

const rel = (x, y) => { const m = Math.max(x, y); return m > 0 ? Math.abs(x - y) / m : 1; };

function mitad(v, a, b) {                           // completo, suma, máx b2 con b1 > b2, existe corte válido
  let tot = 0, comp = true;
  for (let i = a; i < b; i++) { if (Number.isNaN(v[i])) comp = false; tot += v[i]; }
  let pref = 0, mmax = -Infinity, valido = false;
  for (let k = 1; k < b - a; k++) {
    pref += v[a + k - 1];
    if (k < MIN_BLOQUE || b - a - k < MIN_BLOQUE) continue;
    const b2 = tot - pref;
    if (pref > b2) { valido = true; if (b2 > mmax) mmax = b2; }
  }
  return { comp, tot, mmax, valido };
}

function noParalelo(v, p) {
  const la = p.a1 - p.a0, lb = p.b1 - p.b0;
  if (la !== lb) return true;
  let num = 0, den = 0;
  for (let i = 0; i < la; i++) { num += Math.abs(v[p.a0 + i] - v[p.b0 + i]); den += v[p.a0 + i] + v[p.b0 + i]; }
  const sim = den > 0 ? 1 - num / den : 1;
  return !(sim >= 0.8);
}

function cortes(v, a, b) {
  const out = []; let pref = 0, tot = 0;
  for (let i = a; i < b; i++) tot += v[i];
  for (let k = 1; k < b - a; k++) { pref += v[a + k - 1]; if (k >= MIN_BLOQUE && b - a - k >= MIN_BLOQUE) out.push([pref, tot - pref, k]); }
  return out;
}

/** Las 10 estadísticas de una ficha; con detalle = true devuelve también el mejor candidato de seis categorías. */
export function estadisticos(v, gs, est = estructura(gs), detalle = false) {
  const out = new Float64Array(10);
  let mejor = null;
  for (const { par, tots } of est) {
    const A = mitad(v, par.a0, par.a1), B = mitad(v, par.b0, par.b1);
    const npar = noParalelo(v, par);
    // embudo N3 (sin totales)
    const d3 = rel(A.tot, B.tot);
    if (A.comp && B.comp && A.valido && B.valido && npar) {
      TOLS.forEach((t, ti) => { if (d3 <= t) out[vi("N3", ti)] = Math.max(out[vi("N3", ti)], 1 - d3); });
    }
    // seis categorías: necesita mitades completas y no paralelas
    const v3ok = A.comp && B.comp && npar;
    const cA = v3ok ? cortes(v, par.a0, par.a1) : [], cB = v3ok ? cortes(v, par.b0, par.b1) : [];
    for (const t of tots) {
      const S1 = v[t.s1], S2 = v[t.s2];
      if (Number.isNaN(S1) || Number.isNaN(S2)) continue;
      if (A.comp && B.comp && npar && A.mmax > S1 && B.mmax > S2) {
        const d = rel(A.tot + S1, B.tot + S2), e = rel(S1, S2), sc = 1 - (d + e) / 2;
        TOLS.forEach((tl, ti) => {
          if (d <= tl && e <= tl) {
            out[vi("N2", ti)] = Math.max(out[vi("N2", ti)], sc);
            if (t.n1) out[vi("N1", ti)] = Math.max(out[vi("N1", ti)], sc);
          }
        });
      }
      if (v3ok) {
        const T = A.tot + B.tot + S1 + S2;
        if (T <= 0) continue;
        let lab = Infinity, ia = null, lcd = Infinity, ic = null;
        for (const [a, b, k] of cA) { const l = Math.abs(a / T - T_OBJ[0]) + Math.abs(b / T - T_OBJ[1]); if (l < lab) { lab = l; ia = k; } }
        for (const [c, d, k] of cB) { const l = Math.abs(c / T - T_OBJ[2]) + Math.abs(d / T - T_OBJ[3]); if (l < lcd) { lcd = l; ic = k; } }
        const f = 1 - 0.5 * (lab + lcd + Math.abs(S1 / T - T_OBJ[4]) + Math.abs(S2 / T - T_OBJ[5]));
        if (f > out[9]) {
          out[9] = f;
          if (detalle) {
            const suma = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += v[i]; return s; };
            mejor = { forma: f, pos: { A: [par.a0, par.a0 + ia], B: [par.a0 + ia, par.a1], C: [par.b0, par.b0 + ic], D: [par.b0 + ic, par.b1], E: t.s1, F: t.s2 },
              sumas: [suma(par.a0, par.a0 + ia), suma(par.a0 + ia, par.a1), suma(par.b0, par.b0 + ic), suma(par.b0 + ic, par.b1), S1, S2] };
          }
        }
      }
    }
  }
  return detalle ? { obs: out, mejor } : out;
}

/* ---------- nulo y p corregido ---------- */
export function semilla(s) {
  let x = (s >>> 0) || 1;
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function nulo(v, gs, nPerm, rnd, cada = null) {
  const ini = [0]; for (const g of gs) ini.push(ini.at(-1) + g);
  const G = gs.length, out = Array.from({ length: 10 }, () => new Float64Array(nPerm));
  const cache = new Map(), orden = gs.map((_, i) => i), w = new Float64Array(v.length);
  for (let j = 0; j < nPerm; j++) {
    for (let i = G - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [orden[i], orden[k]] = [orden[k], orden[i]]; }
    const gsp = orden.map((g) => gs[g]), clave = gsp.join(",");
    let p = 0; for (const g of orden) for (let i = ini[g]; i < ini[g + 1]; i++) w[p++] = v[i];
    if (!cache.has(clave)) cache.set(clave, estructura(gsp));
    const s = estadisticos(w, gsp, cache.get(clave));
    for (let k = 0; k < 10; k++) out[k][j] = s[k];
    if (cada) cada(j, s);
  }
  return out;
}

function conteoGE(ordenado, x) {                    // #{nulo ≥ x} sobre un arreglo ordenado
  let lo = 0, hi = ordenado.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ordenado[m] < x - 1e-12) lo = m + 1; else hi = m; }
  return ordenado.length - lo;
}

export function pCorregido(obs, nul) {
  const N = nul[0].length;
  const ord = nul.map((x) => Float64Array.from(x).sort());
  const pObs = Array.from(obs, (o, k) => (o > 0 ? (1 + conteoGE(ord[k], o)) / (N + 1) : 1));
  let vmin = 0; pObs.forEach((p, k) => { if (p < pObs[vmin]) vmin = k; });
  if (pObs[vmin] >= 1) return { p: 1, lente: vmin };
  let c = 0;
  for (let j = 0; j < N; j++) {
    let mn = 1;
    for (let k = 0; k < 10; k++) {
      const x = nul[k][j];
      if (x > 0) { const pk = (1 + conteoGE(ord[k], x)) / (N + 1); if (pk < mn) mn = pk; }
    }
    if (mn <= pObs[vmin] + 1e-15) c++;
  }
  return { p: (1 + c) / (N + 1), lente: vmin };
}

export function analizar(ficha, nPerm, sem, cada = null) {
  const est = estructura(ficha.grupos);
  const { obs, mejor } = estadisticos(ficha.valores, ficha.grupos, est, true);
  if (!obs.some((x) => x > 0)) return { p: 1, lente: null, obs, mejor, forma: obs[9] };
  const nul = nulo(ficha.valores, ficha.grupos, nPerm, semilla(sem), cada);
  const { p, lente } = pCorregido(obs, nul);
  return { p, lente: ETIQUETAS[lente], obs, mejor, forma: obs[9], nulForma: nul[9] };
}
