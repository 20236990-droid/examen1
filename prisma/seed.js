// ============================================================================
// SEED de las historias 1 a 5: usuarios (HU1), locales y cartas (HU2/HU3), pedidos de ejemplo (HU4) y bandeja del local (HU5)
// ============================================================================
import { readFileSync } from "node:fs";
import { prisma } from "../lib/prisma.js";

// Datos de prueba unificados (HU-1 a HU-4). Se ejecuta con:  npx prisma db seed
//  - catalogo-hu3.json   : los 5 locales y sus 24 productos cada uno (cartas del frontend de HU-3)
//  - pedidos-plantilla.json : pedidos de ejemplo de HU-4
//  - pedidos-bandeja.json   : pedidos de Cafetería Central para la bandeja de HU-5 (15/09/2026, con sus comensales)
// Cuentas (clave Prueba123): cafeteriacentral@aloe.ulima.edu.pe (local), mateo.rojas@aloe.ulima.edu.pe (comensal),
// usuario1@aloe.ulima.edu.pe (comensal con pedidos de ejemplo).
// Solo carga datos si la tabla `locales` está vacía (ejecutarlo dos veces no duplica nada).
const leer = (archivo) => JSON.parse(readFileSync(new URL(archivo, import.meta.url), "utf8"));
const catalogo = leer("./catalogo-hu3.json");
const plantillaPedidos = leer("./pedidos-plantilla.json");
const bandeja = leer("./pedidos-bandeja.json");

// Identidades ficticias de prueba. Mismo orden que catalogo-hu3.json.
const cuentasLocales = [
  { ruc: "20512345678", correo: "cafeteriacentral@aloe.ulima.edu.pe", telefono: "945112330", descripcion: "Desayunos, menú del día y café pasado. Pedidos anticipados con recojo en el mostrador principal del pabellón A." },
  { ruc: "20587654321", correo: "sangucheriae@aloe.ulima.edu.pe", telefono: "912445780", descripcion: "Sánguches y hamburguesas preparados al momento. Recojo en la ventanilla del pabellón E." },
  { ruc: "20600000003", correo: "cafebiblioteca@aloe.ulima.edu.pe", telefono: "900000103", descripcion: "Café, infusiones y pastelería en la biblioteca." },
  { ruc: "20600000004", correo: "menuo@aloe.ulima.edu.pe", telefono: "900000104", descripcion: "Menú universitario del pabellón O." },
  { ruc: "20600000005", correo: "jugueria@aloe.ulima.edu.pe", telefono: "900000105", descripcion: "Jugos, batidos y frutas frescas en el patio central." },
];

const usuarios = [
  { nombres: "Mateo Alonso", apellidos: "Rojas Ibáñez", correo: "mateo.rojas@aloe.ulima.edu.pe", telefono: "987654321", contrasena: "Prueba123" },
  { nombres: "Grupo", apellidos: "8", correo: "usuario1@aloe.ulima.edu.pe", telefono: "911111111", contrasena: "Prueba123" },
];

// Opciones que HU-3 ofrecía en el detalle de producto: solo sándwiches y panes llevan pan y agregados; todos, empaque.
const grupos = [
  { nombre: "Tipo de pan", obligatorio: true, tipoSeleccion: "unica", alternativas: [["Pan francés", 0], ["Pan ciabatta", 100], ["Pan integral", 150]] },
  { nombre: "Empaque", obligatorio: true, tipoSeleccion: "unica", alternativas: [["En el local", 0], ["Empaque para llevar", 50]] },
  { nombre: "Agregados", obligatorio: false, tipoSeleccion: "multiple", alternativas: [["Agregar queso", 200], ["Palta extra", 250], ["Doble porción de pollo", 400]] },
];

const gruposDe = (producto) => {
  const llevaPan = producto.nombre.includes("Sándwich") || producto.nombre.startsWith("Pan ");
  return grupos
    .filter((g) => llevaPan || g.nombre === "Empaque")
    .map((g) => ({
      nombre: g.nombre,
      obligatorio: g.obligatorio,
      tipoSeleccion: g.tipoSeleccion,
      alternativas: { create: g.alternativas.map(([nombre, precioExtraCent]) => ({ nombre, precioExtraCent })) },
    }));
};

// "07:00 a 19:00" -> { apertura, cierre }. "Abre mañana 09:00" -> solo hora de apertura (cierre por defecto 18:00).
function rangoHorario(texto) {
  const horas = texto.match(/\d{2}:\d{2}/g) ?? [];
  return { apertura: horas[0] ?? "08:00", cierre: horas[1] ?? "18:00" };
}

const DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];

if ((await prisma.locales.count()) > 0) {
  console.log("Seed: la base ya tenía datos, no se insertó nada");
} else {
  await prisma.usuarios.createMany({ data: usuarios });

  for (const [i, { local, productos }] of catalogo.entries()) {
    const { apertura, cierre } = rangoHorario(local.horario);
    const cuenta = cuentasLocales[i];
    const creado = await prisma.locales.create({
      data: {
        nombre: local.nombre,
        ruc: cuenta.ruc,
        sede: "monterrico",
        ubicacion: local.ubicacion,
        correo: cuenta.correo,
        telefono: cuenta.telefono,
        contrasena: "Prueba123",
        descripcion: cuenta.descripcion,
        correoContacto: cuenta.correo,
        logoUrl: local.imagen,
        fotos: [local.imagen],
        estado: local.abierto ? "abierto" : "cerrado",
        calificacion: local.calificacion ?? 0,
        cantidadCalificaciones: local.cantidadCalificaciones ?? 0,
        // lunes a sábado abierto; domingo cerrado
        horario: {
          create: DIAS.map((dia) =>
            dia === "domingo" ? { dia, abierto: false } : { dia, abierto: true, apertura, cierre },
          ),
        },
      },
    });

    // Una categoría por cada nombre distinto, en el orden en que aparecen.
    const nombresCategoria = [...new Set(productos.map((p) => p.categoria))];
    const categorias = {};
    for (const [orden, nombre] of nombresCategoria.entries()) {
      categorias[nombre] = await prisma.categorias.create({ data: { localId: creado.id, nombre, orden: orden + 1 } });
    }

    for (const p of productos) {
      await prisma.productos.create({
        data: {
          localId: creado.id,
          categoriaId: categorias[p.categoria].id,
          nombre: p.nombre,
          descripcion: p.descripcion,
          precioCent: Math.round(p.precio * 100),
          tiempoPreparacionMin: p.tiempoPreparacion,
          disponibilidad: p.disponible ? "disponible" : "agotado",
          fotoUrl: p.imagen,
          gruposOpciones: { create: gruposDe(p) },
        },
      });
    }
    console.log(`Seed: local «${creado.nombre}» con ${productos.length} productos en ${nombresCategoria.length} categorías`);
  }

  // Pedidos de ejemplo de HU-4 (para el comensal usuario1). El local se busca por nombre.
  const comensal = await prisma.usuarios.findUnique({ where: { correo: "usuario1@aloe.ulima.edu.pe" } });
  let creados = 0;
  for (const p of plantillaPedidos) {
    const local = await prisma.locales.findUnique({ where: { nombre: p.local } });
    if (!local) {
      console.log(`Seed: no existe el local ${p.local}, se salta ${p.codigo}`);
      continue;
    }
    const items =
      p.items?.length > 0
        ? p.items.map((it) => ({ nombre: it.nombre, detalle: it.detalle || "", cantidad: it.cantidad, importe: it.importe }))
        : Array.from({ length: p.productos }, () => ({ nombre: "Producto de ejemplo", detalle: "", cantidad: 1, importe: p.total / p.productos }));
    await prisma.pedido.create({
      data: {
        codigo: p.codigo,
        usuarioId: comensal.id,
        localId: local.id,
        fecha: p.fecha,
        franja: p.hora,
        recibido: p.recibido || p.hora,
        guardaHasta: p.guardaHasta || null,
        total: p.total,
        estado: p.estado,
        items: { create: items },
      },
    });
    creados++;
  }
  console.log(`Seed: ${creados} pedidos de ejemplo`);
}

// ---------------------------------------------------------------------------
// HU-5: pedidos de Cafetería Central para la bandeja. Se carga aparte (revisa si ya existe PED-4842), así que
// también sirve en una base que ya tenía datos de HU1–HU4: basta con `npx prisma db seed`.
// ---------------------------------------------------------------------------
const yaCargada = await prisma.pedido.findUnique({ where: { codigo: bandeja.pedidos[0].codigo } });
const localBandeja = await prisma.locales.findUnique({ where: { nombre: bandeja.local } });
if (yaCargada) {
  console.log("Seed HU-5: la bandeja de ejemplo ya estaba cargada");
} else if (!localBandeja) {
  console.log(`Seed HU-5: no existe el local ${bandeja.local}, no se cargó la bandeja`);
} else {
  for (const c of bandeja.comensales) {
    const existe = await prisma.usuarios.findUnique({ where: { correo: c.correo } });
    if (!existe) await prisma.usuarios.create({ data: { ...c, contrasena: "Prueba123" } });
  }
  // "15/09/2026" + "11:14" -> Date en hora de Lima (UTC-5, sin horario de verano)
  const [dd, mm, aaaa] = bandeja.fecha.split("/");
  const aFecha = (hhmm) => (hhmm ? new Date(`${aaaa}-${mm}-${dd}T${hhmm}:00-05:00`) : null);
  const mas15 = (hhmm) => {
    const [h, m] = hhmm.split(":").map(Number);
    const t = h * 60 + m + 15;
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  };

  let cargados = 0;
  for (const p of bandeja.pedidos) {
    const comensal = await prisma.usuarios.findUnique({ where: { correo: p.comensal } });
    const items = p.items.map((i) => ({ nombre: i.nombre, detalle: i.detalle || "", cantidad: i.cantidad, importe: i.importe }));
    await prisma.pedido.create({
      data: {
        codigo: p.codigo,
        usuarioId: comensal.id,
        localId: localBandeja.id,
        fecha: bandeja.fecha,
        franja: p.hora,
        recibido: p.recibido,
        guardaHasta: p.estado === "listo" ? mas15(p.hora) : null,
        total: items.reduce((suma, i) => suma + i.importe, 0),
        estado: p.estado,
        preparacionEn: aFecha(p.preparacion),
        listoEn: aFecha(p.listo),
        entregadoEn: aFecha(p.entregado),
        motivoRechazo: p.motivo ?? null,
        detalleRechazo: p.detalle ?? null,
        items: { create: items },
      },
    });
    cargados++;
  }
  console.log(`Seed HU-5: ${cargados} pedidos de ${bandeja.local} del ${bandeja.fecha}`);
}
