const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");

exports.getRoot = asyncHandler(async (req, res) => {
  res.send("Hello from plantilla-node");
});

exports.getHealth = asyncHandler(async (req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

// Ruta de ejemplo: demuestra que un error lanzado dentro de un controlador
// llega al error handler central y responde con JSON en vez de tumbar el
// servidor. Bórrala cuando uses este template para un proyecto real.
exports.throwDemo = asyncHandler(async () => {
  throw new AppError("Error de demostración: esto es intencional", 400);
});
