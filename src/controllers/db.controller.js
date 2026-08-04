const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const { sql, getPool } = require("../config/db");

// Demuestra conectividad real: SELECT sin input de usuario, así que no
// hace falta parametrizar nada acá. Si la base de datos no está
// disponible, se traduce a un 503 operacional en vez de tumbar el
// proceso o devolver un 500 genérico con stack trace.
exports.getDbHealth = asyncHandler(async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query("SELECT GETDATE() AS serverTime, @@VERSION AS version");
    res.json({ db: "ok", ...result.recordset[0] });
  } catch (err) {
    throw new AppError("Base de datos no disponible", 503, { cause: err.message });
  }
});

// Ejemplo de query parametrizada: SIEMPRE usa .input(), nunca templates
// literales para meter valores del cliente en el SQL (eso es una
// inyección SQL esperando a pasar). Bórrala cuando uses este template
// para un proyecto real; queda como referencia del patrón a seguir.
// req.validated.query.value ya pasó por echoQuerySchema (ver db.routes.js):
// existe, es string y tiene como máximo 200 caracteres, así que el
// controlador no necesita validar nada de nuevo.
exports.getEcho = asyncHandler(async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("value", sql.NVarChar, req.validated.query.value)
      .query("SELECT @value AS value");
    res.json(result.recordset[0]);
  } catch (err) {
    // Simplificación deliberada para el ejemplo: cualquier falla de query
    // (no solo de conexión) se reporta como "no disponible". En un
    // endpoint real, distingue errores de conexión (retrata como 503) de
    // errores de tu propia query (déjalos caer al error handler genérico
    // como un bug real, con stack en desarrollo).
    throw new AppError("Base de datos no disponible", 503, { cause: err.message });
  }
});
