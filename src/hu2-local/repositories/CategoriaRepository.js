// ============================================================================
// HISTORIA 2 — Local y carta (repositories/CategoriaRepository.js)
// ============================================================================
import { prisma } from "../../../lib/prisma.js";
import RepositoryBase from "./RepositoryBase.js";

class CategoriaRepository extends RepositoryBase {
  constructor() {
    super(prisma.categorias);
  }

  listarPorLocal(localId) {
    return this.modelo.findMany({ where: { localId }, orderBy: { orden: "asc" } });
  }

  // Busca otra categoría del mismo local con ese nombre, sin distinguir mayúsculas.
  buscarRepetida(localId, nombre, idActual = 0) {
    return this.modelo.findFirst({
      where: { localId, nombre: { equals: nombre, mode: "insensitive" }, NOT: { id: idActual } },
    });
  }

  // La nueva categoría va al final: el mayor "orden" del local + 1.
  async siguienteOrden(localId) {
    const resultado = await this.modelo.aggregate({ where: { localId }, _max: { orden: true } });
    return (resultado._max.orden ?? 0) + 1;
  }

  contarProductos(id) {
    return prisma.productos.count({ where: { categoriaId: id } });
  }
}

export default new CategoriaRepository();
