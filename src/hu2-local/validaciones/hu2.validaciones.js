// ============================================================================
// HISTORIA 2 — Local y carta (validaciones/hu2.validaciones.js)
// ============================================================================
// Validaciones de HU-2 en el servidor: las MISMAS reglas que src/features/hu2-local/validaciones.js del front.
// El servidor no puede confiar en el front (cualquiera puede llamar a la API con Postman o curl).
// Cada función devuelve { campo: "mensaje" }; si el objeto está vacío, los datos son válidos.

export const DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];
export const ESTADOS_LOCAL = ["abierto", "suspendido", "cerrado"];
export const DISPONIBILIDADES = ["disponible", "agotado", "retirado"];

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEFONO = /^9\d{8}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_FOTOS = 6;

const esTexto = (valor) => typeof valor === "string";
const textoVacio = (valor) => !esTexto(valor) || valor.trim() === "";
const esEnteroDesde = (valor, minimo) => Number.isInteger(valor) && valor >= minimo;
const aMinutos = (hora) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

export function validarPerfil(datos) {
  const errores = {};
  if (textoVacio(datos.nombre) || datos.nombre.trim().length > 50) {
    errores.nombre = "El nombre es obligatorio (máximo 50 caracteres).";
  }
  if (textoVacio(datos.ubicacion) || datos.ubicacion.trim().length > 200) {
    errores.ubicacion = "La ubicación es obligatoria (máximo 200 caracteres).";
  }
  if (!esTexto(datos.descripcion) || datos.descripcion.length > 240) {
    errores.descripcion = "La descripción no puede superar 240 caracteres.";
  }
  if (!esTexto(datos.correoContacto) || !CORREO.test(datos.correoContacto)) {
    errores.correoContacto = "Ingresa un correo válido.";
  }
  if (!esTexto(datos.telefono) || !TELEFONO.test(datos.telefono)) {
    errores.telefono = "El teléfono debe tener 9 dígitos y empezar con 9.";
  }
  if (!esTexto(datos.logoUrl)) errores.logoUrl = "El logotipo no es válido.";
  if (!Array.isArray(datos.fotos) || datos.fotos.length > MAX_FOTOS || !datos.fotos.every(esTexto)) {
    errores.fotos = `Puedes tener hasta ${MAX_FOTOS} fotografías.`;
  }
  return errores;
}

export function validarHorario(horario) {
  const errores = {};
  if (!Array.isArray(horario) || horario.length !== 7 || !DIAS.every((d) => horario.some((h) => h.dia === d))) {
    return { horario: "El horario debe tener los 7 días de la semana." };
  }
  for (const dia of horario) {
    if (typeof dia.abierto !== "boolean") {
      errores[dia.dia] = "Indica si el día abre o no.";
    } else if (dia.abierto) {
      if (!HORA.test(dia.apertura ?? "") || !HORA.test(dia.cierre ?? "")) {
        errores[dia.dia] = "Completa la apertura y el cierre (formato HH:MM).";
      } else if (aMinutos(dia.cierre) - aMinutos(dia.apertura) < 30) {
        errores[dia.dia] = "El cierre debe ser al menos 30 minutos después de la apertura.";
      }
    }
  }
  return errores;
}

export function validarCategoria(datos) {
  if (textoVacio(datos.nombre) || datos.nombre.trim().length > 40) {
    return { nombre: "El nombre de la categoría es obligatorio (máximo 40 caracteres)." };
  }
  return {};
}

export function validarProducto(datos) {
  const errores = {};
  if (textoVacio(datos.nombre) || datos.nombre.trim().length > 60) {
    errores.nombre = "El nombre es obligatorio (máximo 60 caracteres).";
  }
  if (!esTexto(datos.descripcion) || datos.descripcion.length > 160) {
    errores.descripcion = "La descripción no puede superar 160 caracteres.";
  }
  if (!esEnteroDesde(datos.categoriaId, 1)) errores.categoriaId = "Elige una categoría.";
  if (!Number.isInteger(datos.precioCent) || datos.precioCent < 350 || datos.precioCent > 1800) {
    errores.precioCent = "El precio debe estar entre S/ 3.50 y S/ 18.00.";
  }
  if (!esEnteroDesde(datos.tiempoPreparacionMin, 1)) {
    errores.tiempoPreparacionMin = "Indica los minutos de preparación (número entero).";
  }
  if (!DISPONIBILIDADES.includes(datos.disponibilidad)) errores.disponibilidad = "Disponibilidad no válida.";
  if (textoVacio(datos.fotoUrl)) errores.fotoUrl = "La fotografía es obligatoria.";
  return errores;
}

export function validarGrupo(datos) {
  const errores = {};
  if (textoVacio(datos.nombre) || datos.nombre.trim().length > 40) {
    errores.nombre = "El nombre del grupo es obligatorio (máximo 40 caracteres).";
  }
  if (!["unica", "multiple"].includes(datos.tipoSeleccion)) errores.tipoSeleccion = "Tipo de selección no válido.";
  if (typeof datos.obligatorio !== "boolean") errores.obligatorio = "Indica si el grupo es obligatorio.";
  if (!Array.isArray(datos.alternativas) || datos.alternativas.length === 0) {
    errores.alternativas = "Agrega al menos una alternativa.";
  } else if (datos.alternativas.some((a) => textoVacio(a.nombre) || !esEnteroDesde(a.precioExtraCent, 0))) {
    errores.alternativas = "Cada alternativa necesita un nombre y un precio adicional de 0 o más.";
  }
  return errores;
}
