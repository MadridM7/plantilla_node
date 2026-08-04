const sql = require("mssql");
const config = require("./env");
const logger = require("../utils/logger");

const dbConfig = {
  server: config.db.server,
  port: config.db.port,
  database: config.db.database,
  user: config.db.user,
  password: config.db.password,
  options: {
    encrypt: config.db.encrypt,
    trustServerCertificate: config.db.trustServerCertificate,
  },
  pool: config.db.pool,
};

// Pool compartido, no una conexión por request: crear una ConnectionPool
// por query agotaría las conexiones disponibles del servidor bajo carga.
// La conexión es perezosa (se abre en el primer query, no al arrancar el
// server) para que el proceso pueda levantar aunque la base de datos no
// esté disponible todavía — igual que el resto de la app, "nada tumba el
// proceso" también aplica acá.
let poolPromise = null;

function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(dbConfig).connect().catch((err) => {
      poolPromise = null; // permite reintentar en la próxima llamada
      logger.error({ err }, "No se pudo conectar a la base de datos");
      throw err;
    });
  }
  return poolPromise;
}

async function closePool() {
  if (!poolPromise) return;
  try {
    const pool = await poolPromise;
    await pool.close();
  } catch {
    // si nunca llegó a conectar no hay nada que cerrar
  } finally {
    poolPromise = null;
  }
}

module.exports = { sql, getPool, closePool };
