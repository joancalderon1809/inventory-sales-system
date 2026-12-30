# Requisitos

**Problema.** En un negocio pequeño el stock se lleva de memoria o en un cuaderno. Se nota que falta un producto cuando el cliente ya lo pidió.

**Usuario principal.** Quien atiende el negocio, con poco tiempo y desde un celular.

## Historias de usuario

| # | Historia | Se acepta cuando |
|:--|:--|:--|
| 1 | Quiero registrar una venta rápido | Basta elegir producto y cantidad; el total aparece antes de confirmar |
| 2 | Quiero saber qué comprar | Los productos en su mínimo salen primero y marcados |
| 3 | Quiero corregir un error | Se puede deshacer el último movimiento |
| 4 | Quiero saber si gané | Se ve lo vendido, la ganancia y la merma por periodo |
| 5 | No quiero perder mis datos | Se puede guardar una copia y abrirla después |

## Riesgos

| Riesgo | Respuesta |
|:--|:--|
| El usuario pierde los datos al limpiar el navegador | Copia de seguridad visible en la cabecera |
| Se abre un archivo equivocado | Se valida antes de reemplazar el inventario |
| Los decimales dejan restos (0.1 + 0.2) | Redondeo en la base y una prueba para ese caso |

## Siguiente paso

Probarlo una semana en un negocio real y anotar qué estorba antes de agregar funciones.
