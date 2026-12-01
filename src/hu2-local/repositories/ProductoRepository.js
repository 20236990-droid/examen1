// ============================================================================
// HISTORIA 2 — Local y carta (repositories/ProductoRepository.js)
// ============================================================================
import { prisma } from "../../../lib/prisma.js";
import RepositoryBase from "./RepositoryBase.js";

// Relación producto → grupos de opciones → alternativas (así lo espera el front).
const CON_OPCIONES = {
  include: {
    gruposOpciones: {
      orderBy: { id: "asc" },
      include: { alternativas: { orderBy: { id: "asc" } } },
    },
  },
};

class ProductoRepository extends RepositoryBase {
  constructor() {
    super(prisma.productos);
  }

  listarPorLocal(localId) {
    return this.modelo.findMany({ where: { localId }, orderBy: { id: "asc" }, ...CON_OPCIONES });
  }

  buscarPorId(id) {
    return super.buscarPorId(id, CON_OPCIONES);
  }

  crear(datos) {
    return super.crear(datos, CON_OPCIONES);
  }

  actualizar(id, datos) {
    return super.actualizar(id, datos, CON_OPCIONES);
  }

  // "Restablecer todos": los agotados del local vuelven a estar disponibles.
  restablecerAgotados(localId) {
    return this.modelo.updateMany({
      where: { localId, disponibilidad: "agotado" },
      data: { disponibilidad: "disponible" },
    });
  }
}

export default new ProductoRepository();
