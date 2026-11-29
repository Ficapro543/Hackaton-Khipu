# Guion del pitch · 3 minutos

Láminas: `slides/index.html` (flechas para avanzar) o `slides/pitch.pdf`. Demo: https://quipus-huanuco.vercel.app
Las frases en cursiva son para decir casi textuales.

**Antes de entrar:**
- dejar abierta la web en otra pestaña, ya en la sección *En vivo* (tecla **D**);
- tener en el escritorio `cords.csv` y `quipus.csv` (de `datos/corpus/medium/`).

| Lámina | Tiempo | Acumulado |
|---|---|---|
| 1 · Portada | 10 s | 0:10 |
| 2 · El problema | 30 s | 0:40 |
| 3 · La respuesta | 30 s | 1:10 |
| 4 · Demo en vivo | 55 s | 2:05 |
| 5 · Cómo lo hicimos | 35 s | 2:40 |
| 6 · Qué queda | 20 s | 3:00 |

## 1 · Portada (10 s)
*"Somos Nudos del LAAD. Respondimos la pregunta 2: qué quipus arqueológicos registran lo mismo que el quipu de
Huánuco."*

## 2 · El problema (30 s)
- *"En 1549 un khipukamayuq leyó un quipu ante los visitadores: cuántas personas daban 4000 casas a cada servicio.
  Alejo Rojas lo reconstruye en dos secciones, seis categorías y dos cierres de 500."*
- *"Como dijo Rojas, el quipu se define por su formato. Así que no buscamos los mismos números: buscamos el mismo
  formato en 398 quipus de museos."*

## 3 · La respuesta (30 s)
- *"Estos son nuestros cinco candidatos. El más sólido es QU0118, del Museo de Berlín: calza con el orden real de
  Huánuco mejor que con 173 de 179 reordenamientos, y con números del tamaño del modelo."*
- *"Y algo importante: en todo el corpus hay 13 quipus parecidos, cuando el azar daría 14. Este tipo de registro es raro,
  como predijo Rojas. Por eso son candidatos para revisar en el museo, no hallazgos."*

## 4 · Demo en vivo (55 s)
Cambiar a la pestaña de la web.
1. **Portada** (5 s): pasar el cursor por las cuerdas. *"Este es el modelo de Huánuco."*
2. **En vivo** (tecla D, 30 s): arrastrar `cords.csv` y `quipus.csv`, escribir `QU0118` y apretar *Analizar*.
   *"Subimos el corpus, que se lee solo en el navegador. En dos segundos el método pinta dónde está el patrón, compara
   el reparto con Huánuco y lo mide contra 300 desórdenes: no parece casualidad."*
3. **Versión completa** (15 s): apretar *Proceso completo*. *"Y esto es el corpus entero, 398 quipus con 1000
   desórdenes cada uno, en unos diez segundos."*
4. **Bitácora** (5 s, si da el tiempo): *"Y un investigador puede anotar aquí lo que revisa en el museo."*

Volver a las láminas.

## 5 · Cómo lo hicimos (35 s)
Seguir el diagrama de izquierda a derecha:
- *"Partimos de 587 fichas; 398 son evaluables, leyendo las cuerdas sin nudos como cero, como indicó Rojas."*
- *"La firma busca el formato de Huánuco: dos grupos seguidos, cortes de mayor a menor, dos cierres y el reparto de las
  seis categorías, sin importar la escala. 281 quipus tienen esa estructura."*
- *"Para saber si es casualidad, desordenamos los grupos de cada quipu mil veces, y diez mil para los mejores,
  corrigiendo por mirar con diez lentes."*
- *"Después, los filtros: fuera los candidatos con más de la mitad de las cuerdas rotas, y el bloque debe aparecer una
  sola vez. Quedan cinco."*
- Señalar la franja de abajo: *"Y antes de todo, validamos: escondimos el modelo en 60 quipus reales y el método lo
  encuentra en el 78 al 100 % de los casos según el error, con 3 % de falsas alarmas."*

## 6 · Qué queda (20 s)
*"Nos quedan tres cosas:*
- *ningún candidato sobrevive a la corrección por haber revisado cientos de quipus;*
- *en los quipus chicos la prueba pierde fuerza;*
- *y la variante de la costa, las seis categorías locales que Rojas espera en Lima e Ica, ya la detectamos y falta
  aplicarla al corpus.*

*El siguiente paso es revisar QU0118 y QU0485 en el museo. Todo es público para que cualquiera lo repita. Gracias."*

## Si falla algo en la demo
- **No carga el CSV:** mostrar la sección *¿Es casualidad?*, que no necesita archivos. Ahí se esconde el modelo en un
  quipu inventado y se ve cómo lo encuentra.
- **No hay internet:** abrir `slides/pitch.pdf` y contar la demo con la lámina 4.

## Preguntas probables (respuestas cortas)
| Pregunta | Respuesta |
|---|---|
| ¿Por qué el p de la demo no es igual al de la lámina? | Cada corrida desordena al azar. Con 1000 desórdenes el p varía un poco; el oficial se fijó con 10 000 |
| ¿Por qué no machine learning? | Hay un solo ejemplo del género. Probamos clustering y embeddings: separan por tamaño y sitio, no por tipo de documento |
| ¿Cómo saben que no es casualidad? | Prueba de permutación con corrección, y validación con patrones escondidos: 78-100 % de detección según el error (93-100 % con 10 %), 3.3 % de falsas alarmas |
| ¿Por qué sacaron QU0049 y QU0491? | Más de la mitad de las cuerdas de su candidato están rotas (edición Large): sus sumas no son confiables |
| ¿Usaron IA? | Sí, como asistente de código y redacción, declarado en el README. Las decisiones de método las tomó el equipo |
