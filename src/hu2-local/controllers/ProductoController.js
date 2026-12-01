// ============================================================================
// HISTORIA 2 — Local y carta (controllers/ProductoController.js)
// ============================================================================
import categoriaRepository from "../repositories/CategoriaRepository.js";
import productoRepository from "../repositories/ProductoRepository.js";
import { exigirValidos, HttpError, leerId } from "../utils/errores.js";
import { DISPONIBILIDADES, validarProducto } from "../validaciones/hu2.validaciones.js";

async function buscarProducto(id) {
  const producto = await productoRepository.buscarPorId(id);
  if (!producto) throw new HttpError(404, "El producto no existe.");
  return producto;
}

// Copia solo los campos permitidos del body (así nadie puede cambiar el id o el localId).
function datosProducto(body) {
  return {
    nombre: body.nombre.trim(),
    descripcion: body.descripcion.trim(),
    categoriaId: body.categoriaId,
    precioCent: body.precioCent,
    tiempoPreparacionMin: body.tiempoPreparacionMin,
    disponibilidad: body.disponibilidad,
    fotoUrl: body.fotoUrl,
  };
}

// La categoría elegida tiene que ser del mismo local que el producto.
async function comprobarCategoria(categoriaId, localId) {
  const categoria = await categoriaRepository.buscarPorId(categoriaId);
  if (!categoria || categoria.localId !== localId) {
    throw new HttpError(400, "La categoría no pertenece a este local.");
  }
}

// GET /locales/:localId/productos  → carta del local con sus opciones (mockups 2.3 a 2.6)
export async function listarProductos(req, res) {
  const localId = leerId(req.params.localId);
  res.json(await productoRepository.listarPorLocal(localId));
}

// GET /productos/:id
export async function obtenerProducto(req, res) {
  res.json(await buscarProducto(leerId(req.params.id)));
}

// POST /locales/:localId/productos  → 201 Created (mockup 2.4)
export async function crearProducto(req, res) {
  const localId = leerId(req.params.localId);
  const datos = req.body ?? {};
  exigirValidos(validarProducto(datos));
  await comprobarCategoria(datos.categoriaId, localId);

  const producto = await productoRepository.crear({ ...datosProducto(datos), localId });
  res.status(201).json(producto);
}

// PUT /productos/:id  (mockup 2.4)
export async function actualizarProducto(req, res) {
  const id = leerId(req.params.id);
  const datos = req.body ?? {};
  exigirValidos(validarProducto(datos));
  const actual = await buscarProducto(id);
  await comprobarCategoria(datos.categoriaId, actual.localId);

  res.json(await productoRepository.actualizar(id, datosProducto(datos)));
}

// DELETE /productos/:id  → borra también sus grupos y alternativas (onDelete: Cascade). 204 No Content
export async function eliminarProducto(req, res) {
  const id = leerId(req.params.id);
  await buscarProducto(id);
  await productoRepository.eliminar(id);
  res.status(204).end();
}

// PATCH /productos/:id/disponibilidad  → marcar agotado o disponible (mockup 2.6)
export async function cambiarDisponibilidad(req, res) {
  const id = leerId(req.params.id);
  const { disponibilidad } = req.body ?? {};
  if (!DISPONIBILIDADES.includes(disponibilidad)) throw new HttpError(400, "Disponibilidad no válida.");
  await buscarProducto(id);

  res.json(await productoRepository.actualizar(id, { disponibilidad }));
}

// PATCH /locales/:localId/agotados  → "Restablecer todos": devuelve la carta actualizada (mockup 2.6)
export async function restablecerAgotados(req, res) {
  const localId = leerId(req.params.localId);
  await productoRepository.restablecerAgotados(localId);
  res.json(await productoRepository.listarPorLocal(localId));
}
