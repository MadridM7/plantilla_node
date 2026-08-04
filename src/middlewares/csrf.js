const { doubleCsrf } = require("csrf-csrf");
const config = require("../config/env");
const AppError = require("../utils/AppError");

// Patrón "double submit cookie": el servidor pone un token en una cookie
// httpOnly y el cliente debe reenviarlo en el header X-CSRF-Token. Un sitio
// atacante puede hacer que el navegador mande la cookie automáticamente,
// pero no puede leerla para copiarla al header (same-origin policy), así
// que una petición sin el header correcto se rechaza.
// La librería exporta generateToken(); lo renombramos al importar para que
// el resto del código tenga un nombre más explícito.
const {
  generateToken: generateCsrfToken,
  doubleCsrfProtection,
  invalidCsrfTokenError,
} = doubleCsrf({
  getSecret: () => config.csrfSecret,
  cookieName: "csrf_token",
  cookieOptions: {
    httpOnly: true,
    sameSite: "strict",
    secure: config.env === "production",
    path: "/",
  },
  getTokenFromRequest: (req) => req.headers["x-csrf-token"],
});

// Traduce el error interno de csrf-csrf a nuestro AppError para que el
// error handler central lo reporte igual que cualquier otro error
// operacional (403 con mensaje claro, sin tratarlo como bug del servidor).
function csrfProtection(req, res, next) {
  doubleCsrfProtection(req, res, (err) => {
    if (!err) return next();
    if (err === invalidCsrfTokenError || /csrf/i.test(err.message || "")) {
      return next(new AppError("Token CSRF inválido o ausente", 403));
    }
    next(err);
  });
}

module.exports = { generateCsrfToken, csrfProtection };
