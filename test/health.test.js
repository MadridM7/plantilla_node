import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/app.js";

describe("GET /health", () => {
  it("responde 200 con status ok", async () => {
    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(typeof res.body.uptime).toBe("number");
  });
});

describe("GET /error-demo", () => {
  it("un error lanzado en el controlador llega al errorHandler como JSON, no tumba el proceso", async () => {
    const res = await request(app).get("/error-demo");

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/demostración/);
  });
});

describe("ruta inexistente", () => {
  it("responde 404 vía notFoundHandler", async () => {
    const res = await request(app).get("/esto-no-existe");

    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/Ruta no encontrada/);
  });
});
