// ============================================================================
// HISTORIA 2 — Local y carta (routes/hu2.routes.js)
// ============================================================================
import { Router } from "express";
import * as locales from "../controllers/LocalController.js";
import * as categorias from "../controllers/CategoriaController.js";
import * as productos from "../controllers/ProductoController.js";
import * as grupos from "../controllers/GrupoOpcionesController.js";

// HU-2 — Local y carta. Cada ruta une un verbo HTTP + una URL con una función del controlador.
//   GET = leer · POST = crear · PUT = reemplazar · PATCH = cambiar un dato · DELETE = borrar
const router = Router();

// Local: perfil, estado y horario
router.get("/locales/:id", locales.obtenerLocal);
router.put("/locales/:id", locales.actualizarPerfil);
router.patch("/locales/:id/estado", locales.cambiarEstado);
router.put("/locales/:id/horario", locales.guardarHorario);

// Categorías de la carta
router.get("/locales/:localId/categorias", categorias.listarCategorias);
router.post("/locales/:localId/categorias", categorias.crearCategoria);
router.put("/categorias/:id", categorias.renombrarCategoria);
router.delete("/categorias/:id", categorias.eliminarCategoria);

// Productos
router.get("/locales/:localId/productos", productos.listarProductos);
router.post("/locales/:localId/productos", productos.crearProducto);
router.patch("/locales/:localId/agotados", productos.restablecerAgotados);
router.get("/productos/:id", productos.obtenerProducto);
router.put("/productos/:id", productos.actualizarProducto);
router.delete("/productos/:id", productos.eliminarProducto);
router.patch("/productos/:id/disponibilidad", productos.cambiarDisponibilidad);

// Grupos de opciones (con sus alternativas)
router.post("/productos/:productoId/grupos", grupos.crearGrupo);
router.put("/grupos/:id", grupos.actualizarGrupo);
router.delete("/grupos/:id", grupos.eliminarGrupo);

export default router;
