// ============================================================================
// HISTORIA 2 — Local y carta (repositories/RepositoryBase.js)
// ============================================================================
// Patrón Repository: los repositorios son la ÚNICA capa que habla con la base de datos (Prisma).
// Esta clase base tiene el CRUD que se repite en todas las tablas; cada repositorio hijo
// la hereda con "extends" y le agrega sus consultas propias.
export default class RepositoryBase {
  // "modelo" es la tabla de Prisma con la que trabaja el repositorio, por ejemplo prisma.categorias
  constructor(modelo) {
    this.modelo = modelo;
  }

  // "opciones" permite agregar include, orderBy, omit... sin repetir el resto de la consulta.
  buscarTodos(opciones = {}) {
    return this.modelo.findMany(opciones);
  }

  buscarPorId(id, opciones = {}) {
    return this.modelo.findUnique({ where: { id }, ...opciones });
  }

  crear(datos, opciones = {}) {
    return this.modelo.create({ data: datos, ...opciones });
  }

  actualizar(id, datos, opciones = {}) {
    return this.modelo.update({ where: { id }, data: datos, ...opciones });
  }

  eliminar(id) {
    return this.modelo.delete({ where: { id } });
  }
}
