// Quipu vivo en <canvas>: las cuerdas caen una por una desde la cuerda principal, se anudan (nudos simples por
// posición decimal y nudo largo para las unidades) y se mecen como fibra cuando el cursor pasa cerca.

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

function sombra(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f))));
  return `rgb(${c.join(",")})`;
}

function digitos(v) {
  return String(Math.max(0, Math.round(v))).padStart(4, "0").slice(-4).split("").map(Number);
}

export class KhipuVivo {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{valores:number[], grupos:number[], colores:string[], alto?:number, onHover?:(i:number|null)=>void}} o
   */
  constructor(canvas, o) {
    this.c = canvas;
    this.ctx = canvas.getContext("2d");
    this.o = o;
    this.resaltado = null;           // índices resaltados (Set) o null
    this.puntero = { x: -999, y: -999, vel: 0, tMov: 0 };   // vel: velocidad horizontal en px/ms
    this.tPrev = null;
    this.t0 = performance.now();
    this.hover = null;
    this.armar(o);
    const mover = (e) => {
      const r = this.c.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top, p = this.puntero;
      const ahora = e.timeStamp || performance.now();
      if (p.x > -999 && p.tMov) {
        const dt = Math.max(4, ahora - p.tMov);                       // ms entre eventos (sin depender de su frecuencia)
        const inst = Math.max(-4, Math.min(4, (x - p.x) / dt));       // px/ms, acotada
        p.vel = 0.5 * p.vel + 0.5 * inst;                              // suavizada
      }
      p.x = x; p.y = y; p.tMov = ahora;
    };
    canvas.addEventListener("pointermove", mover);
    canvas.addEventListener("pointerleave", () => { this.puntero.x = -999; this.puntero.vel = 0; this.hover = null; o.onHover?.(null); });
    new ResizeObserver(() => this.medir()).observe(canvas);
    this.medir();
    const bucle = (t) => { this.paso(t); requestAnimationFrame(bucle); };
    requestAnimationFrame(bucle);
  }

  armar(o) {
    this.o = { ...this.o, ...o };
    const { valores, grupos } = this.o;
    const vmax = Math.max(...valores, 1);
    let g = 0, enGrupo = 0;
    this.cuerdas = valores.map((v, i) => {
      if (enGrupo === grupos[g]) { g++; enGrupo = 0; }
      enGrupo++;
      return { v, g, i, th: 0, w: 0, largo: 0.45 + 0.55 * Math.log1p(v) / Math.log1p(vmax),
        color: this.o.colores[i] || "#a67c52", aparece: i * (this.o.ritmo ?? 55) };
    });
    this.t0 = performance.now();
    this.medir();
  }

  medir() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const r = this.c.getBoundingClientRect();
    this.W = r.width; this.H = r.height;
    this.c.width = Math.round(r.width * dpr); this.c.height = Math.round(r.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = this.cuerdas.length, G = this.o.grupos.length;
    const margen = Math.max(24, this.W * 0.04), gap = Math.min(34, this.W * 0.025);
    const paso = (this.W - 2 * margen - (G - 1) * gap) / n;
    this.ancho = Math.max(2.5, Math.min(7, paso * 0.32));
    this.cuerdas.forEach((c) => { c.x = margen + c.i * paso + c.g * gap + paso / 2; });
    this.y0 = Math.max(34, this.H * 0.1);
    this.L = this.H - this.y0 - 30;
  }

  punto(c, t) {                       // punto a lo largo de la cuerda (curva cuadrática que se mece)
    const L = this.L * c.largo * c.cae;
    const tipX = c.x + Math.sin(c.th) * L, tipY = this.y0 + Math.cos(c.th) * L;
    const cx = c.x + Math.sin(c.th * 0.45) * L * 0.5, cy = this.y0 + L * 0.5;
    const u = 1 - t;
    return [u * u * c.x + 2 * u * t * cx + t * t * tipX, u * u * this.y0 + 2 * u * t * cy + t * t * tipY];
  }

  paso(t) {
    const ctx = this.ctx, el = t - this.t0;
    const dt = this.tPrev === null ? 1 / 60 : Math.min(0.05, Math.max(0.001, (t - this.tPrev) / 1000));   // tiempo real del cuadro
    this.tPrev = t;
    if (t - this.puntero.tMov > 40) this.puntero.vel *= Math.exp(-dt * 14);   // si el cursor se detiene, el viento cesa
    ctx.clearRect(0, 0, this.W, this.H);
    // cuerda principal, con una leve curva
    ctx.lineCap = "round";
    ctx.strokeStyle = "#a67c52"; ctx.lineWidth = this.ancho * 1.8;
    ctx.beginPath(); ctx.moveTo(8, this.y0 - 4);
    ctx.quadraticCurveTo(this.W / 2, this.y0 + 6, this.W - 8, this.y0 - 4); ctx.stroke();
    ctx.strokeStyle = "rgba(255,240,215,.35)"; ctx.lineWidth = this.ancho * 0.6; ctx.setLineDash([3, 6]); ctx.stroke(); ctx.setLineDash([]);

    let cerca = null, dmin = 26;
    for (const c of this.cuerdas) {
      // caída con rebote al cargar
      const k = reduce ? 1 : Math.max(0, Math.min(1, (el - c.aparece) / 700));
      c.cae = k === 0 ? 0 : 1 - Math.pow(1 - k, 3) * Math.cos(k * 7);
      if (c.cae <= 0) continue;
      // resorte + viento del cursor
      if (!reduce) {
        const dx = this.puntero.x - c.x;
        if (Math.abs(dx) < 34 && this.puntero.y > this.y0 && this.puntero.y < this.y0 + this.L * c.largo) {
          c.w += this.puntero.vel * 5 * (1 - Math.abs(dx) / 34) * dt;   // empuje proporcional a la velocidad del cursor
        }
        c.w += (-24 * c.th - 2.2 * c.w) * dt;
        c.th += c.w * dt;
      }
      const tenue = this.resaltado && !this.resaltado.has(c.i);
      ctx.globalAlpha = tenue ? 0.18 : 1;
      // cuerda: trazo de color + torsión del hilo (trazo discontinuo claro)
      const [mx, my] = this.punto(c, 0.5), [tx, ty] = this.punto(c, 1);
      const L = this.L * c.largo * c.cae;
      const cx = c.x + Math.sin(c.th * 0.45) * L * 0.5, cy = this.y0 + L * 0.5;
      ctx.strokeStyle = c.color; ctx.lineWidth = this.ancho;
      ctx.beginPath(); ctx.moveTo(c.x, this.y0); ctx.quadraticCurveTo(cx, cy, tx, ty); ctx.stroke();
      ctx.strokeStyle = sombra(c.color, 1.45); ctx.globalAlpha *= 0.55; ctx.lineWidth = this.ancho * 0.45;
      ctx.setLineDash([2, 5]); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = tenue ? 0.18 : 1;
      // nudos (aparecen después de caer)
      const kn = reduce ? 1 : Math.max(0, Math.min(1, (el - c.aparece - 450) / 400));
      if (kn > 0) {
        ctx.fillStyle = sombra(c.color, 0.45);
        digitos(c.v).forEach((d, pos) => {
          if (!d) return;
          const t0 = 0.2 + pos * 0.19;
          if (pos === 3) {
            const [x1, y1] = this.punto(c, t0), [x2, y2] = this.punto(c, Math.min(0.97, t0 + 0.03 + d * 0.012));
            ctx.lineWidth = this.ancho * 2.1 * kn; ctx.strokeStyle = sombra(c.color, 0.45);
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          } else {
            for (let q = 0; q < d; q++) {
              const [x, y] = this.punto(c, t0 + q * 0.016);
              ctx.beginPath(); ctx.arc(x, y, this.ancho * 0.85 * kn, 0, 7); ctx.fill();
            }
          }
        });
      }
      ctx.globalAlpha = 1;
      const d = Math.hypot(this.puntero.x - mx, (this.puntero.y - my) * 0.25);
      if (d < dmin) { dmin = d; cerca = c.i; }
    }
    if (cerca !== this.hover) { this.hover = cerca; this.o.onHover?.(cerca); }
  }
}
