const { ZodError } = require("zod");
const AppError = require("../utils/AppError");

// Valida req.body/query/params contra un schema zod. El resultado parseado
// (con las coerciones/defaults del schema ya aplicados) queda en
// req.validated[source] en vez de sobrescribir req[source] directamente:
// req.query es un getter sin setter en Express 4, así que reasignarlo se
// ignora en silencio.
module.exports = function validate(schema, source = "body") {
  return function validateMiddleware(req, res, next) {
    try {
      req.validated = { ...req.validated, [source]: schema.parse(req[source]) };
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const details = err.issues.map((issue) => ({
          field: issue.path.join(".") || source,
          message: issue.message,
        }));
        return next(new AppError("Datos de entrada inválidos", 400, details));
      }
      next(err);
    }
  };
};
