// ============================================================================
// HISTORIA 2 — Local y carta (config/cors.js)
// ============================================================================
// Qué páginas web pueden llamar a la API desde el navegador.
// CORS_ORIGINS="http://localhost:5173,https://usuario.github.io"  →  ["http://localhost:5173", "https://usuario.github.io"]
const origenes = (process.env.CORS_ORIGINS ?? "")
  .split(",")
  .map((origen) => origen.trim())
  .filter(Boolean);

export const corsOptions = {
  origin: origenes,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
};
