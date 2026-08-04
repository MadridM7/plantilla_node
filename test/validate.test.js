import { createRequire } from "node:module";
import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";
import validate from "../src/middlewares/validate.js";
import errorHandler from "../src/middlewares/errorHandler.js";

// validate.js hace require("zod") (CommonJS). Si acá se hiciera
// `import { z } from "zod"` en cambio, Node podría resolver dos copias
// distintas del paquete (CJS vs ESM) — mismo bug de fondo que "instanceof
// contra la clase equivocada": el ZodError de una copia no es instanceof
// de la otra. createRequire fuerza la misma resolución que usa validate.js.
const require = createRequire(import.meta.url);
const { z } = require("zod");

// App mínima y aislada: prueba el middleware en sí, no un endpoint real
// (los reales como /db-echo dependen de una base de datos disponible, que
// no hace falta para verificar la capa de validación).
function buildTestApp() {
  const app = express();
  app.use(express.json());

  const querySchema = z.object({
    value: z.string().trim().min(1, "es obligatorio").max(200, "máximo 200 caracteres"),
  });

  app.get("/echo", validate(querySchema, "query"), (req, res) => {
    res.json({ received: req.validated.query.value });
  });

  app.use(errorHandler);
  return app;
}

describe("middleware validate()", () => {
  const app = buildTestApp();

  it("con el parámetro vacío responde 400 con el detalle del campo", async () => {
    // string vacío (no ausente): así se ejerce el mensaje custom de
    // .min(1, "es obligatorio") en vez del "Required" genérico de zod
    // para una key que directamente no llegó en el query.
    const res = await request(app).get("/echo").query({ value: "" });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/inválidos/);
    expect(res.body.error.details).toEqual([{ field: "value", message: "es obligatorio" }]);
  });

  it("con un valor válido deja el resultado parseado en req.validated, no en req.query", async () => {
    const res = await request(app).get("/echo").query({ value: "  hola  " });

    expect(res.status).toBe(200);
    // El schema hace .trim(): confirma que lo que llega al controlador es
    // el valor ya parseado por zod, no el req.query crudo.
    expect(res.body.received).toBe("hola");
  });
});
