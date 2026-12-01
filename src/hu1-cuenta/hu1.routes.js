// ============================================================================
// HISTORIA 1 — Cuenta y acceso (login, registro de usuario y de local, perfil, recuperar contraseña)
// Rutas: /login · /registrarUsuario · /registrarLocal · /usuarios/:id · /usuarios/password/actualizar
//        /validar/correo · /recuperarPassword · (de prueba: POST /usuarios, GET /usuarios/probando/:id, POST /locales)
// ============================================================================
import { Router } from "express";
import { prisma } from "../../lib/prisma.js";

const router = Router();

//para probar
router.post("/usuarios", async (req, res) => {
  const correo = req.body.correo;

  if (!correo) {
    return res.status(400).json({ error: "El correo es obligatorio" });
  }

  try {
    const usuario = await prisma.usuarios.findUnique({
      where: { correo },
      select: {
        id: true,
        nombres: true,
        apellidos: true,
        correo: true,
        telefono: true,
        contrasena: true
      },
    });

    if (!usuario) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }

    return res.status(200).json(usuario);
  } catch (error) {
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

router.get("/usuarios/probando/:id", async (req, res) => {
  const id = Number(req.params.id);

  if (!id) {
    return res.status(400).json({ error: "qq" });
  }

  try {
    const usuario = await prisma.usuarios.findUnique({
      where: { id },
      select: {
        id: true,
        nombres: true,
        apellidos: true,
        correo: true,
        telefono: true,
        contrasena: true
      },
    });

    if (!usuario) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }

    return res.status(200).json(usuario);
  } catch (error) {
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

//pantalla iniciar sesion
router.post("/login", async (req, res) => {
  const correo = req.body.correo;
  const contrasena = req.body.contrasena;

  if (typeof correo !== "string" || typeof contrasena !== "string") {
    return res
      .status(400)
      .json({ error: "Correo y contrasena deben ser texto" });
  }

  const correoLimpio = correo.trim().toLowerCase();

  if (!correoLimpio || !contrasena) {
    return res
      .status(400)
      .json({ error: "El correo y la contrasena son obligatorios" });
  }
  const dominio = "@aloe.ulima.edu.pe";

  if (!correoLimpio.endsWith(dominio) || correoLimpio.length <= dominio.length) {
    return res.status(400).json({ error: "Correo inválido" });
  }

  try {

    const usuario = await prisma.usuarios.findUnique({
      where: { correo: correoLimpio },
    });

    if (usuario) {
      if (usuario.contrasena !== contrasena) {
        return res.status(401).json({ error: "Credenciales inválidas" });
      }

      return res.status(200).json({
        mensaje: "Inicio de sesión exitoso",
        tipoCuenta: "usuario",
        cuenta: {
          id: usuario.id,
          nombres: usuario.nombres,
          apellidos: usuario.apellidos,
          correo: usuario.correo,
          telefono: usuario.telefono,
        },
      });
    }


    const local = await prisma.locales.findUnique({
      where: { correo: correoLimpio },
    });

    if (local) {
      if (local.contrasena !== contrasena) {
        return res.status(401).json({ error: "Credenciales inválidas" });
      }

      return res.status(200).json({
        mensaje: "Inicio de sesión exitoso",
        tipoCuenta: "local",
        cuenta: {
          id: local.id,
          nombre: local.nombre,
          ruc: local.ruc,
          sede: local.sede,
          ubicacion: local.ubicacion,
          correo: local.correo,
          telefono: local.telefono,
        },
      });
    }


    return res.status(401).json({ error: "Credenciales inválidas" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

//pantalla crear cuenta
router.post("/registrarUsuario", async (req, res) => {
  const { nombres, apellidos, correo, telefono, contrasena } = req.body ?? {};

  if (
    typeof nombres !== "string" ||
    typeof apellidos !== "string" ||
    typeof correo !== "string" ||
    typeof telefono !== "string" ||
    typeof contrasena !== "string"
  ) {
    return res.status(400).json({
      error: "Todos los campos son obligatorios y deben ser texto",
    });
  }

  const nombresLimpios = nombres.trim();
  const apellidosLimpios = apellidos.trim();
  const correoLimpio = correo.trim().toLowerCase();
  const telefonoLimpio = telefono.trim();
  const dominioPermitido = "@aloe.ulima.edu.pe";


  if (!nombresLimpios || !apellidosLimpios || !correoLimpio || !telefonoLimpio || !dominioPermitido) {
    return res.status(400).json({
      error: "Faltan campos obligatorios",
    });
  }


  if (
    !correoLimpio.endsWith(dominioPermitido) ||
    correoLimpio.length <= dominioPermitido.length ||
    correoLimpio.includes(" ")
  ) {
    return res.status(400).json({
      error: `El correo debe terminar en ${dominioPermitido}`,
    });
  }


  if (!/^\d{9}$/.test(telefonoLimpio)) {
    return res.status(400).json({
      error: "El teléfono debe tener exactamente 9 dígitos",
    });
  }


  const tieneLongitud = contrasena.length >= 8;
  const tieneMayuscula = /[A-Z]/.test(contrasena);
  const tieneNumero = /\d/.test(contrasena);

  if (!tieneLongitud || !tieneMayuscula || !tieneNumero) {
    return res.status(400).json({
      error:
        "La contrasena debe tener al menos 8 caracteres, una mayúscula y un número",
    });
  }

  try {
    const localExistente = await prisma.locales.findUnique({
      where: { correo: correoLimpio },
      select: { id: true },
    });

    if (localExistente) {
      return res.status(409).json({
        error: "Ese correo ya está registrado",
      });
    }

    const nuevoUsuario = await prisma.usuarios.create({
      data: {
        nombres: nombresLimpios,
        apellidos: apellidosLimpios,
        correo: correoLimpio,
        telefono: telefonoLimpio,
        contrasena, 
      },
      select: {
        id: true,
        nombres: true,
        apellidos: true,
        correo: true,
        telefono: true,
      },
    });

    return res.status(201).json({
      mensaje: "Usuario registrado correctamente",
      usuario: nuevoUsuario,
    });
  } catch (error) {
    return res.status(500).json({ error: "Error interno del servidor" });
  }


});

//pantalla crear local
router.post("/registrarLocal", async (req, res) => {
  const { nombre, ruc, sede, ubicacion, correo, telefono, contrasena } =
    req.body ?? {};


  if (
    typeof nombre !== "string" ||
    typeof ruc !== "string" ||
    typeof sede !== "string" ||
    typeof ubicacion !== "string" ||
    typeof correo !== "string" ||
    typeof telefono !== "string" ||
    typeof contrasena !== "string"
  ) {
    return res.status(400).json({
      error: "Todos los campos son obligatorios y deben ser texto",
    });
  }

  const nombreLimpio = nombre.trim();
  const rucLimpio = ruc.trim();
  const sedeLimpia = sede.trim().toLowerCase();
  const ubicacionLimpia = ubicacion.trim();
  const correoLimpio = correo.trim().toLowerCase();
  const telefonoLimpio = telefono.trim();
  const dominioPermitido = "@aloe.ulima.edu.pe";
  const sedesPermitidas = ["monterrico", "surco"];


  if (!nombreLimpio || !ubicacionLimpia || !rucLimpio || !sedeLimpia || !correoLimpio || !telefonoLimpio) {
    return res.status(400).json({
      error: "Faltan campos obligatorios",
    });
  }


  if (rucLimpio.length !== 11 || !/^\d{11}$/.test(rucLimpio)) {
    return res.status(400).json({
      error: "El ruc debe tener exactamente 11 dígitos numéricos",
    });
  }


  if (!sedesPermitidas.includes(sedeLimpia)) {
    return res.status(400).json({
      error: "La sede debe ser 'monterrico' o 'surco'",
    });
  }


  if (
    !correoLimpio.endsWith(dominioPermitido) ||
    correoLimpio.length <= dominioPermitido.length ||
    correoLimpio.includes(" ")
  ) {
    return res.status(400).json({
      error: `El correo debe terminar en ${dominioPermitido}`,
    });
  }


  if (!/^\d{9}$/.test(telefonoLimpio)) {
    return res.status(400).json({
      error: "El teléfono debe tener exactamente 9 dígitos",
    });
  }


  const tieneLongitud = contrasena.length >= 8;
  const tieneMayuscula = /[A-Z]/.test(contrasena);
  const tieneNumero = /\d/.test(contrasena);

  if (!tieneLongitud || !tieneMayuscula || !tieneNumero) {
    return res.status(400).json({
      error:
        "La contrasena debe tener al menos 8 caracteres, una mayúscula y un número",
    });
  }

  try {

    const usuarioExistente = await prisma.usuarios.findUnique({
      where: { correo: correoLimpio },
      select: { id: true },
    });

    if (usuarioExistente) {
      return res.status(409).json({
        error: "Ese correo ya está registrado",
      });
    }

    const nuevoLocal = await prisma.locales.create({
      data: {
        nombre: nombreLimpio,
        ruc: rucLimpio,
        sede: sedeLimpia,
        ubicacion: ubicacionLimpia,
        correo: correoLimpio,
        telefono: telefonoLimpio,
        contrasena, // Aquí irá el hash con bcrypt cuando actives el cifrado
      },
      select: {
        id: true,
        nombre: true,
        ruc: true,
        sede: true,
        ubicacion: true,
        correo: true,
        telefono: true,
      },
    });

    return res.status(201).json({
      mensaje: "Local registrado correctamente",
      local: nuevoLocal,
    });
  } catch (error) {
    console.error("Error al registrar local:", error);
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

//para probar
router.post("/locales", async (req, res) => {
  const correo = req.body.correo;

  if (!correo) {
    return res.status(400).json({ error: "El correo es obligatorio" });
  }

  try {
    const local = await prisma.locales.findUnique({
      where: { correo },
      select: {
        id: true,
        nombre: true,
        ruc: true,
        correo: true,
        telefono: true,
        ubicacion: true,
        contrasena: true

      },
    });

    if (!local) {
      return res.status(404).json({ error: "Local no encontrado" });
    }

    return res.status(200).json(local);
  } catch (error) {
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});


//actualizar perfil usuario
router.put("/usuarios/:id", async (req, res) => {
  const idNumero = Number(req.params.id);
  const { nombres, apellidos, telefono } = req.body ?? {};

  
  if (!Number.isInteger(idNumero) || idNumero <= 0) {
    return res.status(400).json({ error: "ID de usuario inválido" });
  }

  
  if (
    typeof nombres !== "string" ||
    typeof apellidos !== "string" ||
    typeof telefono !== "string"
  ) {
    return res.status(400).json({
      error: "Nombres, apellidos y teléfono son obligatorios y deben ser texto",
    });
  }

  const nombresLimpios = nombres.trim();
  const apellidosLimpios = apellidos.trim();
  const telefonoLimpio = telefono.trim();

  
  if (!nombresLimpios || !apellidosLimpios) {
    return res.status(400).json({
      error: "Nombres y apellidos no pueden estar vacíos",
    });
  }

  
  if (!/^\d{9}$/.test(telefonoLimpio)) {
    return res.status(400).json({
      error: "El teléfono debe tener exactamente 9 dígitos",
    });
  }

  try {
    const usuarioActualizado = await prisma.usuarios.update({
      where: { id: idNumero },
      data: {
        nombres: nombresLimpios,
        apellidos: apellidosLimpios,
        telefono: telefonoLimpio,
      },
      select: {
        id: true,
        nombres: true,
        apellidos: true,
        correo: true,
        telefono: true,
      },
    });

    return res.status(200).json({
      mensaje: "Perfil actualizado correctamente",
      usuario: usuarioActualizado,
    });

  } catch (error) {
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

//actualizar contraseña desde perfil de usuairo
router.put("/usuarios/password/actualizar", async (req, res) => {
  const { contrasena, correo, contrasenaActual } = req.body ?? {};

  if (typeof correo !== "string" || !correo.trim()) {
    return res.status(400).json({ error: "El correo es obligatorio" });
  }

  if (typeof contrasenaActual !== "string" || !contrasenaActual) {
    return res.status(400).json({
      error: "La contraseña actual es obligatoria",
    });
  }

  if (typeof contrasenaActual !== "string" || !contrasenaActual) {
    return res.status(400).json({
      error: "La contraseña actual es obligatoria",
    });
  }

  const correoLimpio = correo.trim().toLowerCase();



  if (typeof contrasena !== "string" || !contrasena) {
    return res.status(400).json({
      error: "La contraseña es obligatoria y debe ser texto",
    });
  }

  const tieneLongitud = contrasena.length >= 8;
  const tieneMayuscula = /[A-Z]/.test(contrasena);
  const tieneNumero = /\d/.test(contrasena);

  if (!tieneLongitud || !tieneMayuscula || !tieneNumero) {
    return res.status(400).json({
      error:
        "La contraseña debe tener al menos 8 caracteres, una mayúscula y un número",
    });
  }

  try {
    const usuario = await prisma.usuarios.findUnique({ where: { correo:correoLimpio } });
    if (!usuario) {
      return res.status(404).json({ error: "usuario no encontrado" });
    }

    if (usuario.contrasena !== contrasenaActual) {
      return res.status(401).json({ error: "La contraseña actual es incorrecta" });
    }
    if (contrasenaActual === contrasena) {
      return res.status(400).json({
        error: "La nueva contraseña debe ser diferente a la contraseña actual",
      });
    }

    const usuarioActualizado = await prisma.usuarios.update({
      where: { correo:correoLimpio },
      data: {
        contrasena, 
      },
      select: {
        id: true,
        nombres: true,
        apellidos: true,
        correo: true,
        telefono: true,
      },
    });

    return res.status(200).json({
      mensaje: "Contraseña actualizada correctamente",
      usuario: usuarioActualizado,
    });
  } catch (error) {
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

//validar correo
router.post("/validar/correo", async (req, res) => {
  const correo = req.body.correo;

  if (typeof correo !== "string" || !correo.trim()) {
    return res.status(400).json({ error: "El correo es obligatorio y debe ser texto" });
  }

  if (!correo) {
    return res.status(400).json({ error: "El correo es obligatorio" });
  }

  const correoLimpio = correo.trim().toLowerCase();
  const dominio = "@aloe.ulima.edu.pe";

  if (!correoLimpio.endsWith(dominio) || correoLimpio.length <= dominio.length) {
    return res.status(400).json({ error: "Correo inválido" });
  }

  try {
    const usuario = await prisma.usuarios.findUnique({
      where: { correo: correoLimpio },
    });

    if (usuario) {
      return res.status(200).json({
        mensaje: "Correo validado"
      });
    }

    const local = await prisma.locales.findUnique({
      where: { correo: correoLimpio },
    });

    if (local) {
      return res.status(200).json({
        mensaje: "Correo validado"
      });
    }

    return res.status(404).json({ error: "No existe el correo" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

//recuperar contraseña
router.put("/recuperarPassword", async (req,res) =>{
  const { contrasena, correo } = req.body ?? {};

  if (typeof correo !== "string" || !correo.trim()) {
    return res.status(400).json({ error: "El correo es obligatorio" });
  }
  const correoLimpio = correo.trim().toLowerCase();

  if (typeof contrasena !== "string" || !contrasena) {
    return res.status(400).json({
      error: "La contraseña es obligatoria y debe ser texto",
    });
  }

  const tieneLongitud = contrasena.length >= 8;
  const tieneMayuscula = /[A-Z]/.test(contrasena);
  const tieneNumero = /\d/.test(contrasena);

  if (!tieneLongitud || !tieneMayuscula || !tieneNumero) {
    return res.status(400).json({
      error:
        "La contraseña debe tener al menos 8 caracteres, una mayúscula y un número",
    });
  }

  try {
    const usuario = await prisma.usuarios.findUnique({ where: { correo:correoLimpio } });
    if (usuario) {
      const usuarioActualizado = await prisma.usuarios.update({
      where: { correo:correoLimpio },
      data: {
        contrasena,
      },
      select: {
        id: true,
        nombres: true,
        apellidos: true,
        correo: true,
        telefono: true,
      },
    });
     return res.status(200).json({
      mensaje: "Contraseña actualizada correctamente",
      usuario: usuarioActualizado,
    });
    }

    const local = await prisma.locales.findUnique({ where: { correo:correoLimpio } });
    if (local) {
      const localActualizado = await prisma.locales.update({
      where: { correo:correoLimpio },
      data: {
        contrasena, 
      },
      select: {
        id: true,
        nombre: true,
        ruc: true,
        sede: true,
        ubicacion: true,
        correo: true,
        telefono: true,
      },
    });
     return res.status(200).json({
      mensaje: "Contraseña actualizada correctamente",
      local: localActualizado,
    });
    }

  } catch (error) {
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

export default router;
