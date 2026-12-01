import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/index.js";

// Una sola instancia del cliente, compartida por HU-1, HU-2, HU-3 y HU-4.
// Si ya tienes tu propio lib/prisma.js de HU-1, déjalo: solo tiene que exportar `prisma`.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
export const prisma = new PrismaClient({ adapter });
