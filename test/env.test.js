import { describe, it, expect, vi, beforeEach } from "vitest";

const BASE_ENV = { ...process.env };

function setEnv(overrides) {
  process.env = { ...BASE_ENV, ...overrides };
}

describe("config/env.js", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("con el .env de desarrollo, carga sin cortar el proceso", async () => {
    setEnv({ NODE_ENV: "development" });

    const { default: config } = await import("../src/config/env.js");

    expect(config.env).toBe("development");
    expect(config.port).toBeGreaterThan(0);
    expect(config.csrfSecret).toBeTruthy();
  });

  it("en producción sin CSRF_SECRET real ni DB_PASSWORD, corta el proceso con exit(1)", async () => {
    setEnv({
      NODE_ENV: "production",
      CORS_ORIGIN: "https://ejemplo.com",
      CSRF_SECRET: "dev_csrf_secret_change_me_in_production",
      DB_PASSWORD: "",
    });

    const exitSpy = vi.spyOn(process, "exit").mockImplementation((code) => {
      throw new Error(`process.exit(${code})`);
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    // env.js valida y llama process.exit(1) en el top-level del módulo: el
    // mock de arriba convierte eso en una excepción para poder capturarla
    // acá, en vez de matar de verdad el proceso de test.
    await expect(import("../src/config/env.js")).rejects.toThrow("process.exit(1)");

    const loggedLines = errorSpy.mock.calls.flat().join("\n");
    expect(loggedLines).toMatch(/CSRF_SECRET/);
    expect(loggedLines).toMatch(/DB_PASSWORD/);

    exitSpy.mockRestore();
    errorSpy.mockRestore();
  });
});
