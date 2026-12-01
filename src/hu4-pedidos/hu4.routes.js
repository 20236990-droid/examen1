// ============================================================================
// HISTORIA 4 — Pedidos (franjas, confirmar, listar, detalle y cancelar)
// ============================================================================
import { Router } from "express"
import { prisma } from "../../lib/prisma.js"
import { aLocal, horarioDeHoy, incluirLocal } from "../hu3-catalogo/mapeos.js"

// HU-4 — Pedidos. El pedido se crea desde el carrito de HU-3 (tablas Carrito/DetalleCarrito):
// el frontend solo manda { usuarioId, franja } y el servidor calcula importes, total, código y horas.
// Errores: { "message": "..." }.
// Rutas: GET /franjas · GET /pedidos/resumen/:usuarioId · GET /pedidos/usuario/:usuarioId · GET /pedidos/:codigo
//        POST /pedidos · PUT /pedidos/:codigo/cancelar
const router = Router()

// ======================= HISTORIA 4: PEDIDOS =======================
// El carrito ya vive en la base de datos (lo llena la historia 3),
// así que el pedido se crea a partir del carrito del usuario.

// Reglas del negocio
const CANCELAR_ANTES = 20 // se cancela hasta 20 minutos antes de la franja
const TOLERANCIA = 15 // minutos de tolerancia
const CUPO = 3 // pedidos por franja en cada local


// ---------- Funciones de hora ----------

// "11:30" -> 690
function aMinutos(hora) {
    const partes = hora.split(":")
    return Number(partes[0]) * 60 + Number(partes[1])
}

// 690 -> "11:30"
function aTexto(minutos) {
    let h = Math.floor(minutos / 60)
    let m = minutos % 60
    if (h < 10) {
        h = "0" + h
    }
    if (m < 10) {
        m = "0" + m
    }
    return h + ":" + m
}

// Minutos que lleva el día en este momento (hora de Lima)
function minutosAhora() {
    const texto = new Date().toLocaleTimeString("es-PE", {
        timeZone : "America/Lima",
        hour : "2-digit",
        minute : "2-digit",
        hour12 : false
    })
    return aMinutos(texto)
}

// "29/11/2026"
function fechaHoy() {
    return new Date().toLocaleDateString("es-PE", { timeZone : "America/Lima" })
}

// El horario del local viene como "07:00 a 19:00". Devuelve null si no tiene ese formato.
function leerHorario(texto) {
    const partes = texto.split(" a ")
    if (partes.length != 2) {
        return null
    }
    return { abre : partes[0], cierra : partes[1] }
}

// Vista del local con los campos que usa HU-4 (todos salen de las tablas de HU-2):
// abierto = estado "abierto"; horario = el de HOY ("07:00 a 19:00", vacío si hoy no abre);
// preparacion = promedio de preparación de sus productos ("12 min").
function vistaLocal(local) {
    return { ...aLocal(local), horario : horarioDeHoy(local.horario) }
}

// La preparación del local viene como "12 min". Si no se puede leer, usa 15.
function minutosPreparacion(local) {
    let minutos = Number(local.preparacion.split(" ")[0])
    if (!minutos) {
        minutos = 15
    }
    return minutos
}


// ---------- Franjas disponibles de un local ----------
async function listarFranjas(local) {
    const horario = leerHorario(local.horario)
    const franjas = []

    // si el local está cerrado no hay franjas
    if (!local.abierto || horario == null) {
        return franjas
    }

    const pedidos = await prisma.pedido.findMany({
        where : {
            localId : local.id,
            fecha : fechaHoy()
        }
    })

    for (let m = aMinutos(horario.abre); m + 30 <= aMinutos(horario.cierra); m = m + 30) {
        const hora = aTexto(m)

        // cuántos pedidos activos hay en esa franja
        const activos = pedidos.filter(function(p) {
            return p.franja == hora && (p.estado == "recibido" || p.estado == "preparacion" || p.estado == "listo")
        })

        let disponible = true
        if (m - minutosAhora() < minutosPreparacion(local)) {
            disponible = false // ya pasó o no alcanza el tiempo de preparación
        }
        if (activos.length >= CUPO) {
            disponible = false // franja completa
        }
        franjas.push({ hora : hora, disponible : disponible })
    }
    return franjas
}


// ---------- Carrito del usuario (lo llena la historia 3) ----------
async function buscarCarrito(usuarioId) {
    const carrito = await prisma.carrito.findUnique({
        where : { usuarioId : usuarioId },
        include : {
            local : { include : incluirLocal },
            detalles : {
                include : {
                    producto : true,
                    opciones : { include : { opcion : true } }
                }
            }
        }
    })
    return carrito
}

// Convierte los detalles del carrito en productos del pedido (con importe)
function armarItems(detalles) {
    return detalles.map(function(detalle) {
        let precioUnitario = detalle.producto.precioCent / 100
        const textos = []

        detalle.opciones.forEach(function(o) {
            precioUnitario = precioUnitario + o.opcion.precioExtraCent / 100
            textos.push(o.opcion.nombre)
        })
        if (detalle.nota) {
            textos.push("nota: " + detalle.nota)
        }

        return {
            nombre : detalle.producto.nombre,
            detalle : textos.join(", "),
            cantidad : detalle.cantidad,
            importe : Math.round(precioUnitario * detalle.cantidad * 100) / 100
        }
    })
}

function sumarTotal(items) {
    let total = 0
    items.forEach(function(i) {
        total = total + i.importe
    })
    return Math.round(total * 100) / 100
}


// ---------- Línea de tiempo de un pedido ----------
function armarSeguimiento(estado, recibido) {
    // HU-5: el pedido llega "recibido" y el local todavía no lo empieza a preparar
    if (estado == "recibido") {
        return [
            { titulo : "Recibido", detalle : recibido + " · esperando al local", estado : "actual" },
            { titulo : "En preparación", detalle : "El local aún no lo empieza", estado : "pendiente" },
            { titulo : "Listo", detalle : "Te avisaremos", estado : "pendiente" },
            { titulo : "Entregado", detalle : "Al dictar tu código", estado : "pendiente" }
        ]
    }
    if (estado == "no_recogido") {
        return [
            { titulo : "Recibido", detalle : recibido, estado : "hecho" },
            { titulo : "Listo", detalle : "Estuvo listo en el mostrador", estado : "hecho" },
            { titulo : "No recogido", detalle : "Pasó el tiempo de tolerancia", estado : "actual" }
        ]
    }
    if (estado == "preparacion") {
        return [
            { titulo : "Recibido", detalle : recibido + " · el local vio tu pedido", estado : "hecho" },
            { titulo : "En preparación", detalle : "Lo están preparando", estado : "actual" },
            { titulo : "Listo", detalle : "Te avisaremos", estado : "pendiente" },
            { titulo : "Entregado", detalle : "Al dictar tu código", estado : "pendiente" }
        ]
    }
    if (estado == "listo") {
        return [
            { titulo : "Recibido", detalle : recibido, estado : "hecho" },
            { titulo : "En preparación", detalle : "Pedido preparado", estado : "hecho" },
            { titulo : "Listo", detalle : "Te espera en el mostrador", estado : "actual" },
            { titulo : "Entregado", detalle : "Al dictar tu código", estado : "pendiente" }
        ]
    }
    if (estado == "cancelado") {
        return [
            { titulo : "Recibido", detalle : recibido, estado : "hecho" },
            { titulo : "Cancelado", detalle : "Cancelaste el pedido", estado : "actual" }
        ]
    }
    return [
        { titulo : "Recibido", detalle : recibido, estado : "hecho" },
        { titulo : "En preparación", detalle : "", estado : "hecho" },
        { titulo : "Listo", detalle : "", estado : "hecho" },
        { titulo : "Entregado", detalle : "", estado : "hecho" }
    ]
}

// Convierte un pedido de la BD (con local e items) en el JSON que usa el frontend
function armarPedido(p) {
    const items = p.items.map(function(i) {
        return {
            id : i.id,
            cantidad : i.cantidad,
            nombre : i.nombre,
            detalle : i.detalle,
            importe : Number(i.importe)
        }
    })

    const pedido = {
        codigo : p.codigo,
        local : p.local.nombre,
        ubicacion : p.local.ubicacion,
        fecha : p.fecha,
        hora : p.franja,
        recibido : p.recibido,
        guardaHasta : p.guardaHasta,
        productos : items.length,
        total : Number(p.total),
        estado : p.estado,
        items : items,
        seguimiento : armarSeguimiento(p.estado, p.recibido)
    }

    // HU-5: si el local rechazó el pedido, el comensal ve el motivo
    if (p.estado == "rechazado") {
        pedido.motivoRechazo = p.motivoRechazo
        pedido.detalleRechazo = p.detalleRechazo
    }

    if (p.estado == "recibido" || p.estado == "preparacion") {
        pedido.faltanMinutos = Math.max(aMinutos(p.franja) - minutosAhora(), 0)
    }
    return pedido
}


// Franjas y reglas de hora. Query param: /franjas?local=Cafetería Central
router.get("/franjas", async function(req, resp) {
    const nombreLocal = req.query.local

    if (nombreLocal == undefined) {
        resp.status(400).json({
            message : "El local es obligatorio"
        })
        return
    }

    try {
        const localBD = await prisma.locales.findUnique({
            where : { nombre : nombreLocal },
            include : incluirLocal
        })

        // 404 si no existe
        if (localBD == null) {
            resp.status(404).json({
                message : "El local no existe"
            })
            return
        }
        const local = vistaLocal(localBD)

        const franjas = await listarFranjas(local)
        resp.json({
            fecha : fechaHoy(),
            abierto : local.abierto,
            horario : local.horario,
            preparacionMinutos : minutosPreparacion(local),
            toleranciaMinutos : TOLERANCIA,
            cancelarAntesMinutos : CANCELAR_ANTES,
            franjas : franjas
        })
    } catch (e) {
        console.log(e)
        resp.status(500).json({
            message : "Error del servidor"
        })
    }
})


// Lo que se va a pedir (el carrito). Path param: /pedidos/resumen/1
router.get("/pedidos/resumen/:usuarioId", async function(req, resp) {
    const usuarioId = Number(req.params.usuarioId)

    if (!Number.isInteger(usuarioId)) {
        resp.status(400).json({
            message : "El id del usuario no es un valor entero"
        })
        return
    }

    try {
        const carrito = await buscarCarrito(usuarioId)

        // carrito vacío
        if (carrito == null || carrito.detalles.length == 0 || carrito.local == null) {
            resp.json({ local : "", ubicacion : "", items : [], total : 0 })
            return
        }

        const items = armarItems(carrito.detalles)
        resp.json({
            local : carrito.local.nombre,
            ubicacion : carrito.local.ubicacion,
            items : items,
            total : sumarTotal(items)
        })
    } catch (e) {
        console.log(e)
        resp.status(500).json({
            message : "Error del servidor"
        })
    }
})


// Mis pedidos. Path param: /pedidos/usuario/1
router.get("/pedidos/usuario/:usuarioId", async function(req, resp) {
    const usuarioId = Number(req.params.usuarioId)

    if (!Number.isInteger(usuarioId)) {
        resp.status(400).json({
            message : "El id del usuario no es un valor entero"
        })
        return
    }

    try {
        const pedidos = await prisma.pedido.findMany({
            where : { usuarioId : usuarioId },
            include : { local : true, items : true },
            orderBy : { id : "desc" }
        })

        resp.json(pedidos.map(armarPedido))
    } catch (e) {
        console.log(e)
        resp.status(500).json({
            message : "Error del servidor"
        })
    }
})


// Un pedido por código. Path param y query param: /pedidos/PED-4901?usuarioId=1
router.get("/pedidos/:codigo", async function(req, resp) {
    const codigo = req.params.codigo
    const usuarioId = Number(req.query.usuarioId)

    if (!Number.isInteger(usuarioId)) {
        resp.status(400).json({
            message : "El id del usuario no es un valor entero"
        })
        return
    }

    try {
        const pedido = await prisma.pedido.findUnique({
            where : { codigo : codigo },
            include : { local : true, items : true }
        })

        // 404 si no existe
        if (pedido == null) {
            resp.status(404).json({
                message : "No existe el pedido"
            })
            return
        }
        if (pedido.usuarioId != usuarioId) {
            resp.status(403).json({
                message : "Ese pedido no es tuyo"
            })
            return
        }

        resp.json(armarPedido(pedido))
    } catch (e) {
        console.log(e)
        resp.status(500).json({
            message : "Error del servidor"
        })
    }
})


// Crear pedido con el carrito del usuario. Body: { usuarioId, franja }
router.post("/pedidos", async function(req, resp) {
    const data = req.body
    const usuarioId = data.usuarioId
    const franja = data.franja

    if (usuarioId == undefined || !Number.isInteger(usuarioId)) {
        resp.status(400).json({
            message : "Debes iniciar sesión para pedir"
        })
        return
    }
    if (franja == undefined || franja == "") {
        resp.status(400).json({
            message : "Debes elegir una franja de recojo"
        })
        return
    }

    try {
        const usuario = await prisma.usuarios.findUnique({
            where : { id : usuarioId }
        })
        if (usuario == null) {
            resp.status(404).json({
                message : "Usuario no encontrado"
            })
            return
        }

        const carrito = await buscarCarrito(usuarioId)
        if (carrito == null || carrito.detalles.length == 0 || carrito.local == null) {
            resp.status(400).json({
                message : "El carrito está vacío"
            })
            return
        }

        // producto agotado
        const agotado = carrito.detalles.find(function(d) {
            return d.producto.disponibilidad != "disponible"
        })
        if (agotado != undefined) {
            resp.status(409).json({
                message : agotado.producto.nombre + " está agotado"
            })
            return
        }

        // local cerrado o con horario que no es "07:00 a 19:00"
        const local = vistaLocal(carrito.local)
        if (!local.abierto || leerHorario(local.horario) == null) {
            resp.status(409).json({
                tipo : "fuera_de_horario",
                message : local.nombre + " no está recibiendo pedidos"
            })
            return
        }

        // franja
        const franjas = await listarFranjas(local)
        const franjaElegida = franjas.find(function(f) {
            return f.hora == franja
        })
        if (franjaElegida == undefined) {
            resp.status(400).json({
                message : "La franja " + franja + " no existe en el horario del local"
            })
            return
        }
        if (!franjaElegida.disponible) {
            resp.status(409).json({
                message : "La franja " + franja + " ya no está disponible"
            })
            return
        }

        // el servidor calcula los importes y el total con los precios de la base de datos
        const items = armarItems(carrito.detalles)

        // código del pedido: PED-4901, PED-4902...
        const cantidadPedidos = await prisma.pedido.count()
        const codigo = "PED-" + (4901 + cantidadPedidos)

        const pedidoCreado = await prisma.pedido.create({
            data : {
                codigo : codigo,
                usuarioId : usuarioId,
                localId : local.id,
                fecha : fechaHoy(),
                franja : franja,
                recibido : aTexto(minutosAhora()),
                total : sumarTotal(items),
                estado : "recibido", // el local lo recibe en su bandeja (HU-5) y luego lo pasa a preparación
                items : { create : items }
            },
            include : { local : true, items : true }
        })

        // se vacía el carrito
        await prisma.detalleCarrito.deleteMany({
            where : { carritoId : carrito.id }
        })
        await prisma.carrito.update({
            where : { id : carrito.id },
            data : { localId : null }
        })

        resp.status(201).json(armarPedido(pedidoCreado))
    } catch (e) {
        // cuando el código ya existe
        if (e.code == "P2002") {
            resp.status(409).json({
                message : "Ya existe un pedido con ese código, intenta de nuevo"
            })
            return
        }
        console.log(e)
        resp.status(500).json({
            message : "Error del servidor"
        })
    }
})


// Cancelar pedido. Path param y body: PUT /pedidos/PED-4901/cancelar  { usuarioId }
router.put("/pedidos/:codigo/cancelar", async function(req, resp) {
    const codigo = req.params.codigo
    const usuarioId = req.body.usuarioId

    if (usuarioId == undefined || !Number.isInteger(usuarioId)) {
        resp.status(400).json({
            message : "El id del usuario no es un valor entero"
        })
        return
    }

    try {
        const pedido = await prisma.pedido.findUnique({
            where : { codigo : codigo }
        })

        // 404 si no existe
        if (pedido == null) {
            resp.status(404).json({
                message : "No existe el pedido"
            })
            return
        }
        if (pedido.usuarioId != usuarioId) {
            resp.status(403).json({
                message : "Ese pedido no es tuyo"
            })
            return
        }
        if (pedido.estado != "recibido" && pedido.estado != "preparacion") {
            resp.status(409).json({
                message : "Solo se pueden cancelar pedidos que aún no están listos"
            })
            return
        }
        if (aMinutos(pedido.franja) - minutosAhora() < CANCELAR_ANTES) {
            resp.status(409).json({
                message : "Ya no puedes cancelar: solo hasta " + CANCELAR_ANTES + " minutos antes de tu franja"
            })
            return
        }

        const pedidoCancelado = await prisma.pedido.update({
            where : { codigo : codigo },
            data : { estado : "cancelado" },
            include : { local : true, items : true }
        })

        resp.json(armarPedido(pedidoCancelado))
    } catch (e) {
        console.log(e)
        resp.status(500).json({
            message : "Error del servidor"
        })
    }
})



export default router
