// ============================================================================
// HISTORIA 2 — Local y carta (utils/errores.js)
// ============================================================================
// Error con código HTTP. Los controladores lo lanzan con throw y el manejador de abajo responde.
// Ejemplo: throw new HttpError(404, "El producto no existe.");
export class HttpError extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

// Recibe el resultado de una validación ({ campo: "mensaje" }).
// Si hay algún error, responde 400 Bad Request con el primer mensaje.
export function exigirValidos(errores) {
  const mensajes = Object.values(errores);
  if (mensajes.length > 0) throw new HttpError(400, mensajes[0]);
}

// Lee un id de la URL (req.params) y verifica que sea un entero positivo.
export function leerId(texto) {
  const id = Number(texto);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "El id debe ser un número entero positivo.");
  return id;
}

// Manejador de errores de Express: va al final de app.js.
// Express 5 envía aquí los errores lanzados dentro de las funciones async de los controladores.
// "next" no se usa, pero Express necesita los 4 parámetros para saber que es un manejador de errores.
export function manejarErrores(err, req, res, next) {
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Los datos son demasiado grandes (revisa el tamaño de las imágenes)." });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "El cuerpo no es un JSON válido." });

  // Códigos de error de Prisma (teoría 11.BD_ORM)
  if (err.code === "P2002") return res.status(409).json({ error: "Ya existe un registro con ese dato." });
  if (err.code === "P2003") return res.status(409).json({ error: "No se puede completar: hay datos relacionados." });
  if (err.code === "P2025") return res.status(404).json({ error: "No encontrado." });

  console.error(err);
  res.status(500).json({ error: "Error interno del servidor" });
}
