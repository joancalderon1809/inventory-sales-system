import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { Inventario, cargarEjemplo } from "../docs/inventario.js";

const SQL = await createRequire(import.meta.url)("../docs/vendor/sql-wasm.js")();
const HOY = "2026-12-30";
const nuevo = () => {
  const inv = new Inventario(SQL);
  const id = inv.agregarProducto({ nombre: "Arroz", unidad: "kg", costo: 3, precio: 4, minimo: 5 });
  return { inv, id };
};

test("el stock es compras menos ventas y mermas", () => {
  const { inv, id } = nuevo();
  inv.mover(id, "compra", 10, HOY); inv.mover(id, "venta", 2.5, HOY); inv.mover(id, "merma", 0.5, HOY);
  assert.equal(inv.stock()[0].stock, 7);
});
test("no deja vender más de lo que hay", () => {
  const { inv, id } = nuevo();
  inv.mover(id, "compra", 3, HOY);
  assert.throws(() => inv.mover(id, "venta", 3.1, HOY), /No hay stock suficiente/);
  assert.equal(inv.stock()[0].stock, 3);
  inv.mover(id, "venta", 3, HOY);
  assert.equal(inv.stock()[0].stock, 0);
});
test("vender por partes decimales no deja restos", () => {
  const { inv, id } = nuevo();
  inv.mover(id, "compra", 0.3, HOY);
  for (let i = 0; i < 3; i++) inv.mover(id, "venta", 0.1, HOY);
  assert.equal(inv.stock()[0].stock, 0);
});
test("avisa cuando el stock llega al mínimo", () => {
  const { inv, id } = nuevo();
  inv.mover(id, "compra", 6, HOY); assert.equal(inv.stock()[0].reponer, 0);
  inv.mover(id, "venta", 1, HOY); assert.equal(inv.stock()[0].reponer, 1);
});
test("cambiar el precio no altera ventas pasadas", () => {
  const { inv, id } = nuevo();
  inv.mover(id, "compra", 10, HOY); inv.mover(id, "venta", 2, HOY);
  inv.cambiarPrecio(id, 5, 9);
  assert.deepEqual(inv.resumen(HOY, HOY), { ventas: 8, ganancia: 2, perdida: 0 });
});
test("rechaza datos inválidos", () => {
  const { inv, id } = nuevo();
  assert.throws(() => inv.mover(id, "venta", 0, HOY), /mayor que cero/);
  assert.throws(() => inv.mover(id, "venta", NaN, HOY), /mayor que cero/);
  assert.throws(() => inv.mover(999, "venta", 1, HOY), /Elige un producto/);
  assert.throws(() => inv.agregarProducto({ nombre: " arroz ", costo: 1, precio: 1 }), /ya existe/);
  assert.throws(() => inv.agregarProducto({ nombre: "Sal", costo: -1, precio: 1 }));
});
test("la copia de seguridad recupera todo", () => {
  const { inv, id } = nuevo();
  inv.mover(id, "compra", 10, HOY);
  const otra = new Inventario(SQL, inv.exportar());
  assert.equal(otra.stock()[0].stock, 10);
  assert.throws(() => otra.mover(id, "venta", 11, HOY), /No hay stock/);
});
test("deshacer quita solo el último movimiento", () => {
  const { inv, id } = nuevo();
  inv.mover(id, "compra", 10, HOY); inv.mover(id, "venta", 4, HOY); inv.deshacer();
  assert.equal(inv.stock()[0].stock, 10);
});
test("los datos de ejemplo cargan y muestran alertas", () => {
  const inv = new Inventario(SQL); cargarEjemplo(inv, HOY);
  assert.equal(inv.stock().length, 7);
  assert.ok(inv.stock().some((p) => p.reponer));
  assert.ok(inv.resumen("2026-12-24", HOY).ganancia > 0);
});
