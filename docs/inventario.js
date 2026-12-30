import { ESQUEMA } from "./esquema.js";

export class Inventario {
  constructor(SQL, bytes) {
    this.db = bytes ? new SQL.Database(bytes) : new SQL.Database();
    this.db.exec(ESQUEMA);
  }
  filas(sql, p = []) {
    const st = this.db.prepare(sql), r = [];
    try { st.bind(p); while (st.step()) r.push(st.getAsObject()); } finally { st.free(); }
    return r;
  }
  agregarProducto({ nombre, unidad = "unidad", costo, precio, minimo = 0 }) {
    nombre = nombre.trim();
    if (this.filas("SELECT 1 FROM producto WHERE nombre = ?", [nombre]).length) throw new Error("Ese producto ya existe");
    this.db.run("INSERT INTO producto (nombre, unidad, costo, precio, minimo) VALUES (?,?,?,?,?)", [nombre, unidad, costo, precio, minimo]);
    return this.filas("SELECT last_insert_rowid() AS id")[0].id;
  }
  mover(productoId, tipo, cantidad, fecha) {
    const [p] = this.filas("SELECT costo, precio FROM producto WHERE id = ?", [productoId]);
    if (!p) throw new Error("Elige un producto");
    if (!(cantidad > 0)) throw new Error("La cantidad debe ser mayor que cero");
    this.db.run("INSERT INTO movimiento (producto_id, tipo, cantidad, costo, precio, fecha) VALUES (?,?,?,?,?,?)",
      [productoId, tipo, cantidad, p.costo, p.precio, fecha]);
  }
  cambiarPrecio(id, costo, precio) { this.db.run("UPDATE producto SET costo = ?, precio = ? WHERE id = ?", [costo, precio, id]); }
  stock() { return this.filas("SELECT *, stock <= minimo AS reponer FROM v_stock ORDER BY reponer DESC, nombre"); }
  resumen(desde, hasta) {
    return this.filas(`SELECT
        COALESCE(SUM(CASE WHEN tipo='venta' THEN cantidad*precio END),0) AS ventas,
        COALESCE(SUM(CASE WHEN tipo='venta' THEN cantidad*(precio-costo) END),0) AS ganancia,
        COALESCE(SUM(CASE WHEN tipo='merma' THEN cantidad*costo END),0) AS perdida
      FROM movimiento WHERE fecha BETWEEN ? AND ?`, [desde, hasta])[0];
  }
  masVendidos(desde, hasta, n = 5) {
    return this.filas(`SELECT p.nombre, p.unidad, SUM(m.cantidad) AS cantidad, SUM(m.cantidad*m.precio) AS total
      FROM movimiento m JOIN producto p ON p.id = m.producto_id
      WHERE m.tipo='venta' AND m.fecha BETWEEN ? AND ?
      GROUP BY p.id ORDER BY total DESC LIMIT ?`, [desde, hasta, n]);
  }
  historial(n = 12) {
    return this.filas(`SELECT m.id, m.fecha, m.tipo, m.cantidad, p.nombre, p.unidad FROM movimiento m
      JOIN producto p ON p.id = m.producto_id ORDER BY m.id DESC LIMIT ?`, [n]);
  }
  // Solo se deshace el último movimiento: borrar uno antiguo podría dejar stock negativo
  deshacer() { this.db.run("DELETE FROM movimiento WHERE id = (SELECT MAX(id) FROM movimiento)"); }
  exportar() { const b = this.db.export(); this.db.run("PRAGMA foreign_keys = ON"); return b; }
}

export function cargarEjemplo(inv, hoy) {
  const dia = (n) => { const d = new Date(hoy + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
  const P = [["Arroz a granel","kg",3.6,4.5,20,75],["Azúcar rubia","kg",3.1,3.9,15,48],["Aceite 900 ml","unidad",7.2,8.9,12,42],
    ["Leche evaporada","lata",3.5,4.2,24,96],["Huevos","kg",6.8,8.2,10,40],["Fideos 500 g","unidad",2.1,2.9,15,40],["Atún en lata","lata",4.9,6.3,12,25]];
  const V = [[4,3,1,5,2,3,1],[6,2,2,8,3,2,2],[3,4,3,6,2,4,1],[7,3,2,9,4,3,3],[5,5,4,7,3,2,2],[8,4,3,10,4,5,2],[9,5,4,12,5,4,2]];
  const ids = P.map(([nombre, unidad, costo, precio, minimo, c]) => {
    const id = inv.agregarProducto({ nombre, unidad, costo, precio, minimo });
    inv.mover(id, "compra", c, dia(7)); return id;
  });
  V.forEach((f, i) => f.forEach((c, j) => inv.mover(ids[j], "venta", c, dia(6 - i))));
  inv.mover(ids[4], "merma", 1, dia(2));
}
