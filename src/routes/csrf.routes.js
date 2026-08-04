const { Router } = require("express");
const asyncHandler = require("../utils/asyncHandler");
const { generateCsrfToken, csrfProtection } = require("../middlewares/csrf");

const router = Router();

// El cliente pide un token antes de cualquier POST/PUT/PATCH/DELETE: esto
// pone la cookie httpOnly y devuelve el valor que hay que mandar en el
// header X-CSRF-Token en esa siguiente petición.
router.get(
  "/csrf-token",
  asyncHandler(async (req, res) => {
    const csrfToken = generateCsrfToken(req, res);
    res.json({ csrfToken });
  })
);

// Ruta de ejemplo protegida: demuestra el flujo completo. Bórrala cuando
// uses este template para un proyecto real y aplica csrfProtection a tus
// propias rutas de escritura (POST/PUT/PATCH/DELETE).
router.post(
  "/csrf-demo",
  csrfProtection,
  asyncHandler(async (req, res) => {
    res.json({ message: "Token CSRF válido, petición aceptada" });
  })
);

module.exports = router;
