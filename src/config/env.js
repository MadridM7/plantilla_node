require("dotenv").config();
const { z } = require("zod");

// Fuente única de verdad para variables de entorno: se validan una sola vez
// al arrancar. Si falta algo obligatorio o un valor no tiene el tipo
// esperado, el proceso se detiene acá con un mensaje claro, en vez de
// arrancar "a medias" y fallar más tarde de forma confusa (ej. un pool de
// DB con un puerto NaN).
const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    CORS_ORIGIN: z.string().min(1).default("*"),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    // Solo sirve como default de desarrollo: en producción SIEMPRE debe venir
    // de una variable de entorno real, o cualquiera puede forjar tokens CSRF.
    CSRF_SECRET: z.string().min(1).default("dev_csrf_secret_change_me_in_production"),

    DB_SERVER: z.string().min(1).default("localhost"),
    DB_PORT: z.coerce.number().int().positive().default(1433),
    DB_NAME: z.string().min(1).default("devdb"),
    DB_USER: z.string().min(1).default("sa"),
    DB_PASSWORD: z.string().default(""),
    // Booleanas "a mano" en vez de z.coerce.boolean(): Boolean("false") da
    // true (cualquier string no vacío es truthy), así que hay que comparar
    // el string explícitamente para respetar "DB_ENCRYPT=false" de verdad.
    DB_ENCRYPT: z
      .string()
      .optional()
      .transform((v) => v === "true"),
    DB_TRUST_SERVER_CERTIFICATE: z
      .string()
      .optional()
      .transform((v) => v !== "false"),
    DB_POOL_MIN: z.coerce.number().int().nonnegative().default(0),
    DB_POOL_MAX: z.coerce.number().int().positive().default(10),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== "production") return;
    if (data.CSRF_SECRET === "dev_csrf_secret_change_me_in_production") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["CSRF_SECRET"],
        message: "obligatorio en producción: no uses el valor de desarrollo por defecto",
      });
    }
    if (!data.DB_PASSWORD) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["DB_PASSWORD"],
        message: "obligatorio en producción",
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // No usa el logger de pino a propósito: logger.js también depende de
  // config.env, y config todavía no es válida en este punto.
  console.error("Configuración de entorno inválida:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

const env = parsed.data;

const config = {
  env: env.NODE_ENV,
  port: env.PORT,
  corsOrigin: env.CORS_ORIGIN,
  rateLimit: {
    windowMs: 15 * 60 * 1000,
    max: env.RATE_LIMIT_MAX,
  },
  csrfSecret: env.CSRF_SECRET,
  db: {
    server: env.DB_SERVER,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    encrypt: env.DB_ENCRYPT,
    trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE,
    pool: {
      min: env.DB_POOL_MIN,
      max: env.DB_POOL_MAX,
    },
  },
};

module.exports = config;
