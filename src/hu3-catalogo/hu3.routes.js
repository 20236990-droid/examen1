// ============================================================================
// HISTORIA 3 — Catálogo y carrito (rutas /catalogo/... y /carrito/...)
// ============================================================================
import { Router } from "express"
import { prisma } from "../../lib/prisma.js"
import { aLocal, aOpcion, aProducto, incluirLocal } from "./mapeos.js"

// HU-3 — Catálogo y carrito. Lee el catálogo que el local edita en HU-2 (mismas tablas).
// Errores: { "message": "..." } (es lo que lee el frontend de HU-3).
const router = Router()

// Límite por cada detalle del carrito (producto + opciones + nota).
const MAX_CANTIDAD = 50

function idValido(id) {
    return Number.isInteger(id) && id > 0 && id <= 2147483647
}

function errorHTTP(status, message) {
    const error = new Error(message)
    error.status = status
    return error
}

// ----- Catálogo (lectura). Van bajo /catalogo para no chocar con /locales y /productos de HU-2. -----

router.get("/catalogo/locales", async function (req, resp) {
    const locales = await prisma.locales.findMany({
        omit: { contrasena: true },
        include: incluirLocal,
        orderBy: { id: "asc" }
    })
    resp.json(locales.map(aLocal))
})

router.get("/catalogo/locales/:id", async function (req, resp) {
    const id = Number(req.params.id)

    if (!idValido(id)) {
        resp.status(400).json({ message: "ID incorrecto" })
        return
    }

    const local = await prisma.locales.findUnique({
        where: { id: id },
        omit: { contrasena: true },
        include: incluirLocal
    })

    if (local == null) {
        resp.status(404).json({ message: "Local no encontrado" })
        return
    }

    resp.json(aLocal(local))
})

router.get("/catalogo/locales/:id/productos", async function (req, resp) {

    const id = Number(req.params.id)

    if (!idValido(id)) {
        resp.status(400).json({ message: "ID incorrecto" })
        return
    }

    const nombre = req.query.nombre
    const categoria = req.query.categoria
    const precio = req.query.precio

    if ((nombre !== undefined && typeof nombre !== "string") ||
        (categoria !== undefined && typeof categoria !== "string") ||
        (precio !== undefined && typeof precio !== "string")) {
        resp.status(400).json({ message: "Filtros incorrectos" })
        return
    }

    const local = await prisma.locales.findUnique({
        where: { id: id },
        select: { id: true }
    })

    if (local == null) {
        resp.status(404).json({ message: "Local no encontrado" })
        return
    }

    // Los productos "retirados" por el local no aparecen en el catálogo.
    const filtros = {
        localId: id,
        disponibilidad: { not: "retirado" }
    }

    if (nombre) {
        filtros.nombre = { contains: nombre, mode: "insensitive" }
    }

    if (categoria) {
        filtros.categoria = { nombre: categoria }
    }

    if (precio !== undefined) {

        if (precio.trim() === "" || !Number.isFinite(Number(precio)) || Number(precio) < 0) {
            resp.status(400).json({ message: "Precio incorrecto" })
            return
        }

        filtros.precioCent = { lte: Math.round(Number(precio) * 100) }
    }

    const productos = await prisma.productos.findMany({
        where: filtros,
        include: { categoria: true },
        orderBy: { id: "asc" }
    })

    resp.json(productos.map(aProducto))
})

router.get("/catalogo/productos/:id", async function (req, resp) {

    const id = Number(req.params.id)

    if (!idValido(id)) {
        resp.status(400).json({ message: "ID incorrecto" })
        return
    }

    const producto = await prisma.productos.findUnique({
        where: { id: id },
        include: {
            categoria: true,
            local: { omit: { contrasena: true }, include: incluirLocal },
            gruposOpciones: { include: { alternativas: true } }
        }
    })

    if (producto == null || producto.disponibilidad === "retirado") {
        resp.status(404).json({ message: "Producto no encontrado" })
        return
    }

    resp.json(aProducto(producto))
})

// ----- Carrito -----
router.get("/carrito/:usuarioId", async function (req, resp) {

    const usuarioId = Number(req.params.usuarioId)

    if (!idValido(usuarioId)) {
        resp.status(400).json({
            message: "ID incorrecto"
        })
        return
    }

    const carrito = await prisma.carrito.findUnique({
        where: {
            usuarioId: usuarioId
        },
        include: {
            local: { omit: { contrasena: true }, include: incluirLocal },
            detalles: {
                orderBy: { id: "asc" },
                include: {
                    producto: { include: { categoria: true } },
                    opciones: {
                        include: {
                            opcion: true
                        }
                    }
                }
            }
        }
    })

    if (carrito == null) {
        resp.json({
            detalles: [],
            subtotal: "0.00"
        })
        return
    }

    let subtotal = 0

    for (const detalle of carrito.detalles) {

        let precio = detalle.producto.precioCent

        for (const seleccion of detalle.opciones) {
            precio += seleccion.opcion.precioExtraCent
        }

        const total = precio * detalle.cantidad

        detalle.precioUnitario = (precio / 100).toFixed(2)
        detalle.subtotal = (total / 100).toFixed(2)
        detalle.producto = aProducto(detalle.producto)
        for (const seleccion of detalle.opciones) {
            seleccion.opcion = aOpcion(seleccion.opcion)
        }

        subtotal += total
    }

    carrito.subtotal = (subtotal / 100).toFixed(2)
    carrito.local = aLocal(carrito.local)

    resp.json(carrito)
})
router.post("/carrito/:usuarioId/validar", async function (req, resp) {

    const usuarioId = Number(req.params.usuarioId)

    if (!idValido(usuarioId)) {
        resp.status(400).json({
            message: "ID incorrecto"
        })
        return
    }

    const carrito = await prisma.carrito.findUnique({
        where: {
            usuarioId: usuarioId
        },
        include: {
            local: { omit: { contrasena: true } },
            detalles: {
                include: {
                    producto: { include: { categoria: true } }
                }
            }
        }
    })

    if (carrito == null || carrito.detalles.length === 0) {
        resp.status(400).json({
            message: "El carrito está vacío"
        })
        return
    }

    if (carrito.local == null || carrito.local.estado !== "abierto") {
        resp.status(409).json({
            message: "El local se encuentra cerrado"
        })
        return
    }

    if (carrito.detalles.some(detalle => detalle.producto.localId !== carrito.localId)) {
        resp.status(409).json({
            message: "El carrito contiene productos de otro local. Vacía el carrito y vuelve a agregar los productos"
        })
        return
    }

    const agotados = carrito.detalles.filter(
        detalle => detalle.producto.disponibilidad !== "disponible"
    )

    if (agotados.length > 0) {
        resp.status(409).json({
            message: "Hay productos agotados",
            productos: agotados.map(detalle => ({ ...detalle, producto: aProducto(detalle.producto) }))
        })
        return
    }

    resp.json({
        message: "Todos los productos están disponibles"
    })
})


// Agregar, cambiar de local o reemplazar un producto agotado.
router.post("/carrito/:usuarioId", async function (req, resp) {

    const usuarioId = Number(req.params.usuarioId)
    const {
        productoId,
        cantidad,
        nota,
        opciones = [],
        cambiarLocal = false,
        reemplazarDetalleId
    } = req.body || {}

    if (!idValido(usuarioId) || !idValido(productoId) ||
        !Number.isInteger(cantidad) || cantidad <= 0 ||
        !Array.isArray(opciones) ||
        opciones.some(id => !idValido(id)) ||
        new Set(opciones).size !== opciones.length ||
        typeof cambiarLocal !== "boolean") {
        resp.status(400).json({ message: "Datos incorrectos" })
        return
    }

    if (cantidad > MAX_CANTIDAD) {
        resp.status(400).json({ message: "La cantidad máxima es " + MAX_CANTIDAD })
        return
    }

    if (reemplazarDetalleId !== undefined && !idValido(reemplazarDetalleId)) {
        resp.status(400).json({ message: "ID del detalle incorrecto" })
        return
    }

    if (nota != null && typeof nota !== "string") {
        resp.status(400).json({ message: "Nota incorrecta" })
        return
    }

    const notaNormalizada = (nota || "").trim()

    let detalle

    // Reintentar si Prisma detecta un conflicto.
    for (let intento = 1; intento <= 3; intento++) {
        try {
            detalle = await prisma.$transaction(async function (tx) {

                // Consultar y validar dentro de la misma transacción que guarda el carrito.
                const producto = await tx.productos.findUnique({
                    where: { id: productoId },
                    include: {
                        local: { omit: { contrasena: true } },
                        gruposOpciones: { include: { alternativas: true } }
                    }
                })

                if (producto == null || producto.disponibilidad === "retirado") {
                    throw errorHTTP(404, "Producto no encontrado")
                }

                if (producto.local.estado !== "abierto") {
                    throw errorHTTP(409, "El local se encuentra cerrado")
                }

                if (producto.disponibilidad !== "disponible") {
                    throw errorHTTP(409, "Producto agotado")
                }

                const opcionesValidas = producto.gruposOpciones.flatMap(grupo => grupo.alternativas)

                for (const opcionId of opciones) {

                    let encontrado = false

                    for (const opcion of opcionesValidas) {

                        if (opcion.id === opcionId) {
                            encontrado = true
                            break
                        }

                    }

                    if (!encontrado) {
                        throw errorHTTP(400, "Opción incorrecta")
                    }
                }

                for (const grupo of producto.gruposOpciones) {

                    let cantidadSeleccionadas = 0
                    //Recorre las opciones del grupo, por ejemplo si estamos en tipo de pan recorre: integral,normal y ciabatta
                    for (const opcion of grupo.alternativas) {
                        //Recorre los indicadores que selecciono el cliente como pan integral, queso extra, para llevar
                        for (const opcionId of opciones) {

                            if (opcion.id === opcionId) {
                                cantidadSeleccionadas++
                                break
                            }
                        }
                    }

                    if (grupo.obligatorio && cantidadSeleccionadas === 0) {
                        throw errorHTTP(400, "Debes seleccionar: " + grupo.nombre)
                    }

                    if (grupo.tipoSeleccion !== "multiple" && cantidadSeleccionadas > 1) {
                        throw errorHTTP(400, "Solo puedes elegir una opción de " + grupo.nombre)
                    }
                }

                let carrito = await tx.carrito.findUnique({
                    where: { usuarioId: usuarioId }
                })

                // Reemplazo: solamente un detalle agotado del carrito de este usuario.
                if (reemplazarDetalleId !== undefined) {
                    if (carrito == null) {
                        throw errorHTTP(409, "Carrito no encontrado")
                    }

                    const detalleAnterior = await tx.detalleCarrito.findFirst({
                        where: {
                            id: reemplazarDetalleId,
                            carritoId: carrito.id,
                            producto: { disponibilidad: { not: "disponible" } }
                        }
                    })

                    if (detalleAnterior == null) {
                        throw errorHTTP(409, "No se encontró el producto agotado")
                    }

                    if (carrito.localId !== producto.localId) {
                        throw errorHTTP(409, "El producto debe pertenecer al mismo local")
                    }

                    await tx.detalleCarrito.delete({ where: { id: reemplazarDetalleId } })
                }

                if (carrito == null) {
                    // El usuario debe existir por la nueva relación con usuarios.
                    const usuario = await tx.usuarios.findUnique({
                        where: { id: usuarioId },
                        select: { id: true }
                    })

                    if (usuario == null) {
                        throw errorHTTP(404, "Usuario no encontrado")
                    }

                    carrito = await tx.carrito.create({
                        data: { usuarioId: usuarioId, localId: producto.localId }
                    })
                }

                // Cambio de local: conservar el texto que reconoce el modal del frontend.
                if (carrito.localId != null && carrito.localId !== producto.localId) {
                    if (cambiarLocal !== true) {
                        throw errorHTTP(409, "El carrito contiene productos de otro local")
                    }

                    await tx.detalleCarrito.deleteMany({ where: { carritoId: carrito.id } })

                    carrito = await tx.carrito.update({
                        where: { id: carrito.id },
                        data: { localId: producto.localId }
                    })
                }

                if (carrito.localId == null) {
                    carrito = await tx.carrito.update({
                        where: { id: carrito.id },
                        data: { localId: producto.localId }
                    })
                }

                // Agrupar únicamente productos con las mismas opciones y nota.
                const detalles = await tx.detalleCarrito.findMany({
                    where: { carritoId: carrito.id, productoId: productoId },
                    include: { opciones: true },
                    orderBy: { id: "asc" }
                })

                const iguales = detalles.filter(detalle =>
                    (detalle.nota || "").trim() === notaNormalizada &&
                    detalle.opciones.length === opciones.length &&
                    detalle.opciones.every(opcion => opciones.includes(opcion.opcionId))
                )

                if (iguales.length > 0) {
                    let cantidadTotal = cantidad

                    for (const item of iguales) {
                        cantidadTotal += item.cantidad
                    }

                    if (cantidadTotal > MAX_CANTIDAD) {
                        throw errorHTTP(400, "La cantidad máxima es " + MAX_CANTIDAD)
                    }

                    // Consolidar también las filas duplicadas de esta configuración.
                    if (iguales.length > 1) {
                        for (let i = 1; i < iguales.length; i++) {
                            await tx.detalleCarrito.delete({
                                where: { id: iguales[i].id }
                            })
                        }
                    }

                    return await tx.detalleCarrito.update({
                        where: { id: iguales[0].id },
                        data: { cantidad: cantidadTotal },
                        include: { opciones: true }
                    })
                }

                return await tx.detalleCarrito.create({
                    data: {
                        carritoId: carrito.id,
                        productoId: productoId,
                        cantidad: cantidad,
                        nota: notaNormalizada || null,
                        opciones: {
                            create: opciones.map(id => ({ opcionId: id }))
                        }
                    },
                    include: { opciones: true }
                })
            }, {
                isolationLevel: "Serializable"
            })
            break
        } catch (error) {
            if (intento === 3 ||
                (error.code !== "P2034" && error.code !== "P2002")) {
                throw error
            }
        }
    }

    // Se mantiene 201 para las operaciones exitosas del POST existente.
    resp.status(201).json(detalle)
})

router.put("/carrito/:usuarioId/:detalleId", async function (req, resp) {

    const usuarioId = Number(req.params.usuarioId)
    const detalleId = Number(req.params.detalleId)
    const cantidad = req.body?.cantidad

    if (!idValido(usuarioId) || !idValido(detalleId) ||
        !Number.isInteger(cantidad) || cantidad <= 0 || cantidad > 2147483647) {
        resp.status(400).json({ message: "Datos incorrectos" })
        return
    }

    let actualizado

    // Reintentar si Prisma detecta un conflicto.
    for (let intento = 1; intento <= 3; intento++) {
        try {
            actualizado = await prisma.$transaction(async function (tx) {
                const detalle = await tx.detalleCarrito.findFirst({
                    where: {
                        id: detalleId,
                        carrito: { usuarioId: usuarioId }
                    },
                    include: { producto: { include: { local: { omit: { contrasena: true } } } } }
                })

                if (detalle == null) {
                    throw errorHTTP(404, "Producto no encontrado en el carrito")
                }

                // Permitir disminuir o quitar, incluso si el producto se agotó o el local cerró.
                if (cantidad > detalle.cantidad) {
                    if (cantidad > MAX_CANTIDAD) {
                        throw errorHTTP(400, "La cantidad máxima es " + MAX_CANTIDAD)
                    }

                    if (detalle.producto.disponibilidad !== "disponible") {
                        throw errorHTTP(409, "Producto agotado")
                    }

                    if (detalle.producto.local.estado !== "abierto") {
                        throw errorHTTP(409, "El local se encuentra cerrado")
                    }
                }

                return await tx.detalleCarrito.update({
                    where: { id: detalleId },
                    data: { cantidad: cantidad }
                })
            }, {
                isolationLevel: "Serializable"
            })
            break
        } catch (error) {
            if (intento === 3 ||
                (error.code !== "P2034" && error.code !== "P2002")) {
                throw error
            }
        }
    }

    resp.json(actualizado)
})

router.delete("/carrito/:usuarioId/:detalleId", async function (req, resp) {

    const usuarioId = Number(req.params.usuarioId)
    const detalleId = Number(req.params.detalleId)

    if (!idValido(usuarioId) ||
        !idValido(detalleId)) {

        resp.status(400).json({
            message: "Datos incorrectos"
        })
        return
    }

    let eliminado

    // Reintentar si Prisma detecta un conflicto.
    for (let intento = 1; intento <= 3; intento++) {
        try {
            eliminado = await prisma.$transaction(async function (tx) {

                const detalle = await tx.detalleCarrito.findFirst({
                    where: {
                        id: detalleId,
                        carrito: {
                            usuarioId: usuarioId
                        }
                    }
                })

                if (detalle == null) {
                    return null
                }

                await tx.detalleCarrito.delete({
                    where: {
                        id: detalleId
                    }
                })

                const cantidad = await tx.detalleCarrito.count({
                    where: {
                        carritoId: detalle.carritoId
                    }
                })

                if (cantidad === 0) {
                    await tx.carrito.update({
                        where: {
                            id: detalle.carritoId
                        },
                        data: {
                            localId: null
                        }
                    })
                }

                return detalle

            }, {
                isolationLevel: "Serializable"
            })
            break
        } catch (error) {
            if (intento === 3 ||
                (error.code !== "P2034" && error.code !== "P2002")) {
                throw error
            }
        }
    }

    if (eliminado == null) {
        resp.status(404).json({
            message: "Producto no encontrado en el carrito"
        })
        return
    }

    resp.json({
        message: "Producto eliminado correctamente"
    })
})
router.delete("/carrito/:usuarioId", async function (req, resp) {

    const usuarioId = Number(req.params.usuarioId)

    if (!idValido(usuarioId)) {
        resp.status(400).json({
            message: "ID incorrecto"
        })
        return
    }

    // Reintentar si Prisma detecta un conflicto.
    for (let intento = 1; intento <= 3; intento++) {
        try {
            await prisma.$transaction(async function (tx) {

                const carrito = await tx.carrito.findUnique({
                    where: {
                        usuarioId: usuarioId
                    }
                })

                if (carrito == null) {
                    return
                }

                await tx.detalleCarrito.deleteMany({
                    where: {
                        carritoId: carrito.id
                    }
                })

                await tx.carrito.update({
                    where: {
                        id: carrito.id
                    },
                    data: {
                        localId: null
                    }
                })

            }, {
                isolationLevel: "Serializable"
            })
            break
        } catch (error) {
            if (intento === 3 ||
                (error.code !== "P2034" && error.code !== "P2002")) {
                throw error
            }
        }
    }

    resp.json({
        message: "Carrito vaciado correctamente"
    })
})
// Manejador de errores de HU-3: solo atiende sus rutas (/catalogo y /carrito); el resto pasa al manejador general.
router.use(function (error, req, resp, next) {
    if (!req.path.startsWith("/carrito") && !req.path.startsWith("/catalogo")) {
        return next(error)
    }

    if (resp.headersSent) {
        return next(error)
    }

    if (error.type === "entity.parse.failed") {
        return resp.status(400).json({ message: "JSON incorrecto" })
    }

    if (error.status >= 400 && error.status < 500) {
        return resp.status(error.status).json({ message: error.message })
    }

    if (error.code === "P2034" || error.code === "P2002") {
        return resp.status(409).json({
            message: "El carrito cambió durante la operación. Vuelve a intentarlo"
        })
    }

    if (error.code === "P2025" || error.code === "P2003") {
        return resp.status(409).json({
            message: "Los datos cambiaron. Actualiza la página y vuelve a intentarlo"
        })
    }

    console.error(error)
    resp.status(500).json({ message: "Error interno del servidor" })
})


export default router
