// ============================================================================
// HISTORIA 2 — Local y carta (controllers/CategoriaController.js)
// ============================================================================
import categoriaRepository from "../repositories/CategoriaRepository.js";
import localRepository from "../repositories/LocalRepository.js";
import { exigirValidos, HttpError, leerId } from "../utils/errores.js";
import { validarCategoria } from "../validaciones/hu2.validaciones.js";

async function buscarCategoria(id) {
  const categoria = await categoriaRepository.buscarPorId(id);
  if (!categoria) throw new HttpError(404, "La categoría no existe.");
  return categoria;
}

// GET /locales/:localId/categorias  (mockup 2.3)
export async function listarCategorias(req, res) {
  const localId = leerId(req.params.localId);
  res.json(await categoriaRepository.listarPorLocal(localId));
}

// POST /locales/:localId/categorias  → 201 Created con la categoría nueva
export async function crearCategoria(req, res) {
  const localId = leerId(req.params.localId);
  const datos = req.body ?? {};
  exigirValidos(validarCategoria(datos));
  if (!(await localRepository.buscarPorId(localId))) throw new HttpError(404, "El local no existe.");

  const nombre = datos.nombre.trim();
  if (await categoriaRepository.buscarRepetida(localId, nombre)) {
    throw new HttpError(409, "Ya existe una categoría con ese nombre.");
  }
  const orden = await categoriaRepository.siguienteOrden(localId);
  const categoria = await categoriaRepository.crear({ localId, nombre, orden });
  res.status(201).json(categoria);
}

// PUT /categorias/:id  → renombrar
export async function renombrarCategoria(req, res) {
  const id = leerId(req.params.id);
  const datos = req.body ?? {};
  exigirValidos(validarCategoria(datos));
  const actual = await buscarCategoria(id);

  const nombre = datos.nombre.trim();
  if (await categoriaRepository.buscarRepetida(actual.localId, nombre, id)) {
    throw new HttpError(409, "Ya existe una categoría con ese nombre.");
  }
  res.json(await categoriaRepository.actualizar(id, { nombre }));
}

// DELETE /categorias/:id  → solo si no tiene productos. 204 No Content
export async function eliminarCategoria(req, res) {
  const id = leerId(req.params.id);
  await buscarCategoria(id);
  if ((await categoriaRepository.contarProductos(id)) > 0) {
    throw new HttpError(409, "La categoría tiene productos. Muévelos o elimínalos primero.");
  }
  await categoriaRepository.eliminar(id);
  res.status(204).end();
}
