const { Router } = require("express");
const { z } = require("zod");
const validate = require("../middlewares/validate");
const { getDbHealth, getEcho } = require("../controllers/db.controller");

const router = Router();

// Referencia del patrón de validación: cualquier endpoint que reciba datos
// del cliente debería empezar por un schema como este, en vez de confiar en
// que el valor va a tener la forma esperada.
const echoQuerySchema = z.object({
  value: z.string().trim().min(1, "es obligatorio").max(200, "máximo 200 caracteres"),
});

router.get("/db-health", getDbHealth);
router.get("/db-echo", validate(echoQuerySchema, "query"), getEcho);

module.exports = router;
