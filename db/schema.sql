-- Una sola tabla, solo texto. La función /api/investigaciones la crea sola si no existe;
-- este archivo sirve para crearla a mano (psql "$DATABASE_URL" -f db/schema.sql).
CREATE TABLE IF NOT EXISTS investigaciones (
  id      SERIAL PRIMARY KEY,
  fecha   DATE        NOT NULL DEFAULT CURRENT_DATE,   -- fecha del avance
  qhipu   TEXT        NOT NULL,                        -- quipu utilizado (p. ej. QU0118)
  estado  TEXT        NOT NULL DEFAULT 'pendiente',    -- pendiente · en curso · hecho · descartado
  notas   TEXT        NOT NULL,                        -- qué se hizo o se encontró
  autor   TEXT,                                        -- quién lo registra (opcional)
  creado  TIMESTAMPTZ NOT NULL DEFAULT now()           -- momento exacto del registro
);
