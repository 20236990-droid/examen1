// ============================================================================
// Campus Pide — API (puerto 5000 en local; en Render lo define la variable PORT). Archivo principal: configura Express y monta las rutas de cada historia.
//   HU1 → src/hu1-cuenta/   HU2 → src/hu2-local/   HU3 → src/hu3-catalogo/   HU4 → src/hu4-pedidos/   HU5 → src/hu5-bandeja/
// ============================================================================
import "dotenv/config";
import bodyParser from "body-parser";
import cors from "cors";
import express from "express";
import rutasHU1 from "./src/hu1-cuenta/hu1.routes.js";
import rutasHU2 from "./src/hu2-local/routes/hu2.routes.js";
import rutasHU3 from "./src/hu3-catalogo/hu3.routes.js";
import rutasHU4 from "./src/hu4-pedidos/hu4.routes.js";
import rutasHU5 from "./src/hu5-bandeja/hu5.routes.js";
import { manejarErrores } from "./src/hu2-local/utils/errores.js";
import { corsOptions } from "./src/hu2-local/config/cors.js";

const PORT = process.env.PORT || 5000; // Render define PORT; en tu PC sigue siendo 5000
const app = express();
// Si CORS_ORIGINS está definido se usa esa lista (HU-2); si no, queda abierto como en HU-1.
app.use(cors(corsOptions.origin.length ? corsOptions : undefined));
// 5mb: las fotos de HU-2 llegan como texto (data URL) dentro del JSON.
app.use(bodyParser.json({ limit: "5mb" }));
app.use(bodyParser.urlencoded({
  extended: true
}));


// Verificación de salud de Render (Health Check Path = /health): responde 200 sin tocar la base de datos.
app.get("/health", (req, res) => res.json({ status: "ok" }));

// ===================== HISTORIA 1 — Cuenta y acceso (src/hu1-cuenta) =====================
app.use(rutasHU1);

// ===================== HISTORIA 2 — Local y carta (src/hu2-local) =====================
app.use(rutasHU2);

// ===================== HISTORIA 3 — Catálogo y carrito (src/hu3-catalogo) =====================
app.use(rutasHU3);

// ===================== HISTORIA 4 — Pedidos (src/hu4-pedidos) =====================
app.use(rutasHU4);

// ===================== HISTORIA 5 — Bandeja del local (src/hu5-bandeja) =====================
app.use(rutasHU5);

// Siempre al final, después de todas las rutas.
app.use(manejarErrores);

// "0.0.0.0": Render necesita que el servicio escuche en todas las interfaces, no solo en localhost.
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Encendido en el puerto ${PORT}`);
});