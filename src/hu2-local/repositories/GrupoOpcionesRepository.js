// ============================================================================
// HISTORIA 2 — Local y carta (repositories/GrupoOpcionesRepository.js)
// ============================================================================
import { prisma } from "../../../lib/prisma.js";
import RepositoryBase from "./RepositoryBase.js";

const CON_ALTERNATIVAS = { include: { alternativas: { orderBy: { id: "asc" } } } };

class GrupoOpcionesRepository extends RepositoryBase {
  constructor() {
    super(prisma.grupos_opciones);
  }

  // Crea el grupo y sus alternativas en una sola operación (escritura anidada de Prisma).
  crearConAlternativas(productoId, grupo) {
    const { alternativas, ...datosGrupo } = grupo;
    return super.crear({ ...datosGrupo, productoId, alternativas: { create: alternativas } }, CON_ALTERNATIVAS);
  }

  // Al editar se reemplazan todas las alternativas: se borran las anteriores y se crean las del formulario.
  reemplazar(id, grupo) {
    const { alternativas, ...datosGrupo } = grupo;
    return super.actualizar(
      id,
      { ...datosGrupo, alternativas: { deleteMany: {}, create: alternativas } },
      CON_ALTERNATIVAS
    );
  }
}

export default new GrupoOpcionesRepository();
