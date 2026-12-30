# Arquitectura

```mermaid
flowchart LR
  UI[Interfaz<br/>React] -->|HTTP| API[API<br/>Hono]
  API --> D[Dominio<br/>redondeo, costo promedio]
  API --> DB[(PostgreSQL)]
```

```mermaid
erDiagram
  stores ||--o{ memberships : emplea
  stores ||--o{ products : vende
  stores ||--o{ shifts : abre
  shifts ||--o{ sales : registra
  shifts ||--o{ cash_movements : registra
  sales ||--|{ sale_items : contiene
  products ||--o{ sale_items : aparece
  products ||--o{ stock_movements : explica
```

## Decisiones

**Una venta se guarda completa o no se guarda.** Precio, stock y número de venta se resuelven en una sola transacción. Si falta stock de un producto, no se descuenta ninguno.

**Dos cajeros no venden la misma última unidad.** La venta bloquea sus productos, siempre en el mismo orden para que dos ventas no se esperen entre sí. Además, la base rechaza un stock negativo.

**Reintentar no cobra dos veces.** El navegador envía una clave por venta. Si se corta la conexión y se repite el envío, la API devuelve la venta original.

**El precio lo pone el servidor.** El navegador solo dice qué producto y cuánto.

**Todo cambio de stock deja un movimiento** con su cantidad, el saldo y la persona. Así se puede explicar cualquier diferencia.

**Cada venta copia nombre, precio y costo.** Cambiar un precio hoy no altera la ganancia de ayer.

**Los productos se ocultan, no se borran**, porque las ventas pasadas los necesitan.

**La misma API corre en el servidor y en el navegador.** En producción usa PostgreSQL. En desarrollo, en las pruebas y en la versión de navegador usa PGlite, que es PostgreSQL compilado a WebAssembly.

## Reglas de cálculo

- **Costo promedio:** se recalcula en cada compra según las unidades que ya había.
- **Redondeo en efectivo:** baja a 10 céntimos, a favor del cliente. Los pagos digitales cobran el monto exacto.
- **Ganancia:** lo cobrado menos el costo promedio al momento de la venta. No descuenta gastos del negocio.
