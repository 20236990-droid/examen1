// ============================================================================
// HISTORIA 3 — Traduce el catálogo de HU-2 al JSON que usa el frontend de HU-3 (también lo usa HU-4)
// ============================================================================
// HU-3 usa el catálogo de HU-2 (locales, productos, grupos y alternativas) pero el frontend de HU-3
// espera otra forma de JSON (precio decimal, `disponible`, `abierto`, `opciones`…).
// Estas funciones traducen la forma de la base de datos a la que ya consume el frontend.

export const dinero = (centimos) => (centimos / 100).toFixed(2);

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

function diaDeHoy() {
  // Día de la semana en hora de Lima, sin tildes (coincide con el enum DiaSemana).
  const nombre = new Date().toLocaleDateString("es-PE", { weekday: "long", timeZone: "America/Lima" });
  const limpio = nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return DIAS.includes(limpio) ? limpio : "lunes";
}

// "07:00 a 19:00": el horario de hoy; si hoy no abre, el primer día que sí abre.
function textoHorario(horarios = []) {
  const hoy = horarios.find((h) => h.dia === diaDeHoy() && h.abierto && h.apertura && h.cierre);
  const dia = hoy ?? horarios.find((h) => h.abierto && h.apertura && h.cierre);
  return dia ? `${dia.apertura} a ${dia.cierre}` : "";
}

// Horario de HOY ("07:00 a 19:00") o "" si hoy no abre. Lo usa HU-4 para armar las franjas.
export function horarioDeHoy(horarios = []) {
  const hoy = horarios.find((h) => h.dia === diaDeHoy() && h.abierto && h.apertura && h.cierre);
  return hoy ? `${hoy.apertura} a ${hoy.cierre}` : "";
}

// Include que necesita aLocal para armar todos sus campos.
export const incluirLocal = { horario: true, productos: { select: { tiempoPreparacionMin: true } } };

export function aLocal(local) {
  if (local == null) return null;
  const { contrasena, horario, productos, logoUrl, fotos, estado, ...resto } = local;
  const tiempos = (productos ?? []).map((p) => p.tiempoPreparacionMin);
  const promedio = tiempos.length ? Math.round(tiempos.reduce((a, b) => a + b, 0) / tiempos.length) : null;
  return {
    ...resto,
    estado,
    abierto: estado === "abierto",
    horario: textoHorario(horario),
    preparacion: promedio ? `${promedio} min` : "",
    imagen: fotos?.[0] || logoUrl || "",
  };
}

export function aOpcion(alternativa) {
  return { id: alternativa.id, nombre: alternativa.nombre, precio: dinero(alternativa.precioExtraCent), grupoId: alternativa.grupoId };
}

export function aGrupo(grupo) {
  return {
    id: grupo.id,
    nombre: grupo.nombre,
    obligatorio: grupo.obligatorio,
    multiple: grupo.tipoSeleccion === "multiple",
    productoId: grupo.productoId,
    opciones: (grupo.alternativas ?? []).map(aOpcion),
  };
}

export function aProducto(producto) {
  if (producto == null) return null;
  const { categoria, precioCent, tiempoPreparacionMin, disponibilidad, fotoUrl, gruposOpciones, local, ...resto } = producto;
  return {
    ...resto,
    categoria: categoria?.nombre ?? "",
    precio: dinero(precioCent),
    imagen: fotoUrl,
    tiempoPreparacion: tiempoPreparacionMin,
    disponible: disponibilidad === "disponible",
    ...(gruposOpciones ? { gruposOpciones: gruposOpciones.map(aGrupo) } : {}),
    ...(local ? { local: aLocal(local) } : {}),
  };
}
