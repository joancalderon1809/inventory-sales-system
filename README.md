# Inventory & Sales System

Punto de venta, inventario y caja para bodegas y puestos de mercado.

[Abrir la aplicación](https://joancalderon1809.github.io/inventory-sales-system/) · [Arquitectura](docs/arquitectura.md)

[![CI](https://github.com/joancalderon1809/inventory-sales-system/actions/workflows/ci.yml/badge.svg)](https://github.com/joancalderon1809/inventory-sales-system/actions/workflows/ci.yml)

![Pantalla de venta con los productos y el cobro](docs/images/vender.png)

## Qué hace

- **Vender:** busca por nombre o código de barras, vende por unidad o por kilo y calcula el vuelto. Registra efectivo, Yape, Plin y tarjeta.
- **Inventario:** compras con costo promedio, mermas, conteos y el historial de cada producto. Avisa qué reponer.
- **Caja:** apertura, ingresos, retiros y cierre con la diferencia entre lo esperado y lo contado.
- **Resultados:** ventas y ganancia por día, los productos que más dejan y lo perdido en merma.
- **Personal:** el cajero vende y maneja la caja, pero no ve costos ni ganancias.

| Inventario | Resultados |
| --- | --- |
| ![Lista de productos con stock, costo y margen](docs/images/productos.png) | ![Ventas y ganancia por día](docs/images/resultados.png) |

## Tecnología

TypeScript, React, Hono, PostgreSQL, Docker y GitHub Actions.

## Cómo ejecutarlo

Con Docker:

```bash
docker compose up --build
```

Sin Docker, con Node 22. Usa una base de datos local, sin instalar nada más:

```bash
npm install
npm run build
SEED=true npm start
```

Abre `http://localhost:3000` y entra con `rosa@ejemplo.pe` y la contraseña `mi-bodega-2026`.

## Publicarlo en la nube

El archivo `render.yaml` describe el servicio y su base de datos para Render: crea un Blueprint y elige este repositorio. También funciona en cualquier servicio que acepte contenedores, con la variable `DATABASE_URL`.

## Pruebas

```bash
npm test
```

Cubren dos cajeros vendiendo la última unidad, ventas repetidas por una mala conexión, el cuadre de caja, los permisos y el aislamiento entre negocios. En cada cambio se ejecutan dos veces: con la base embebida y con PostgreSQL.

## Limitaciones

- El enlace de arriba abre la versión de navegador: guarda los datos en ese navegador y no los comparte. Para usarlo con varias cajas hay que instalar la versión con servidor.
- No emite boletas ni facturas electrónicas.
- Yape, Plin y tarjeta se registran a mano; el sistema no confirma el pago.
- Necesita conexión con el servidor para vender.

Hecho con apoyo de herramientas de IA. Licencia MIT.
