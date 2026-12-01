// ============================================================================
// HISTORIA 5 — Bandeja del local (pedidos del día, avanzar/retroceder, entrega, rechazo, vencidos y resumen)
// ============================================================================
import { Router } from "express"
import { prisma } from "../../lib/prisma.js"

// HU-5 trabaja sobre las mismas tablas de HU-4 (Pedido y PedidoItem): el local ve los pedidos de su `localId`
// y los hace avanzar. Todas las rutas llevan el id del local: /bandeja/:localId/...
// Errores: { "message": "..." } (igual que HU-3 y HU-4).
//
// Rutas: GET   /bandeja/:localId?fecha=&ahora=              bandeja del día (pedidos + vencidos)
//        GET   /bandeja/:localId/en-curso                    cantidad de pedidos en curso (contador del menú)
//        PATCH /bandeja/:localId/pedidos/:codigo/avanzar     recibido -> preparacion -> listo -> entregado
//        PATCH /bandeja/:localId/pedidos/:codigo/retroceder  listo -> preparacion -> recibido
//        PATCH /bandeja/:localId/pedidos/:codigo/entregar    entrega contra código (solo si está listo)
//        PATCH /bandeja/:localId/pedidos/:codigo/no-recogido un pedido listo que el comensal no vino a recoger
//        POST  /bandeja/:localId/pedidos/:codigo/rechazar    { motivo, detalle }
//        GET   /bandeja/:localId/resumen?fecha=              resumen del día
const router = Router()

/* ---------- Reglas y constantes ---------- */

const TOLERANCIA = 15 // minutos de tolerancia desde la franja (igual que HU-4)
const URGENTE = 10 // un pedido en preparación se resalta cuando faltan 10 min o menos

const SIGUIENTE = { recibido: "preparacion", preparacion: "listo", listo: "entregado" }
const ANTERIOR = { preparacion: "recibido", listo: "preparacion" }
// Campo de la BD donde se guarda la hora de cada estado
const CAMPO_HORA = { preparacion: "preparacionEn", listo: "listoEn", entregado: "entregadoEn" }

const ETIQUETA = {
    recibido: "Recibido",
    preparacion: "En preparación",
    listo: "Listo",
    entregado: "Entregado",
    rechazado: "Rechazado",
    no_recogido: "No recogido",
    cancelado: "Cancelado"
}
const EN_CURSO = ["recibido", "preparacion", "listo"]
const SIN_RECHAZO = ["entregado", "rechazado", "no_recogido", "cancelado"]

const MOTIVOS = [
    "Producto agotado",
    "Fuera del horario de atención",
    "Capacidad de preparación llena",
    "Otro motivo"
]
const MAX_DETALLE = 160

// Lo que se trae con cada pedido
const incluir = { items: true, usuario: true }


/* ---------- Errores ---------- */

class ErrorHttp extends Error {
    constructor(estado, message) {
        super(message)
        this.estado = estado
    }
}

// Envuelve una ruta async: los ErrorHttp responden con su código y lo demás es un 500.
function ruta(funcion) {
    return async function(req, resp) {
        try {
            await funcion(req, resp)
        } catch (e) {
            if (e instanceof ErrorHttp) {
                resp.status(e.estado).json({ message : e.message })
                return
            }
            console.log(e)
            resp.status(500).json({ message : "Error del servidor" })
        }
    }
}


/* ---------- Funciones de hora y fecha ---------- */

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

// Date -> "11:30" en hora de Lima (el servidor puede estar en otra zona horaria)
function hhmm(fecha) {
    if (!fecha) {
        return undefined
    }
    return fecha.toLocaleTimeString("es-PE", {
        timeZone : "America/Lima",
        hour : "2-digit",
        minute : "2-digit",
        hour12 : false
    })
}

// La misma fecha de hoy que escribe HU-4 en Pedido.fecha (puede salir "5/12/2026" o "05/12/2026")
function fechaHoy() {
    return new Date().toLocaleDateString("es-PE", { timeZone : "America/Lima" })
}

// "15/09/2026" o "2026-09-15" -> "2026-09-15" (clave para comparar fechas). null si no es una fecha.
function claveFecha(texto) {
    const t = String(texto).trim()
    let d, m, a
    let partes = t.split("/")
    if (partes.length == 3) {
        d = Number(partes[0])
        m = Number(partes[1])
        a = Number(partes[2])
    } else {
        partes = t.split("-")
        if (partes.length != 3) {
            return null
        }
        a = Number(partes[0])
        m = Number(partes[1])
        d = Number(partes[2])
    }
    if (!Number.isInteger(d) || !Number.isInteger(m) || !Number.isInteger(a) || a < 2000 || m < 1 || m > 12 || d < 1 || d > 31) {
        return null
    }
    return a + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0")
}

// "2026-09-15" -> "15/09/2026"
function textoFecha(clave) {
    const partes = clave.split("-")
    return partes[2] + "/" + partes[1] + "/" + partes[0]
}


/* ---------- Lectura de la petición ---------- */

// Valida el id del local de la URL y confirma que exista.
async function buscarLocal(req) {
    const localId = Number(req.params.localId)
    if (!Number.isInteger(localId) || localId <= 0) {
        throw new ErrorHttp(400, "El id del local no es un valor entero")
    }
    const local = await prisma.locales.findUnique({
        where : { id : localId },
        select : { id : true, nombre : true }
    })
    if (local == null) {
        throw new ErrorHttp(404, "El local no existe")
    }
    return local
}

// ?ahora=11:24 permite probar con una hora fija (demo). Si no viene, es undefined.
function leerAhora(req) {
    const ahora = req.query.ahora
    if (ahora == undefined || ahora === "") {
        return undefined
    }
    if (!/^\d{1,2}:\d{2}$/.test(ahora)) {
        throw new ErrorHttp(400, "La hora debe tener el formato HH:MM")
    }
    return ahora
}

// Hora "actual" para calcular cuánto falta y los vencidos de un pedido de esa fecha.
// Solo tiene sentido si la fecha es la de hoy (o si se pidió una hora de prueba con ?ahora=).
function ahoraPara(req, fechaPedido) {
    const ahora = leerAhora(req)
    if (ahora != undefined) {
        return ahora
    }
    if (claveFecha(fechaPedido) == claveFecha(fechaHoy())) {
        return hhmm(new Date())
    }
    return undefined
}

// Fechas en las que el local tiene pedidos: Map { "2026-09-15" -> ["15/09/2026"] } (por si HU-4 guardó "5/9/2026" sin ceros)
async function fechasDelLocal(localId) {
    const filas = await prisma.pedido.findMany({
        where : { localId : localId },
        distinct : ["fecha"],
        select : { fecha : true }
    })
    const mapa = new Map()
    filas.forEach(function(f) {
        const clave = claveFecha(f.fecha)
        if (clave == null) {
            return
        }
        if (!mapa.has(clave)) {
            mapa.set(clave, [])
        }
        mapa.get(clave).push(f.fecha)
    })
    return mapa
}

// Fecha de trabajo: ?fecha=15/09/2026 (o 2026-09-15); si no viene, hoy; y si hoy no hay pedidos,
// la más reciente que tenga el local.
async function elegirFecha(req, localId) {
    const mapa = await fechasDelLocal(localId)
    let clave

    if (req.query.fecha != undefined && req.query.fecha !== "") {
        clave = claveFecha(req.query.fecha)
        if (clave == null) {
            throw new ErrorHttp(400, "La fecha debe tener el formato DD/MM/AAAA")
        }
    } else {
        clave = claveFecha(fechaHoy())
        if (!mapa.has(clave) && mapa.size > 0) {
            clave = Array.from(mapa.keys()).sort().reverse()[0]
        }
    }
    return {
        clave : clave,
        texto : textoFecha(clave),
        crudas : mapa.get(clave) ?? [],
        todas : Array.from(mapa.keys()).sort().reverse().map(textoFecha)
    }
}

async function pedidosDeLaFecha(localId, fecha) {
    if (fecha.crudas.length == 0) {
        return []
    }
    return prisma.pedido.findMany({
        where : { localId : localId, fecha : { in : fecha.crudas } },
        include : incluir,
        orderBy : [{ franja : "asc" }, { codigo : "asc" }]
    })
}

// Un pedido del local (si es de otro local, se responde 404 como si no existiera)
async function buscarPedido(localId, codigo) {
    const pedido = await prisma.pedido.findFirst({
        where : { codigo : codigo, localId : localId },
        include : incluir
    })
    if (pedido == null) {
        throw new ErrorHttp(404, "Pedido no encontrado")
    }
    return pedido
}


/* ---------- Del pedido de la BD al JSON del frontend ---------- */

// "Mateo Alonso" + "Rojas Ibáñez" -> "Mateo Rojas" (para las tarjetas)
function nombreCorto(usuario) {
    return usuario.nombres.split(" ")[0] + " " + usuario.apellidos.split(" ")[0]
}

function nombreCompleto(usuario) {
    return usuario.nombres + " " + usuario.apellidos
}

// "987654321" -> "987 654 321"
function formatoTelefono(telefono) {
    return telefono ? telefono.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3") : "—"
}

// HU-4 guarda las opciones y la nota del comensal en un solo texto: "Pan francés, Agregar queso, nota: sin cebolla".
// Aquí se separan: opciones -> "Pan francés · Agregar queso", nota -> "sin cebolla".
function separarDetalle(detalle) {
    const texto = detalle ?? ""
    const coincide = texto.match(/(?:^|, )nota: ([\s\S]*)$/)
    const nota = coincide ? coincide[1] : undefined
    const opciones = (coincide ? texto.slice(0, coincide.index) : texto).split(", ").filter(Boolean).join(" · ")
    return { opciones : opciones, nota : nota }
}

// Cuántos pedidos tiene cada comensal en este local y cuántos no recogió. Devuelve Map { usuarioId -> { pedidos, noRecogidos } }
async function contarPorComensal(localId, pedidos) {
    const ids = Array.from(new Set(pedidos.map(function(p) { return p.usuarioId })))
    const grupos = await prisma.pedido.groupBy({
        by : ["usuarioId", "estado"],
        where : { localId : localId, usuarioId : { in : ids } },
        _count : { _all : true }
    })
    const mapa = new Map()
    ids.forEach(function(id) {
        mapa.set(id, { pedidos : 0, noRecogidos : 0 })
    })
    grupos.forEach(function(g) {
        const c = mapa.get(g.usuarioId)
        c.pedidos = c.pedidos + g._count._all
        if (g.estado == "no_recogido") {
            c.noRecogidos = c.noRecogidos + g._count._all
        }
    })
    return mapa
}

function armarPedido(p, ahora, conteo) {
    const lineas = p.items.map(function(i) {
        const partes = separarDetalle(i.detalle)
        return {
            cant : i.cantidad,
            nombre : i.nombre,
            opciones : partes.opciones,
            nota : partes.nota,
            importe : Number(i.importe)
        }
    })
    const notas = lineas.filter(function(l) { return l.nota }).length

    let faltan
    if (p.estado == "preparacion" && ahora != undefined) {
        faltan = Math.max(0, aMinutos(p.franja) - aMinutos(ahora))
    }
    // Se resalta: en preparación y por vencer la franja, o con notas del comensal
    const urgente = faltan != undefined && faltan <= URGENTE
    const destacado = urgente || (notas > 0 && EN_CURSO.includes(p.estado))

    return {
        id : p.codigo,
        fecha : textoFecha(claveFecha(p.fecha) ?? claveFecha(fechaHoy())),
        hora : p.franja,
        items : lineas.length,
        total : Number(p.total),
        cliente : nombreCorto(p.usuario),
        estado : p.estado,
        destacado : destacado,
        nota : notas || undefined,
        faltan : faltan != undefined ? faltan + " min" : undefined,
        entregado : hhmm(p.entregadoEn),
        historial : {
            recibido : p.recibido,
            preparacion : hhmm(p.preparacionEn),
            listo : hhmm(p.listoEn)
        },
        comensal : {
            nombre : nombreCompleto(p.usuario),
            telefono : formatoTelefono(p.usuario.telefono),
            correo : p.usuario.correo ?? "—",
            pedidos : conteo.pedidos,
            noRecogidos : conteo.noRecogidos
        },
        lineas : lineas
    }
}

async function armarVarios(localId, pedidos, ahoraDe) {
    const conteos = await contarPorComensal(localId, pedidos)
    return pedidos.map(function(p) {
        return armarPedido(p, ahoraDe(p), conteos.get(p.usuarioId))
    })
}

// Pedidos "listo" cuya franja pasó hace más de 15 minutos
function armarVencidos(pedidosFront, ahora) {
    if (ahora == undefined) {
        return []
    }
    return pedidosFront
        .filter(function(p) { return p.estado == "listo" })
        .map(function(p) { return { p : p, min : aMinutos(ahora) - aMinutos(p.hora) } })
        .filter(function(x) { return x.min > TOLERANCIA })
        .map(function(x) {
            return { id : x.p.id, min : x.min, recojo : x.p.hora, items : x.p.items, total : x.p.total }
        })
}

// Responde con un pedido ya actualizado
async function responderPedido(req, resp, localId, pedido) {
    const lista = await armarVarios(localId, [pedido], function(p) { return ahoraPara(req, p.fecha) })
    resp.json(lista[0])
}


/* ---------- Bandeja del día ---------- */

router.get("/bandeja/:localId", ruta(async function(req, resp) {
    const local = await buscarLocal(req)
    const fecha = await elegirFecha(req, local.id)
    const ahora = ahoraPara(req, fecha.texto)

    const pedidos = await pedidosDeLaFecha(local.id, fecha)
    const lista = await armarVarios(local.id, pedidos, function() { return ahora })

    resp.json({
        local : local.nombre,
        fecha : fecha.texto,
        hora : ahora ?? null, // null si se está viendo un día que no es hoy
        pedidos : lista,
        vencidos : armarVencidos(lista, ahora)
    })
}))

// Cantidad de pedidos en curso (contador del menú del local)
router.get("/bandeja/:localId/en-curso", ruta(async function(req, resp) {
    const local = await buscarLocal(req)
    const fecha = await elegirFecha(req, local.id)
    if (fecha.crudas.length == 0) {
        resp.json({ cantidad : 0 })
        return
    }
    const cantidad = await prisma.pedido.count({
        where : { localId : local.id, fecha : { in : fecha.crudas }, estado : { in : EN_CURSO } }
    })
    resp.json({ cantidad : cantidad })
}))


/* ---------- Cambios de estado ---------- */

// Avanzar: recibido -> preparacion -> listo -> entregado
router.patch("/bandeja/:localId/pedidos/:codigo/avanzar", ruta(async function(req, resp) {
    const local = await buscarLocal(req)
    const p = await buscarPedido(local.id, req.params.codigo)

    const nuevo = SIGUIENTE[p.estado]
    if (nuevo == undefined) {
        throw new ErrorHttp(409, "El pedido no puede avanzar de estado")
    }

    const datos = { estado : nuevo }
    datos[CAMPO_HORA[nuevo]] = new Date()
    if (nuevo == "listo") {
        datos.guardaHasta = aTexto(aMinutos(p.franja) + TOLERANCIA) // el comensal lo ve en su detalle
    }

    const actualizado = await prisma.pedido.update({ where : { id : p.id }, data : datos, include : incluir })
    await responderPedido(req, resp, local.id, actualizado)
}))

// Retroceder: listo -> preparacion -> recibido (se borra la hora del estado que se deja)
router.patch("/bandeja/:localId/pedidos/:codigo/retroceder", ruta(async function(req, resp) {
    const local = await buscarLocal(req)
    const p = await buscarPedido(local.id, req.params.codigo)

    const previo = ANTERIOR[p.estado]
    if (previo == undefined) {
        throw new ErrorHttp(409, "El pedido no puede retroceder de estado")
    }

    const datos = { estado : previo }
    datos[CAMPO_HORA[p.estado]] = null
    if (p.estado == "listo") {
        datos.guardaHasta = null
    }

    const actualizado = await prisma.pedido.update({ where : { id : p.id }, data : datos, include : incluir })
    await responderPedido(req, resp, local.id, actualizado)
}))

// Entrega contra código: solo si el pedido está listo
router.patch("/bandeja/:localId/pedidos/:codigo/entregar", ruta(async function(req, resp) {
    const local = await buscarLocal(req)
    const p = await buscarPedido(local.id, req.params.codigo)

    if (p.estado == "entregado") {
        throw new ErrorHttp(409, "El pedido ya fue entregado")
    }
    if (p.estado != "listo") {
        throw new ErrorHttp(409, "El pedido todavía no está listo")
    }

    const actualizado = await prisma.pedido.update({
        where : { id : p.id },
        data : { estado : "entregado", entregadoEn : new Date() },
        include : incluir
    })
    await responderPedido(req, resp, local.id, actualizado)
}))

// Rechazar con motivo obligatorio (lo ve el comensal)
router.post("/bandeja/:localId/pedidos/:codigo/rechazar", ruta(async function(req, resp) {
    const local = await buscarLocal(req)
    const motivo = req.body?.motivo
    let detalle = req.body?.detalle

    if (motivo == undefined || motivo === "") {
        throw new ErrorHttp(400, "El motivo es obligatorio")
    }
    if (!MOTIVOS.includes(motivo)) {
        throw new ErrorHttp(400, "El motivo no es válido")
    }
    detalle = typeof detalle == "string" ? detalle.trim() : ""
    if (detalle.length > MAX_DETALLE) {
        throw new ErrorHttp(400, "El detalle puede tener como máximo " + MAX_DETALLE + " caracteres")
    }

    const p = await buscarPedido(local.id, req.params.codigo)
    if (SIN_RECHAZO.includes(p.estado)) {
        throw new ErrorHttp(409, "El pedido ya no se puede rechazar")
    }

    const actualizado = await prisma.pedido.update({
        where : { id : p.id },
        data : { estado : "rechazado", motivoRechazo : motivo, detalleRechazo : detalle || null },
        include : incluir
    })
    await responderPedido(req, resp, local.id, actualizado)
}))

// Marcar un pedido listo como "no recogido"
router.patch("/bandeja/:localId/pedidos/:codigo/no-recogido", ruta(async function(req, resp) {
    const local = await buscarLocal(req)
    const p = await buscarPedido(local.id, req.params.codigo)

    if (p.estado != "listo") {
        throw new ErrorHttp(409, "Solo un pedido listo puede quedar como no recogido")
    }

    const actualizado = await prisma.pedido.update({
        where : { id : p.id },
        data : { estado : "no_recogido" },
        include : incluir
    })
    await responderPedido(req, resp, local.id, actualizado)
}))


/* ---------- Resumen del día ---------- */

router.get("/bandeja/:localId/resumen", ruta(async function(req, resp) {
    const local = await buscarLocal(req)
    const fecha = await elegirFecha(req, local.id)
    const pedidos = await pedidosDeLaFecha(local.id, fecha)

    const entregados = pedidos.filter(function(p) { return p.estado == "entregado" })
    const porAgotado = pedidos.filter(function(p) {
        return p.estado == "rechazado" && p.motivoRechazo == "Producto agotado"
    }).length
    const porOtroMotivo = pedidos.filter(function(p) {
        return p.estado == "rechazado" && p.motivoRechazo != "Producto agotado"
    }).length
    // Lo que el comensal dejó de hacer: lo canceló o no vino
    const porComensal = pedidos.filter(function(p) {
        return p.estado == "cancelado" || p.estado == "no_recogido"
    }).length

    let totalVendido = 0
    entregados.forEach(function(p) {
        totalVendido = totalVendido + Number(p.total)
    })

    // Franja más activa: la hora de recojo con más pedidos (si empatan, la más temprana)
    const porHora = {}
    pedidos.forEach(function(p) {
        const h = p.franja.slice(0, 2) + ":00"
        porHora[h] = (porHora[h] ?? 0) + 1
    })
    const franjas = Object.entries(porHora).sort(function(a, b) {
        return b[1] - a[1] || a[0].localeCompare(b[0])
    })

    resp.json({
        local : local.nombre,
        fecha : fecha.texto,
        fechas : fecha.todas.includes(fecha.texto) ? fecha.todas : [fecha.texto, ...fecha.todas],
        resumen : {
            atendidos : entregados.length,
            recibidos : pedidos.length,
            cancelados : porAgotado + porOtroMotivo + porComensal,
            porAgotado : porAgotado,
            porOtroMotivo : porOtroMotivo,
            porComensal : porComensal,
            totalVendido : Math.round(totalVendido * 100) / 100,
            franjaActiva : franjas.length > 0 ? franjas[0][0] : "—"
        },
        filas : pedidos.map(function(p) {
            return {
                id : p.codigo,
                cliente : nombreCompleto(p.usuario),
                recojo : p.franja,
                total : Number(p.total),
                estado : ETIQUETA[p.estado] ?? p.estado
            }
        })
    })
}))


export default router
