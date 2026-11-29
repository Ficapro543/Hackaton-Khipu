// Función de Vercel: registro de avances de investigación en PostgreSQL (una sola tabla, solo texto).
// Variables de entorno:
//   DATABASE_URL  (o POSTGRES_URL)  cadena de conexión de PostgreSQL (Neon, Supabase o propio)
//   CLAVE_ESCRITURA                 opcional: si existe, crear y cambiar estado exige esa clave (cabecera x-clave)
import pg from "pg";

pg.types.setTypeParser(1082, (v) => v);   // DATE como texto YYYY-MM-DD, sin zona horaria

const ESTADOS = ["pendiente", "en curso", "hecho", "descartado"];
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const pool = url
  ? new pg.Pool({ connectionString: url, max: 3, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } })
  : null;

let listo = null;
function asegurarTabla() {
  listo ??= pool.query(`
    CREATE TABLE IF NOT EXISTS investigaciones (
      id      SERIAL PRIMARY KEY,
      fecha   DATE        NOT NULL DEFAULT CURRENT_DATE,
      qhipu   TEXT        NOT NULL,
      estado  TEXT        NOT NULL DEFAULT 'pendiente',
      notas   TEXT        NOT NULL,
      autor   TEXT,
      creado  TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
  return listo;
}

const recorta = (t, n) => String(t ?? "").trim().slice(0, n);

async function leerCuerpo(req) {
  if (req.body && typeof req.body === "object") return req.body;
  let raw = "";
  for await (const parte of req) raw += parte;
  try { return JSON.parse(raw || "{}"); } catch { return {}; }
}

function responder(res, codigo, datos) {
  res.statusCode = codigo;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(datos));
}

export default async function handler(req, res) {
  if (!pool) return responder(res, 500, { error: "Falta configurar DATABASE_URL" });
  try {
    await asegurarTabla();
    if (req.method === "GET") {
      const u = new URL(req.url, "http://x");
      const qhipu = recorta(u.searchParams.get("qhipu"), 40);
      const { rows } = qhipu
        ? await pool.query("SELECT * FROM investigaciones WHERE qhipu ILIKE $1 ORDER BY fecha DESC, id DESC LIMIT 200", [`%${qhipu}%`])
        : await pool.query("SELECT * FROM investigaciones ORDER BY fecha DESC, id DESC LIMIT 200");
      return responder(res, 200, { filas: rows });
    }
    if (process.env.CLAVE_ESCRITURA && req.headers["x-clave"] !== process.env.CLAVE_ESCRITURA) {
      return responder(res, 401, { error: "Clave de escritura incorrecta" });
    }
    const b = await leerCuerpo(req);
    if (req.method === "POST") {
      const qhipu = recorta(b.qhipu, 40), notas = recorta(b.notas, 5000);
      const estado = ESTADOS.includes(b.estado) ? b.estado : "pendiente";
      const fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || "") ? b.fecha : null;
      if (!qhipu || !notas) return responder(res, 400, { error: "El quipu y las notas son obligatorios" });
      const { rows } = await pool.query(
        "INSERT INTO investigaciones (fecha, qhipu, estado, notas, autor) VALUES (COALESCE($1::date, CURRENT_DATE), $2, $3, $4, $5) RETURNING *",
        [fecha, qhipu, estado, notas, recorta(b.autor, 80) || null]);
      return responder(res, 201, { fila: rows[0] });
    }
    if (req.method === "PATCH") {
      const id = Number(b.id);
      if (!Number.isInteger(id) || !ESTADOS.includes(b.estado)) return responder(res, 400, { error: "Datos inválidos" });
      const { rows } = await pool.query("UPDATE investigaciones SET estado = $1 WHERE id = $2 RETURNING *", [b.estado, id]);
      return rows.length ? responder(res, 200, { fila: rows[0] }) : responder(res, 404, { error: "No existe" });
    }
    res.setHeader("Allow", "GET, POST, PATCH");
    return responder(res, 405, { error: "Método no permitido" });
  } catch (e) {
    console.error(e);
    return responder(res, 500, { error: "Error de la base de datos" });
  }
}
