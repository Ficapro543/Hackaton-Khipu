// Bitácora de investigación: registra avances (solo texto) en la tabla `investigaciones` de PostgreSQL,
// a través de la función /api/investigaciones. Si el servidor exige una clave de escritura, se pide una vez y se
// guarda en este navegador.

const $ = (s) => document.querySelector(s);
const ESTADOS = ["pendiente", "en curso", "hecho", "descartado"];

function esc(t) {
  return String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function api(metodo, cuerpo, query = "") {
  const r = await fetch(`/api/investigaciones${query}`, {
    method: metodo,
    headers: { "Content-Type": "application/json", "x-clave": localStorage.getItem("clave") || "" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await r.json().catch(() => ({}));
  if (r.status === 401) {
    const clave = prompt("Este registro pide una clave de escritura. Escríbela (se guarda en este navegador):");
    if (clave) { localStorage.setItem("clave", clave); return api(metodo, cuerpo, query); }
  }
  if (!r.ok) throw new Error(datos.error || `Error ${r.status}`);
  return datos;
}

function fila(x) {
  const opciones = ESTADOS.map((e) => `<option ${e === x.estado ? "selected" : ""}>${e}</option>`).join("");
  return `<tr>
    <td>${esc(String(x.fecha).slice(0, 10))}</td>
    <td><b>${esc(x.qhipu)}</b></td>
    <td><select data-id="${x.id}" class="estado e-${esc(x.estado).replace(" ", "-")}">${opciones}</select></td>
    <td class="notas">${esc(x.notas)}</td>
    <td>${esc(x.autor || "—")}</td>
  </tr>`;
}

async function cargar() {
  const filtro = $("#b-filtro").value.trim();
  try {
    const { filas } = await api("GET", null, filtro ? `?qhipu=${encodeURIComponent(filtro)}` : "");
    $("#b-lista").innerHTML = filas.length
      ? filas.map(fila).join("")
      : `<tr><td colspan="5" class="mut">Todavía no hay avances${filtro ? " para ese quipu" : ""}. Registra el primero arriba.</td></tr>`;
    $("#b-estado").textContent = "";
    document.querySelectorAll("select.estado").forEach((s) =>
      s.addEventListener("change", async () => {
        try { await api("PATCH", { id: Number(s.dataset.id), estado: s.value }); cargar(); }
        catch (e) { $("#b-estado").textContent = e.message; }
      }));
  } catch (e) {
    $("#b-lista").innerHTML = "";
    $("#b-estado").textContent = `No se pudo conectar con la base de datos (${e.message}). En local, revisa DATABASE_URL.`;
  }
}

export function iniciarBitacora() {
  $("#f-fecha").value = new Date().toISOString().slice(0, 10);
  $("#f-autor").value = localStorage.getItem("autor") || "";
  $("#form-avance").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const datos = {
      qhipu: $("#f-qhipu").value.trim(), estado: $("#f-estado").value, fecha: $("#f-fecha").value,
      notas: $("#f-notas").value.trim(), autor: $("#f-autor").value.trim(),
    };
    if (!datos.qhipu || !datos.notas) { $("#b-estado").textContent = "Falta el quipu o las notas."; return; }
    try {
      await api("POST", datos);
      localStorage.setItem("autor", datos.autor);
      $("#f-notas").value = "";
      $("#b-estado").textContent = "Avance guardado.";
      cargar();
    } catch (e) { $("#b-estado").textContent = e.message; }
  });
  $("#b-filtro").addEventListener("input", () => { clearTimeout(window._t); window._t = setTimeout(cargar, 300); });
  cargar();
}
