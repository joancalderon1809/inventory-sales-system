import { Inventario, cargarEjemplo } from "./inventario.js";

const $ = (id) => document.getElementById(id);
const soles = (n) => "S/\u00a0" + n.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (n) => n.toLocaleString("es-PE", { maximumFractionDigits: 3 });
const plural = (u, n) => (u === "kg" || n === 1 ? u : u === "unidad" ? "unidades" : u + "s");
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fecha = (atras = 0) => { const d = new Date(); d.setDate(d.getDate() - atras); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, "0")).join("-"); };

// Guardado en el navegador
const almacen = () => new Promise((ok, mal) => {
  const r = indexedDB.open("inventario-bodega", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("bd");
  r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
});
async function leer(k) { const bd = await almacen(); return new Promise((ok, mal) => { const r = bd.transaction("bd").objectStore("bd").get(k); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); }); }
async function escribir(v) { const bd = await almacen(); return new Promise((ok, mal) => { const t = bd.transaction("bd", "readwrite"); t.objectStore("bd").put(v, "actual"); t.oncomplete = ok; t.onerror = () => mal(t.error); }); }

const SQL = await initSqlJs({ locateFile: (f) => "vendor/" + f });
let inv, demo;

function empezarDemo() { inv = new Inventario(SQL); cargarEjemplo(inv, fecha()); demo = true; }
async function guardar() {
  try { await escribir({ bytes: inv.exportar(), demo }); }
  catch { avisar("No se pudo guardar en este navegador. Descarga una copia.", true); }
}
function avisar(t, error = false) { $("aviso").textContent = t; $("aviso").className = error ? "error" : "ok"; }

const form = $("mov");
function previo() {
  const p = inv.stock().find((x) => x.id === +form.producto.value), c = +form.cantidad.value;
  $("unidad").textContent = p ? `(${plural(p.unidad, 2)})` : "";
  if (!p) return ($("previo").textContent = "Agrega tu primer producto para empezar.");
  $("previo").textContent = c > 0 && form.tipo.value !== "merma"
    ? `Total: ${soles(c * (form.tipo.value === "venta" ? p.precio : p.costo))}. Quedan ${num(p.stock)}.` : `Quedan ${num(p.stock)} ${plural(p.unidad, p.stock)}.`;
}

function pintar() {
  const s = inv.stock(), actual = form.producto.value, bajos = s.filter((p) => p.reponer).length;
  $("demo").hidden = !demo;
  form.producto.innerHTML = [...s].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join("");
  if (s.some((p) => p.id === +actual)) form.producto.value = actual;
  $("alerta").textContent = !s.length ? "Todavía no hay productos." : bajos ? `${bajos} ${bajos === 1 ? "producto llegó" : "productos llegaron"} a su mínimo.` : "Todo está sobre el mínimo.";
  $("stock").innerHTML = s.map((p) => `<tr class="${p.reponer ? "bajo" : ""}"><td>${esc(p.nombre)}${p.reponer ? "<small>Reponer</small>" : ""}</td>
    <td class="n">${num(p.stock)} ${plural(p.unidad, p.stock)}</td><td class="n">${num(p.minimo)}</td><td class="n">${soles(p.precio)}</td></tr>`).join("");
  const desde = fecha(+$("periodo").value), r = inv.resumen(desde, fecha());
  $("resumen").innerHTML = [[r.ventas, "vendido"], [r.ganancia, "ganancia sobre el costo"], [r.perdida, "perdido en merma"]].map(([v, t]) => `<div><b>${soles(v)}</b><span>${t}</span></div>`).join("");
  const top = inv.masVendidos(desde, fecha()), max = top[0]?.total || 1;
  $("top").innerHTML = top.map((p) => `<div class="fila" title="${num(p.cantidad)} ${plural(p.unidad, p.cantidad)}"><span>${esc(p.nombre)}</span><i style="width:${(100 * p.total) / max}%"></i><span>${soles(p.total)}</span></div>`).join("") || '<p class="nota">No hay ventas en este periodo.</p>';
  const h = inv.historial(5);
  $("historial").innerHTML = h.map((m) => `<li><span>${{ venta: "Venta", compra: "Compra", merma: "Merma" }[m.tipo]}: ${esc(m.nombre)}</span><span>${num(m.cantidad)} ${plural(m.unidad, m.cantidad)}</span></li>`).join("");
  $("deshacer").hidden = !h.length;
  previo();
}

form.oninput = previo;
form.onsubmit = async (e) => {
  e.preventDefault();
  try {
    inv.mover(+form.producto.value, form.tipo.value, +form.cantidad.value, fecha());
    form.cantidad.value = ""; pintar(); avisar("Registrado."); form.cantidad.focus(); await guardar();
  } catch (x) { avisar(x.message + ".", true); }
};
$("periodo").onchange = pintar;
$("deshacer").onclick = async () => { inv.deshacer(); pintar(); avisar("Se deshizo el último movimiento."); await guardar(); };
$("nuevo").onclick = () => { $("prod").reset(); $("avisoProd").textContent = ""; $("dlg").showModal(); };
$("cancelar").onclick = () => $("dlg").close();
$("prod").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    const id = inv.agregarProducto({ nombre: f.nombre.value, unidad: f.unidad.value, costo: +f.costo.value, precio: +f.precio.value, minimo: +f.minimo.value });
    if (+f.inicial.value > 0) inv.mover(id, "compra", +f.inicial.value, fecha());
    $("dlg").close(); pintar(); await guardar();
  } catch (x) { $("avisoProd").textContent = x.message + "."; $("avisoProd").className = "error"; }
};
$("vaciar").onclick = async () => { inv = new Inventario(SQL); demo = false; pintar(); avisar("Listo. Agrega tu primer producto."); await guardar(); };
$("copia").onclick = () => {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([inv.exportar()]));
  a.download = `inventario-${fecha()}.db`; a.click(); URL.revokeObjectURL(a.href);
};
$("abrir").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  if (!demo && !confirm("Esto reemplaza el inventario que tienes ahora. ¿Continuar?")) return (e.target.value = "");
  try { const otro = new Inventario(SQL, new Uint8Array(await f.arrayBuffer())); otro.stock(); inv = otro; demo = false; pintar(); avisar("Copia abierta."); await guardar(); }
  catch { avisar("Ese archivo no es una copia válida.", true); }
  e.target.value = "";
};

const previa = await leer("actual").catch(() => null);
if (previa) { inv = new Inventario(SQL, previa.bytes); demo = previa.demo; } else empezarDemo();
pintar();
