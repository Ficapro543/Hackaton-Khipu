# Quipus tipo Huánuco · Nudos del LAAD

Web del equipo **Nudos del LAAD** para la **Hackatón Global del Quipu 2026** (pregunta 2): qué quipus arqueológicos
registran lo mismo que el quipu de Huánuco leído en 1549, con qué evidencia, y una bitácora para que investigadores
registren sus avances.

- **Web desplegada:** https://quipus-huanuco.vercel.app
- **Método completo, experimentos pre-registrados y bitácora del equipo:**
  [github.com/Tomioka1809/quipu-huanuco](https://github.com/Tomioka1809/quipu-huanuco)
- **Esta web no contiene datos del corpus arqueológico.** Solo muestra el modelo publicado (QU1001, lecturas de Rojas
  y de Murra), un quipu sintético generado en el navegador y nuestros resultados: códigos de catálogo, museo y
  estadísticos.

## Qué tiene

| Sección | Qué hace |
|---|---|
| El modelo | Dibuja el quipu de Huánuco, con sus seis categorías y las dos lecturas (Rojas y Murra). Al pasar el cursor por una cuerda se ve qué servicio registra |
| ¿Es casualidad? | Esconde el modelo en un quipu **sintético**, con el error que elijas, y lo compara con 300 versiones desordenadas. También se puede pegar un quipu propio, que se procesa solo en el navegador |
| Candidatos | Los cinco candidatos con su evidencia: probabilidad de azar, pruebas que resiste, cuerdas rotas y especificidad |
| Validación | Cuántos quipus tipo Huánuco escondidos encuentra el método |
| Bitácora | Registro de avances de investigación en PostgreSQL: quipu, estado, fecha, notas y autor |

## Versión absoluta: los scripts originales en Python

En la demostración en vivo, el botón *Ejecutar los scripts originales* corre en el navegador (con Pyodide), **sin
traducir**, los mismos scripts que dieron la respuesta oficial: `x29_sin_nudos_cero.py` → `x31_precision_ceros.py` →
`lista_final.py`. Están copiados tal cual en `py/`, con el paquete `quipu_huanuco` que usan. Hay que subir las dos bases
SQLite del corpus (Medium y Large), que se leen solo en el navegador.

- **Lo único que cambia es el entorno:** `ProcessPoolExecutor` se reemplaza por un ejecutor en serie, porque el
  navegador no permite procesos múltiples.
- **`lista_final.py` es el único script nuevo:** aplica la regla de adopción de X37 (excluir los candidatos con más de
  la mitad de sus cuerdas rotas) con las mismas funciones de la evidencia oficial.
- **Tarda horas,** porque corre en un solo núcleo; no es para una demostración de 3 minutos.

## Base de datos

Una sola tabla, solo texto (`db/schema.sql`). La función `/api/investigaciones` la crea sola la primera vez.

| Campo | Tipo | Para qué |
|---|---|---|
| `id` | serial | identificador |
| `fecha` | date | fecha del avance |
| `qhipu` | text | quipu utilizado (p. ej. `QU0118`) |
| `estado` | text | pendiente · en curso · hecho · descartado |
| `notas` | text | qué se revisó o se encontró |
| `autor` | text | quién lo registra (opcional) |
| `creado` | timestamptz | momento exacto del registro |

La API es `GET /api/investigaciones?qhipu=…` (listar), `POST` (crear) y `PATCH` (cambiar el estado). No hay borrado.
Las consultas van parametrizadas, y las notas se muestran escapadas.

## Desplegar en Vercel

1. Importar este repo en Vercel: *Add New → Project*. No hace falta configurar nada: es una web estática más una
   función en `api/`.
2. Crear la base: en el proyecto, *Storage → Create Database → Neon (Postgres)*, plan gratis, y conectarla al
   proyecto. Vercel agrega sola la variable `DATABASE_URL` (o `POSTGRES_URL`; la función acepta las dos).
3. *(Opcional)* Agregar la variable `CLAVE_ESCRITURA`. Si existe, la web pide esa clave una vez para guardar avances,
   así no escribe cualquiera. Leer sigue siendo libre.
4. Volver a desplegar (*Redeploy*). La tabla se crea en el primer uso.

Cualquier PostgreSQL sirve (Neon, Supabase o propio): basta con poner su cadena de conexión en `DATABASE_URL`.

## Correr en local

```bash
npm install
DATABASE_URL=postgres://usuario@localhost:5432/mi_base npm run dev   # http://localhost:3000
npm run db    # opcional: crea la tabla a mano con psql
```

Sin `DATABASE_URL`, la web funciona igual; solo la bitácora avisa que no hay base.

## Estructura

```
index.html            página
src/css/styles.css    estilos (tema claro y oscuro)
src/js/modelo.js      modelo de Huánuco y resultados del equipo (sin datos del corpus)
src/js/firma.js       firma de seis categorías y prueba de azar (barajar grupos)
src/js/quipu-svg.js   dibujo de quipus en SVG
src/js/main.js        secciones y simulador
src/js/bitacora.js    formulario y lista de avances
api/investigaciones.js  función de Vercel (PostgreSQL)
db/schema.sql         tabla investigaciones
server/local.js       servidor local (no se despliega)
```

## Uso de IA

El código y los textos de esta web se escribieron con ayuda de Claude (Anthropic) en Claude Code. El equipo decidió
qué mostrar, revisó los resultados y es responsable del contenido. El detalle por módulo está en el repositorio del
método.

## Licencia

MIT (ver `LICENSE`). El corpus arqueológico y los materiales oficiales de la hackatón no forman parte de este
repositorio.
