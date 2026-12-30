# Inventario de bodega

Control de stock para una bodega o un puesto de mercado: registra ventas, compras y mermas, avisa qué reponer y calcula la ganancia.

**[Probar la aplicación](https://stuar18.github.io/inventario-bodega/)**

![Pantalla con el registro de ventas, el resultado de la semana y el stock](docs/captura.png)

## Qué hace

- Registra ventas, compras y mermas en pocos pasos, también desde el celular
- Impide vender más de lo que hay
- Avisa cuando un producto llega a su mínimo
- Muestra lo vendido, la ganancia sobre el costo y lo perdido en merma
- Guarda y recupera una copia de seguridad

Los datos se quedan en el navegador del usuario. No hay cuentas ni servidor.

## Cómo está hecho

La aplicación usa una base de datos **SQLite** que corre dentro del navegador con [sql.js](https://github.com/sql-js/sql.js).

```mermaid
erDiagram
  PRODUCTO ||--o{ MOVIMIENTO : tiene
  PRODUCTO {
    int id
    text nombre
    real costo
    real precio
    real minimo
  }
  MOVIMIENTO {
    int id
    int producto_id
    text tipo
    real cantidad
    real costo
    real precio
    text fecha
  }
```

- **El stock no se guarda, se calcula** sumando los movimientos. Así siempre se puede explicar de dónde sale.
- **Un trigger** rechaza la venta si falta stock, aunque la pantalla falle.
- **Cada movimiento guarda su precio y su costo.** Cambiar un precio hoy no altera la ganancia de ayer.

## Cómo correrlo

```bash
npm start     # abre http://localhost:8000
npm test      # 9 pruebas, sin instalar nada más
```

## Límites

- Los datos no pasan solos de un dispositivo a otro: hay que mover la copia.
- Borrar los datos del navegador borra el inventario si no se guardó una copia.
- La ganancia no descuenta alquiler, luz ni otros gastos.

[Requisitos y riesgos](gestion/requisitos.md). Hecho con apoyo de herramientas de IA.
