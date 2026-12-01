// ============================================================================
// HISTORIA 2 — Local y carta (controllers/LocalController.js)
// ============================================================================
import localRepository from "../repositories/LocalRepository.js";
import { exigirValidos, HttpError, leerId } from "../utils/errores.js";
import { DIAS, ESTADOS_LOCAL, validarHorario, validarPerfil } from "../validaciones/hu2.validaciones.js";

// Controlador: recibe la petición (req), valida, llama al repositorio y responde (res).
// No usa Prisma directamente: eso es trabajo del repositorio.

// Un local recién registrado en HU-1 todavía no tiene horario: se completan los 7 días como cerrados.
function conSemanaCompleta(local) {
  const horario = DIAS.map(
    (dia) => local.horario.find((h) => h.dia === dia) ?? { dia, abierto: false, apertura: null, cierre: null }
  );
  return { ...local, horario };
}

async function buscarLocal(id) {
  const local = await localRepository.buscarPorId(id);
  if (!local) throw new HttpError(404, "El local no existe.");
  return local;
}

// GET /locales/:id  → perfil del local con su horario (mockup 2.1)
export async function obtenerLocal(req, res) {
  const local = await buscarLocal(leerId(req.params.id));
  res.json(conSemanaCompleta(local));
}

// PUT /locales/:id  → editar perfil (mockup 2.1)
export async function actualizarPerfil(req, res) {
  const id = leerId(req.params.id);
  const datos = req.body ?? {};
  exigirValidos(validarPerfil(datos));
  await buscarLocal(id);

  const nombre = datos.nombre.trim();
  if (await localRepository.buscarOtroCon("nombre", nombre, id)) {
    throw new HttpError(409, "Ya existe otro local con ese nombre.");
  }
  if (await localRepository.buscarOtroCon("telefono", datos.telefono, id)) {
    throw new HttpError(409, "Ese teléfono ya lo usa otro local.");
  }

  // Solo se guardan los campos del perfil. RUC, sede, correo de acceso y contraseña son de HU-1.
  const local = await localRepository.actualizar(id, {
    nombre,
    ubicacion: datos.ubicacion.trim(),
    descripcion: datos.descripcion.trim(),
    correoContacto: datos.correoContacto.trim(),
    telefono: datos.telefono,
    logoUrl: datos.logoUrl,
    fotos: datos.fotos,
  });
  res.json(conSemanaCompleta(local));
}

// PATCH /locales/:id/estado  → abierto, suspendido o cerrado (mockup 2.6 y cabecera del panel)
export async function cambiarEstado(req, res) {
  const id = leerId(req.params.id);
  const { estado } = req.body ?? {};
  if (!ESTADOS_LOCAL.includes(estado)) throw new HttpError(400, "Estado del local no válido.");
  await buscarLocal(id);

  const local = await localRepository.actualizar(id, { estado });
  res.json(conSemanaCompleta(local));
}

// PUT /locales/:id/horario  → reemplaza el horario de los 7 días (mockup 2.2)
export async function guardarHorario(req, res) {
  const id = leerId(req.params.id);
  const { horario } = req.body ?? {};
  exigirValidos(validarHorario(horario));
  await buscarLocal(id);

  // De cada día se guardan solo estos 4 campos; si el día no abre, va sin horas.
  const dias = horario.map((d) => ({
    dia: d.dia,
    abierto: d.abierto,
    apertura: d.abierto ? d.apertura : null,
    cierre: d.abierto ? d.cierre : null,
  }));
  const local = await localRepository.guardarHorario(id, dias);
  res.json(conSemanaCompleta(local));
}
