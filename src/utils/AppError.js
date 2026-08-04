// Error "operacional": una condición esperada (validación, 404, etc.) que
// el error handler puede responder al cliente de forma segura, a diferencia
// de un bug de programación cuyo mensaje/stack no debería exponerse.
class AppError extends Error {
  constructor(message, statusCode = 500, details) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.isOperational = true;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
