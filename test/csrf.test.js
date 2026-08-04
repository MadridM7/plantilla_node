import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/app.js";

describe("CSRF (double-submit cookie)", () => {
  it("POST /csrf-demo sin token responde 403", async () => {
    const res = await request(app).post("/csrf-demo").send({});

    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/CSRF/);
  });

  it("GET /csrf-token + POST /csrf-demo con el token completa el flujo", async () => {
    const agent = request.agent(app);

    const tokenRes = await agent.get("/csrf-token");
    expect(tokenRes.status).toBe(200);
    expect(typeof tokenRes.body.csrfToken).toBe("string");

    // El agent ya reenvía la cookie httpOnly sola; el header hay que
    // mandarlo a mano, tal como hace apiClient.js del lado del front.
    const postRes = await agent
      .post("/csrf-demo")
      .set("X-CSRF-Token", tokenRes.body.csrfToken)
      .send({});

    expect(postRes.status).toBe(200);
    expect(postRes.body.message).toMatch(/aceptada/);
  });
});
