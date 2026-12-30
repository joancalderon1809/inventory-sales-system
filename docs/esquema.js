// Esquema SQLite. Las reglas del negocio viven en la base, no solo en la pantalla.
export const ESQUEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS producto (
  id      INTEGER PRIMARY KEY,
  nombre  TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (length(trim(nombre)) > 0),
  unidad  TEXT NOT NULL DEFAULT 'unidad',
  costo   REAL NOT NULL CHECK (costo >= 0),
  precio  REAL NOT NULL CHECK (precio >= 0),
  minimo  REAL NOT NULL DEFAULT 0 CHECK (minimo >= 0)
);
-- El stock nunca se escribe a mano: es la suma de los movimientos
CREATE TABLE IF NOT EXISTS movimiento (
  id          INTEGER PRIMARY KEY,
  producto_id INTEGER NOT NULL REFERENCES producto(id),
  tipo        TEXT NOT NULL CHECK (tipo IN ('compra','venta','merma')),
  cantidad    REAL NOT NULL CHECK (cantidad > 0),
  costo       REAL NOT NULL,   -- costo y precio del momento, para que
  precio      REAL NOT NULL,   -- cambiar un precio no altere el pasado
  fecha       TEXT NOT NULL    -- AAAA-MM-DD
);
CREATE INDEX IF NOT EXISTS ix_mov_producto ON movimiento(producto_id);
CREATE INDEX IF NOT EXISTS ix_mov_fecha ON movimiento(fecha);

CREATE VIEW IF NOT EXISTS v_stock AS
SELECT p.*, ROUND(COALESCE(SUM(CASE WHEN m.tipo = 'compra' THEN m.cantidad ELSE -m.cantidad END), 0), 3) + 0.0 AS stock
FROM producto p LEFT JOIN movimiento m ON m.producto_id = p.id
GROUP BY p.id;

CREATE TRIGGER IF NOT EXISTS sin_stock_negativo BEFORE INSERT ON movimiento
WHEN NEW.tipo <> 'compra'
 AND NEW.cantidad > (SELECT stock FROM v_stock WHERE id = NEW.producto_id) + 0.0005
BEGIN SELECT RAISE(ABORT, 'No hay stock suficiente'); END;
`;
