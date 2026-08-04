const http = require("http");
const app = require("./app");
const config = require("./config/env");
const logger = require("./utils/logger");
const { closePool } = require("./config/db");

const server = http.createServer(app);

server.listen(config.port, () => {
  logger.info(`plantilla-node escuchando en el puerto ${config.port} (${config.env})`);
});

// Errores fuera del ciclo request/response (promesas sin await en código
// que no pasa por un asyncHandler). Se registran para no perder contexto
// en vez de dejar que Node los ignore en silencio.
process.on("unhandledRejection", (reason) => {
  logger.error({ err: reason }, "unhandledRejection");
});

// Un uncaughtException deja el proceso en estado potencialmente
// inconsistente: se registra y se cierra de forma controlada (dejando
// terminar las conexiones en curso) en vez de morir abruptamente o, peor,
// seguir corriendo como si nada.
process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "uncaughtException: cerrando de forma controlada");
  server.close(() => process.exit(1));
  setTimeout(() => process.exit(1), 5000).unref();
});

function shutdown(signal) {
  logger.info(`${signal} recibido, cerrando servidor...`);
  server.close(async () => {
    await closePool();
    logger.info("Servidor cerrado correctamente");
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

module.exports = server;
