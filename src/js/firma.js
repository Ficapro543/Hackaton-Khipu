// Firma de seis categorías (versión simplificada para el simulador del navegador).
// Busca dos grupos seguidos de ≥ 4 cuerdas (secciones estatal y local), cada uno cortado en dos bloques de ≥ 2
// cuerdas, y dos cuerdas de cierre después (dentro de los 3 grupos siguientes). Compara el reparto de las seis
// sumas con el perfil del modelo: forma = 1 − ½·Σ|p − t| (1 = idéntico). Sin escala: solo importa el reparto.

const suma = (a) => a.reduce((s, x) => s + x, 0);

export function normalizar(p) {
  const t = suma(p);
  return p.map((x) => x / t);
}

function cortes(H) {
  const out = [];
  let acc = 0;
  for (let k = 1; k < H.length; k++) {
    acc += H[k - 1];
    if (k >= 2 && H.length - k >= 2) out.push([acc, suma(H) - acc]);
  }
  return out;
}

function inicios(grupos) {
  const ini = [0];
  for (const g of grupos) ini.push(ini[ini.length - 1] + g);
  return ini;
}

function parecidas(a, b) {
  if (a.length !== b.length) return false;
  const den = suma(a) + suma(b);
  if (den === 0) return true;
  return 1 - a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / den >= 0.8;
}

// Devuelve { forma, candidato } con el mejor candidato del quipu.
export function puntaje(valores, grupos, perfiles) {
  const ini = inicios(grupos);
  const G = grupos.length;
  let mejor = { forma: 0, candidato: null };
  for (let ga = 0; ga < G - 1; ga++) {
    const gb = ga + 1;
    if (grupos[ga] < 4 || grupos[gb] < 4) continue;
    const HA = valores.slice(ini[ga], ini[ga + 1]);
    const HB = valores.slice(ini[gb], ini[gb + 1]);
    if (parecidas(HA, HB)) continue;                        // mitades copiadas: otro género
    const cA = cortes(HA), cB = cortes(HB);
    for (let s1 = ini[gb + 1]; s1 < valores.length - 1; s1++) {
      const g1 = ini.findIndex((x, i) => i < G && x <= s1 && s1 < ini[i + 1]);
      if (g1 > gb + 3) break;
      const S1 = valores[s1], S2 = valores[s1 + 1];
      const T = suma(HA) + suma(HB) + S1 + S2;
      if (T <= 0) continue;
      for (const P of perfiles) {
        let lab = Infinity, lcd = Infinity;
        for (const [a, b] of cA) lab = Math.min(lab, Math.abs(a / T - P[0]) + Math.abs(b / T - P[1]));
        for (const [c, d] of cB) lcd = Math.min(lcd, Math.abs(c / T - P[2]) + Math.abs(d / T - P[3]));
        const f = 1 - 0.5 * (lab + lcd + Math.abs(S1 / T - P[4]) + Math.abs(S2 / T - P[5]));
        if (f > mejor.forma) mejor = { forma: f, candidato: { ga, gb, s1 } };
      }
    }
  }
  return mejor;
}

// Baraja el orden de los grupos (cada grupo conserva sus cuerdas).
export function barajarGrupos(valores, grupos, rnd = Math.random) {
  const ini = inicios(grupos);
  const orden = grupos.map((_, i) => i);
  for (let i = orden.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [orden[i], orden[j]] = [orden[j], orden[i]];
  }
  return {
    valores: orden.flatMap((g) => valores.slice(ini[g], ini[g + 1])),
    grupos: orden.map((g) => grupos[g]),
  };
}

// p = (1 + nº de barajados con forma ≥ la real) / (n + 1)
export function pValor(valores, grupos, perfiles, n = 300, rnd = Math.random) {
  const real = puntaje(valores, grupos, perfiles).forma;
  const nulos = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const b = barajarGrupos(valores, grupos, rnd);
    const f = puntaje(b.valores, b.grupos, perfiles).forma;
    nulos.push(f);
    if (f >= real - 1e-12) k++;
  }
  return { real, p: (1 + k) / (n + 1), k, n, nulos };
}

// Generador con semilla (para que el simulador sea repetible).
export function semilla(s) {
  let x = s >>> 0 || 1;
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Quipu sintético (no viene de ningún corpus): grupos al azar con valores al azar.
export function quipuSintetico(rnd, nGrupos = 7) {
  const grupos = [], valores = [];
  for (let g = 0; g < nGrupos; g++) {
    const n = 2 + Math.floor(rnd() * 6);
    grupos.push(n);
    for (let i = 0; i < n; i++) valores.push(Math.round(Math.exp(rnd() * 5)));
  }
  return { valores, grupos };
}

// Esconde el modelo (escalado y con ruido) en un límite de grupo al azar.
export function esconder(host, modelo, ruido, rnd) {
  const k = Math.exp(Math.log(0.05) + rnd() * (Math.log(2) - Math.log(0.05)));
  const vals = modelo.valores.map((v) => Math.max(0, Math.round(v * k * (1 + (rnd() * 2 - 1) * ruido))));
  const g = Math.floor(rnd() * (host.grupos.length + 1));
  const corte = host.grupos.slice(0, g).reduce((s, x) => s + x, 0);
  return {
    valores: [...host.valores.slice(0, corte), ...vals, ...host.valores.slice(corte)],
    grupos: [...host.grupos.slice(0, g), ...modelo.grupos, ...host.grupos.slice(g)],
    desde: corte, largo: vals.length,
  };
}
