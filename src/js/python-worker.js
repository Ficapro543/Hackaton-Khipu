// Web Worker que ejecuta los scripts ORIGINALES de Python del método (sin traducir) con Pyodide.
// Pasos: x29_sin_nudos_cero.py → x31_precision_ceros.py → lista_final.py (regla de adopción de X37).
// Lo único que se cambia es el entorno: ProcessPoolExecutor se reemplaza por un ejecutor en serie, porque el
// navegador no permite procesos múltiples. Los scripts y sus semillas son los mismos, así que el resultado es el mismo.

const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/";
const ARCHIVOS = [
  "src/quipu_huanuco/__init__.py", "src/quipu_huanuco/cargar.py", "src/quipu_huanuco/firma_v2.py", "src/quipu_huanuco/firma_v3.py",
  ...["e5_no_paralelas", "e6_alineamiento", "x13_inyeccion", "x22_color_relativo", "x23_integrado", "x24_evidencia_final",
    "x25_magnitud", "x26_ataques_bw", "x27_precision", "x28_una_vez", "x29_sin_nudos_cero", "x30_oficial_ceros",
    "x31_precision_ceros", "lista_final"].map((m) => `exploratorio/${m}.py`),
  "resultados_v2/fichas.csv",
];

const enviar = (tipo, datos = {}) => self.postMessage({ tipo, ...datos });

self.onmessage = async ({ data }) => {
  try {
    enviar("estado", { texto: "Cargando Python (Pyodide) en el navegador…" });
    importScripts(`${PYODIDE}pyodide.js`);
    const py = await loadPyodide({ indexURL: PYODIDE });
    py.setStdout({ batched: (t) => enviar("salida", { texto: t }) });
    py.setStderr({ batched: (t) => enviar("salida", { texto: t }) });
    enviar("estado", { texto: "Instalando numpy y sqlite3…" });
    await py.loadPackage(["numpy", "sqlite3"]);

    enviar("estado", { texto: "Copiando los scripts originales…" });
    const base = new URL("../../py/", self.location.href);
    for (const ruta of ARCHIVOS) {
      const texto = await (await fetch(new URL(ruta, base))).text();
      const destino = `/repo/${ruta}`;
      py.FS.mkdirTree(destino.slice(0, destino.lastIndexOf("/")));
      py.FS.writeFile(destino, texto);
    }
    py.FS.mkdirTree("/repo/datos/corpus/medium");
    py.FS.mkdirTree("/repo/datos/corpus/large");
    py.FS.writeFile("/repo/datos/corpus/medium/quipus.sqlite", new Uint8Array(data.medium));
    py.FS.writeFile("/repo/datos/corpus/large/quipus.sqlite", new Uint8Array(data.large));

    // Entorno: rutas e importaciones como en el repositorio, y ejecutor en serie que informa el avance.
    self.avance = (paso, k, n) => enviar("avance", { paso, k, n });
    py.runPython(`
import os, sys, concurrent.futures, js
os.chdir("/repo")
sys.path[:0] = ["/repo/src", "/repo/exploratorio"]

class EjecutorEnSerie:
    paso = ""
    def __init__(self, *a, **k): pass
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def map(self, fn, *iterables, chunksize=1, **k):
        elementos = list(zip(*iterables))
        for i, args in enumerate(elementos, 1):
            r = fn(*args)
            js.avance(EjecutorEnSerie.paso, i, len(elementos))
            yield r

concurrent.futures.ProcessPoolExecutor = EjecutorEnSerie
`);

    const pasos = [
      ["x29", "1/3 · x29_sin_nudos_cero.py: detector integrado sobre todo el corpus (1000 desórdenes)"],
      ["x31", "2/3 · x31_precision_ceros.py: 10 000 desórdenes y 10 semillas para los mejores"],
      ["final", "3/3 · lista_final.py: regla de cuerdas rotas (edición Large)"],
    ];
    const modulos = { x29: "x29_sin_nudos_cero", x31: "x31_precision_ceros", final: "lista_final" };
    for (const [clave, texto] of pasos) {
      enviar("estado", { texto, paso: clave });
      py.runPython(`EjecutorEnSerie.paso = "${clave}"\nimport ${modulos[clave]}\n${modulos[clave]}.main()`);
    }
    const final = py.FS.readFile("/repo/exploratorio/lista_final.json", { encoding: "utf8" });
    const x31 = py.FS.readFile("/repo/exploratorio/x31_resultados/resumen.json", { encoding: "utf8" });
    const x29 = py.FS.readFile("/repo/exploratorio/x29_resultados/resumen.json", { encoding: "utf8" });
    enviar("fin", { final: JSON.parse(final), x31: JSON.parse(x31), x29: JSON.parse(x29) });
  } catch (e) {
    enviar("error", { texto: String(e && e.message ? e.message : e) });
  }
};
