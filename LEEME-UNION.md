# Backend unificado (HU-1 a HU-5) — puerto 5000

## Cómo levantarlo
1. `docker compose up -d` (Postgres) y copiar `.env.example` a `.env`.
2. `npm install`
3. `npx prisma migrate dev --name hu5-bandeja` (agrega los campos de HU-5 a `Pedido`; si la base tenía las tablas viejas de HU-3 o HU-4, resetearla: `npx prisma migrate reset`)
4. `npx prisma db seed` (5 locales con sus cartas, usuarios y pedidos de ejemplo; clave de todos: `Prueba123`). Si la base ya tenía datos de HU1–HU4, el seed solo agrega la bandeja de HU-5 (14 pedidos de Cafetería Central del 15/09/2026 y 10 comensales).
5. `npm run dev`

## Estructura (una carpeta por historia; cada archivo lleva su historia indicada en la cabecera)
```
index.js                      principal: monta las rutas de HU1–HU5
lib/prisma.js                 cliente de Prisma compartido
prisma/schema.prisma          secciones «HU-1», «HU-2», «HU-3», «HU-4» (los campos que una historia agrega a otra van marcados; HU-5 agrega campos a `Pedido`)
prisma/seed.js                seed de HU1–HU5 (+ catalogo-hu3.json, pedidos-plantilla.json y pedidos-bandeja.json)
src/hu1-cuenta/               HISTORIA 1
src/hu2-local/                HISTORIA 2 (controllers, repositories, validaciones, utils, config, routes)
src/hu3-catalogo/             HISTORIA 3 (hu3.routes.js + mapeos.js, que HU4 también usa)
src/hu4-pedidos/              HISTORIA 4
src/hu5-bandeja/              HISTORIA 5 (hu5.routes.js)
```

## Dónde está cada historia
| HU | Archivo | Rutas |
|---|---|---|
| 1 | `src/hu1-cuenta/hu1.routes.js` | /login, /registrarUsuario, /registrarLocal, /usuarios/:id, /validar/correo, /recuperarPassword… |
| 2 | `src/hu2-local/routes/hu2.routes.js` | /locales/:id, /categorias, /productos, /grupos… |
| 3 | `src/hu3-catalogo/hu3.routes.js` | GET /catalogo/locales, /catalogo/locales/:id, /catalogo/locales/:id/productos, /catalogo/productos/:id · /carrito/:usuarioId (GET, POST, PUT, DELETE, /validar) |
| 5 | `src/hu5-bandeja/hu5.routes.js` | GET /bandeja/:localId?fecha=&ahora= (bandeja + vencidos), /bandeja/:localId/en-curso, /bandeja/:localId/resumen?fecha= · PATCH /bandeja/:localId/pedidos/:codigo/avanzar, /retroceder, /entregar, /no-recogido · POST /bandeja/:localId/pedidos/:codigo/rechazar {motivo, detalle} |
| 4 | `src/hu4-pedidos/hu4.routes.js` | GET /franjas?local=…, /pedidos/resumen/:usuarioId, /pedidos/usuario/:usuarioId, /pedidos/:codigo?usuarioId=… · POST /pedidos {usuarioId, franja} · PUT /pedidos/:codigo/cancelar {usuarioId} |

## Decisiones de la unión
- **Un solo catálogo.** HU-3 tenía sus propias tablas (`Producto`, `GrupoOpcion`, `Opcion`) y HU-2 las suyas (`productos`, `grupos_opciones`, `alternativas`). Ahora HU-3 lee las de HU-2: lo que el local edita en su carta es lo que ve el comensal. `src/hu3-catalogo/mapeos.js` traduce a la forma de JSON que ya usa el frontend de HU-3 (`precio`, `disponible`, `abierto`, `horario`, `opciones`…).
- **Rutas de lectura de HU-3 bajo `/catalogo`** porque `/locales/:id`, `/locales/:id/productos` y `/productos/:id` ya existían en HU-2 con otra respuesta. El carrito sigue en `/carrito`.
- Campos nuevos en `locales`: `calificacion` y `cantidadCalificaciones` (HU-3). `abierto` sale de `estado === "abierto"`; `horario` y `preparacion` se calculan desde `horarios` y los productos.
- Errores: HU-2 responde `{ error }`; HU-3 y HU-4 responden `{ message }` (lo que lee su frontend). El manejador de HU-3 solo atiende `/catalogo` y `/carrito`.
- **HU-4 toma el carrito de HU-3 desde la base** (el frontend solo manda `usuarioId` y `franja`); el servidor calcula importes, total, código y horas, y vacía el carrito. Modelos `Pedido` y `PedidoItem` (con `localId`).
- HU-4 antes leía `locales.horario`, `preparacion` y `abierto` como texto; ahora salen de HU-2: horario de **hoy** desde `horarios` (si hoy no abre, no hay franjas), `abierto` = estado `abierto`, preparación = promedio de los productos del local.
- `lib/prisma.js` es uno nuevo; si ya tienes el tuyo de HU-1, déjalo (solo debe exportar `prisma`).

## HU-5 — Bandeja del local (lo que se agregó)
- **Mismas tablas que HU-4.** No hay tablas nuevas: el local ve los `Pedido` de su `localId`. `Pedido` ganó `preparacionEn`, `listoEn`, `entregadoEn`, `motivoRechazo` y `detalleRechazo`.
- **Flujo de estados:** `recibido → preparacion → listo → entregado`; salidas `rechazado` (local), `cancelado` (comensal) y `no_recogido` (local, solo desde `listo`). Se puede retroceder `listo → preparacion → recibido`.
- **Cambio en HU-4:** `POST /pedidos` ahora crea el pedido en `recibido` (antes `preparacion`), para que el local lo reciba en su bandeja y lo pase a preparación. HU-4 también cuenta `recibido` en el cupo de la franja, deja cancelar pedidos `recibido`, muestra el motivo si el local rechaza, y pone `guardaHasta` (franja + 15 min) cuando el local marca «listo».
- Un pedido de otro local responde 404 (no se filtra que existe). Los motivos de rechazo válidos son los 4 del modal.
- «Faltan» y «vencidos» solo se calculan para el día de hoy (o si se manda `?ahora=HH:MM`). Si hoy el local no tiene pedidos, la bandeja muestra el día más reciente que tenga.
- Opciones y nota del comensal: HU-4 las guarda juntas en `PedidoItem.detalle` («Pan francés, Agregar queso, nota: sin cebolla»); HU-5 las separa al responder.
- Errores: `{ message }`.

## Pendiente (no se tocó)
- Las rutas de HU-5 reciben el `localId` por la URL sin verificar sesión (el proyecto aún no tiene token/autenticación en el servidor).
- `/franjas` busca el local por nombre.
- Rutas "para probar" de HU-1 que devuelven contraseñas (`POST /usuarios`, `GET /usuarios/probando/:id`, `POST /locales`) y `PUT /recuperarPassword` sin 404 si el correo no existe.
- Contraseñas en texto plano.
