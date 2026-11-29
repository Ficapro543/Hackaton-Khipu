// Servidor local sin dependencias de Vercel: sirve la web y la misma función /api/investigaciones.
// Uso: DATABASE_URL=postgres://... node server/local.js   →   http://localhost:3000
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import handler from "../api/investigaciones.js";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };

http.createServer(async (req, res) => {
  if (req.url.startsWith("/api/investigaciones")) return handler(req, res);
  const ruta = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const archivo = join(RAIZ, ruta === "/" ? "index.html" : ruta);
  if (!archivo.startsWith(RAIZ) || archivo.includes(`${RAIZ}api`) || archivo.includes(`${RAIZ}server`)) {
    res.statusCode = 404; return res.end();
  }
  try {
    const datos = await readFile(archivo);
    res.setHeader("Content-Type", (TIPOS[extname(archivo)] || "application/octet-stream") + "; charset=utf-8");
    res.end(datos);
  } catch {
    res.statusCode = 404; res.end("No encontrado");
  }
}).listen(process.env.PORT || 3000, () => console.log(`http://localhost:${process.env.PORT || 3000}`));
