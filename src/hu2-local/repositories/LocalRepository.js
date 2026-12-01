// ============================================================================
// HISTORIA 2 — Local y carta (repositories/LocalRepository.js)
// ============================================================================
import { prisma } from "../../../lib/prisma.js";
import RepositoryBase from "./RepositoryBase.js";

// Cada vez que se devuelve un local: con su horario ordenado y SIN la contraseña.
const LOCAL_PUBLICO = {
  omit: { contrasena: true },
  include: { horario: { orderBy: { dia: "asc" } } },
};

class LocalRepository extends RepositoryBase {
  constructor() {
    super(prisma.locales);
  }

  buscarPorId(id) {
    return super.buscarPorId(id, LOCAL_PUBLICO);
  }

  actualizar(id, datos) {
    return super.actualizar(id, datos, LOCAL_PUBLICO);
  }

  // Para validar los campos únicos (nombre y teléfono) sin contar al propio local.
  buscarOtroCon(campo, valor, idActual) {
    return this.modelo.findFirst({ where: { [campo]: valor, NOT: { id: idActual } } });
  }

  // Reemplaza el horario completo en UNA operación:
  // deleteMany borra los días que tenía y create guarda los 7 días nuevos.
  guardarHorario(id, dias) {
    return super.actualizar(id, { horario: { deleteMany: {}, create: dias } }, LOCAL_PUBLICO);
  }
}

// Se exporta una sola instancia (todos los controladores usan la misma).
export default new LocalRepository();
