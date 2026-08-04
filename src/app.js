const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const compression = require("compression");
const rateLimit = require("express-rate-limit");

const config = require("./config/env");
const routes = require("./routes");
const requestLogger = require("./middlewares/requestLogger");
const notFoundHandler = require("./middlewares/notFoundHandler");
const errorHandler = require("./middlewares/errorHandler");

const app = express();

app.disable("x-powered-by");
// Detrás de un reverse proxy (nginx/traefik/caddy del laboratorio, o
// cualquier balanceador en producción), sin esto req.ip devuelve la IP del
// proxy en vez de la del cliente real: rompe el rate-limit por IP y el
// registro de peticiones.
app.set("trust proxy", 1);
app.use(helmet());
// credentials:true + origin explícito (no "*") son obligatorios para que el
// navegador pueda enviar/recibir la cookie del token CSRF entre orígenes.
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(requestLogger);
app.use(rateLimit(config.rateLimit));

app.use(routes);

// Deben ir al final y en este orden: primero 404, luego el error handler.
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
