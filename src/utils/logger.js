const pino = require("pino");
const config = require("../config/env");

module.exports = pino({
  level: config.env === "production" ? "info" : "debug",
});
