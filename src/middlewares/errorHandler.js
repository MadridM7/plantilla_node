const config = require("../config/env");
const logger = require("../utils/logger");
const AppError = require("../utils/AppError");

// Middleware de error central: SIEMPRE va último y con 4 argumentos (así
// Express lo reconoce como error handler). Ningún error lanzado dentro de
// un asyncHandler o un controlador síncrono debería poder tumbar el
// proceso: todos terminan aquí.
// eslint-disable-next-line no-unused-vars
module.exports = function errorHandler(err, req, res, next) {
  const isOperational = err instanceof AppError && err.isOperational;
  const statusCode = err.statusCode || 500;

  logger.error(
    { err, statusCode, path: req.originalUrl, operational: isOperational },
    err.message
  );

  const exposeMessage = isOperational || config.env !== "production";

  res.status(statusCode).json({
    error: {
      message: exposeMessage ? err.message : "Error interno del servidor",
      ...(err.details ? { details: err.details } : {}),
      ...(config.env !== "production" && !isOperational ? { stack: err.stack } : {}),
    },
  });
};
