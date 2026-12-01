// ============================================================================
// HISTORIA 2 — Local y carta (controllers/GrupoOpcionesController.js)
// ============================================================================
import grupoOpcionesRepository from "../repositories/GrupoOpcionesRepository.js";
import productoRepository from "../repositories/ProductoRepository.js";
import { exigirValidos, HttpError, leerId } from "../utils/errores.js";
import { validarGrupo } from "../validaciones/hu2.validaciones.js";

async function buscarGrupo(id) {
  const grupo = await grupoOpcionesRepository.buscarPorId(id);
  if (!grupo) throw new HttpError(404, "El grupo de opciones no existe.");
  return grupo;
}

// Copia solo los campos permitidos del body.
function datosGrupo(body) {
  return {
    nombre: body.nombre.trim(),
    tipoSeleccion: body.tipoSeleccion,
    obligatorio: body.obligatorio,
    alternativas: body.alternativas.map((a) => ({ nombre: a.nombre.trim(), precioExtraCent: a.precioExtraCent })),
  };
}

// POST /productos/:productoId/grupos  → 201 Created con el grupo y sus alternativas (mockup 2.5)
export async function crearGrupo(req, res) {
  const productoId = leerId(req.params.productoId);
  const datos = req.body ?? {};
  exigirValidos(validarGrupo(datos));
  if (!(await productoRepository.buscarPorId(productoId))) throw new HttpError(404, "El producto no existe.");

  const grupo = await grupoOpcionesRepository.crearConAlternativas(productoId, datosGrupo(datos));
  res.status(201).json(grupo);
}

// PUT /grupos/:id  → reemplaza nombre, tipo, obligatorio y alternativas
export async function actualizarGrupo(req, res) {
  const id = leerId(req.params.id);
  const datos = req.body ?? {};
  exigirValidos(validarGrupo(datos));
  await buscarGrupo(id);

  res.json(await grupoOpcionesRepository.reemplazar(id, datosGrupo(datos)));
}

// DELETE /grupos/:id  → borra también sus alternativas (onDelete: Cascade). 204 No Content
export async function eliminarGrupo(req, res) {
  const id = leerId(req.params.id);
  await buscarGrupo(id);
  await grupoOpcionesRepository.eliminar(id);
  res.status(204).end();
}
