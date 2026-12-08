const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const config = require('./env');

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true,
  timezone: 'Z',
  allowPublicKeyRetrieval: true,
});

/**
 * Registra un evento en la tabla de auditoría interna (RNF-04 / RNF-05).
 */
async function logAudit(origen, nivel, codigoError, mensaje) {
  try {
    await pool.execute(
      `INSERT INTO auditoria_sistema (origen, nivel, codigo_error, mensaje)
       VALUES (?, ?, ?, ?)`,
      [origen, nivel, codigoError || null, String(mensaje).slice(0, 2000)]
    );
  } catch (err) {
    console.error('[DB][AUDIT] No se pudo persistir log de auditoría:', err.message);
  }
}

/**
 * Espera a que MySQL acepte conexiones, asegura la tabla de auditoría
 * y garantiza que el usuario administrador inicial tenga un hash bcrypt válido.
 */
async function initDatabase(maxRetries = 10, retryDelayMs = 3000) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      const connection = await pool.getConnection();
      await connection.ping();
      connection.release();
      console.log(`[DB] Conectado a MySQL (${config.db.host}:${config.db.port}/${config.db.database})`);
      break;
    } catch (err) {
      lastError = err;
      console.warn(`[DB] Intento ${attempt}/${maxRetries} fallido: ${err.message}`);
      if (attempt === maxRetries) {
        throw lastError;
      }
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
  }

  // Asegura la tabla de auditoría interna incluso sobre volúmenes MySQL existentes
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS auditoria_sistema (
      id_auditoria BIGINT NOT NULL AUTO_INCREMENT,
      origen VARCHAR(50) NOT NULL,
      nivel VARCHAR(20) NOT NULL DEFAULT 'ERROR',
      codigo_error VARCHAR(60) NULL,
      mensaje TEXT NOT NULL,
      fecha_evento DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id_auditoria),
      INDEX idx_auditoria_origen_fecha (origen, fecha_evento),
      INDEX idx_auditoria_nivel (nivel)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Garantiza hash bcrypt válido para el usuario administrador por defecto
  const [rows] = await pool.execute(
    'SELECT id_usuario, password_hash FROM usuario WHERE email = ? LIMIT 1',
    [config.defaultAdmin.email]
  );

  if (rows.length === 0) {
    const hash = await bcrypt.hash(config.defaultAdmin.password, 10);
    await pool.execute(
      `INSERT INTO usuario (nombre, email, password_hash, rol)
       VALUES (?, ?, ?, 'ADMIN')`,
      [config.defaultAdmin.nombre, config.defaultAdmin.email, hash]
    );
    console.log(`[DB] Usuario administrador creado: ${config.defaultAdmin.email}`);
  } else if (!rows[0].password_hash || !rows[0].password_hash.startsWith('$2')) {
    const hash = await bcrypt.hash(config.defaultAdmin.password, 10);
    await pool.execute(
      'UPDATE usuario SET password_hash = ? WHERE id_usuario = ?',
      [hash, rows[0].id_usuario]
    );
    console.log(`[DB] Hash bcrypt actualizado para usuario inicial: ${config.defaultAdmin.email}`);
  }
}

module.exports = {
  pool,
  initDatabase,
  logAudit,
};
