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
    const cordIds = fs.map((f) => f[col("cord_id")]);
    out.push({ id, quipu, registro, valores, grupos: g, cordIds, n: valores.length, evaluable: g.length >= 4 && valores.length >= 10 });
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
  const emb = detalle ? new Array(9).fill(null) : null;
  const marca = (k, val, cand) => { if (val > out[k]) { out[k] = val; if (emb) emb[k] = cand; } };
  for (const { par, tots } of est) {
    const A = mitad(v, par.a0, par.a1), B = mitad(v, par.b0, par.b1);
    const npar = noParalelo(v, par);
    // embudo N3 (sin totales)
    const d3 = rel(A.tot, B.tot);
    if (A.comp && B.comp && A.valido && B.valido && npar) {
      TOLS.forEach((t, ti) => { if (d3 <= t) marca(vi("N3", ti), 1 - d3, { a: [par.a0, par.a1], b: [par.b0, par.b1], s: null }); });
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
            const cand = { a: [par.a0, par.a1], b: [par.b0, par.b1], s: [t.s1, t.s2] };
            marca(vi("N2", ti), sc, cand);
            if (t.n1) marca(vi("N1", ti), sc, cand);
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
  return detalle ? { obs: out, mejor, emb } : out;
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

/* ---------- validaciones (versión absoluta) ---------- */

/** Mejor forma de seis categorías contra un perfil dado (6 números), con la misma búsqueda que la lente v3. */
export function formaContra(v, gs, perfil, est = estructura(gs)) {
  const s = perfil.reduce((a, b) => a + b, 0), P = perfil.map((x) => x / s);
  let best = 0;
  for (const { par, tots } of est) {
    const A = mitad(v, par.a0, par.a1), B = mitad(v, par.b0, par.b1);
    if (!(A.comp && B.comp && noParalelo(v, par))) continue;
    const cA = cortes(v, par.a0, par.a1), cB = cortes(v, par.b0, par.b1);
    for (const t of tots) {
      const S1 = v[t.s1], S2 = v[t.s2];
      if (Number.isNaN(S1) || Number.isNaN(S2)) continue;
      const T = A.tot + B.tot + S1 + S2;
      if (T <= 0) continue;
      let lab = Infinity, lcd = Infinity;
      for (const [a, b] of cA) lab = Math.min(lab, Math.abs(a / T - P[0]) + Math.abs(b / T - P[1]));
      for (const [c, d] of cB) lcd = Math.min(lcd, Math.abs(c / T - P[2]) + Math.abs(d / T - P[3]));
      best = Math.max(best, 1 - 0.5 * (lab + lcd + Math.abs(S1 / T - P[4]) + Math.abs(S2 / T - P[5])));
    }
  }
  return best;
}

/** Puesto del orden real de Huánuco entre los 180 reordenamientos distintos de sus seis sumas (1 = específico). */
export function especificidad(v, gs) {
  const vistos = new Set(), perms = [];
  const rec = (arr, rest) => {
    if (!rest.length) { const k = arr.join(","); if (!vistos.has(k)) { vistos.add(k); perms.push(arr); } return; }
    rest.forEach((x, i) => rec([...arr, x], [...rest.slice(0, i), ...rest.slice(i + 1)]));
  };
  rec([], OBJ);
  const est = estructura(gs);
  const real = formaContra(v, gs, OBJ, est);
  const mejores = perms.filter((p) => formaContra(v, gs, p, est) > real + 1e-12).length;
  return { puesto: 1 + mejores, de: perms.length };
}

/** "Una sola vez": ¿otro par de grupos seguidos tiene los mismos tamaños y similitud ≥ 0.8 en las dos partes? */
export function seRepite(v, gs, inicioA) {
  const ini = [0]; for (const g of gs) ini.push(ini.at(-1) + g);
  const ga = ini.indexOf(inicioA);
  if (ga < 0 || ga + 1 >= gs.length) return false;
  const sim = (a0, b0, n) => { let num = 0, den = 0; for (let i = 0; i < n; i++) { num += Math.abs(v[a0 + i] - v[b0 + i]); den += v[a0 + i] + v[b0 + i]; } return den > 0 ? 1 - num / den : 1; };
  for (let g = 0; g < gs.length - 1; g++) {
    if (g === ga - 1 || g === ga || g === ga + 1) continue;
    if (gs[g] !== gs[ga] || gs[g + 1] !== gs[ga + 1]) continue;
    if (sim(ini[ga], ini[g], gs[ga]) >= 0.8 && sim(ini[ga + 1], ini[g + 1], gs[ga + 1]) >= 0.8) return true;
  }
  return false;
}

/** Esconde un modelo (valores y grupos) en un límite de grupo al azar, a otra escala y con ruido. */
export function esconder(host, modelo, ruido, rnd) {
  const k = Math.exp(Math.log(0.05) + rnd() * (Math.log(2) - Math.log(0.05)));
  const vals = modelo.valores.map((x) => Math.max(0, Math.round(x * k * (1 + (rnd() * 2 - 1) * ruido))));
  const g = Math.floor(rnd() * (host.grupos.length + 1));
  const corte = host.grupos.slice(0, g).reduce((a, b) => a + b, 0);
  return { valores: [...host.valores.slice(0, corte), ...vals, ...host.valores.slice(corte)],
           grupos: [...host.grupos.slice(0, g), ...modelo.grupos, ...host.grupos.slice(g)] };
}

/** q de Benjamini-Hochberg para una lista de p. */
export function bh(ps) {
  const n = ps.length, o = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]), q = new Array(n);
  let min = 1;
  for (let r = n - 1; r >= 0; r--) { min = Math.min(min, (o[r][0] * n) / (r + 1)); q[o[r][1]] = min; }
  return q;
}


/* ---------- cuerdas rotas (edición Large: okr_cord.csv, TERMINATION B o C) ---------- */
export function leerRotas(texto) {
  const filas = filasCSV(texto.replace(/^﻿/, ""));
  const cab = filas.shift().map((c) => c.trim());
  const ic = cab.indexOf("CORD_ID"), it = cab.indexOf("TERMINATION");
  if (ic < 0 || it < 0) throw new Error("El okr_cord.csv no tiene las columnas CORD_ID y TERMINATION.");
  const rotas = new Set();
  for (const f of filas) { const t = (f[it] || "").trim().toUpperCase(); if (t === "B" || t === "C") rotas.add(f[ic].trim()); }
  return rotas;
}

/** Posiciones (0-indexadas) del candidato de la lente ganadora, como hace el script de evidencia (X24/X30). */
export function posicionesCandidato(ficha, lente) {
  const { mejor, emb } = estadisticos(ficha.valores, ficha.grupos, undefined, true);
  const rango = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
  if (lente === "seis categorías" || lente === null) {
    if (!mejor) return [];
    const P = mejor.pos;
    return [...rango(...P.A), ...rango(...P.B), ...rango(...P.C), ...rango(...P.D), P.E, P.F];
  }
  const c = emb[ETIQUETAS.indexOf(lente)];
  if (!c) return [];
  return [...rango(...c.a), ...rango(...c.b), ...(c.s || [])];
}

export function contarRotas(ficha, posiciones, rotas) {
  const okr = posiciones.map((p) => ficha.cordIds[p]).filter((id) => id && id.startsWith("okr:cord:")).map((id) => id.split(":").pop());
  return { rotas: okr.filter((id) => rotas.has(id)).length, cuerdas: posiciones.length };
}
