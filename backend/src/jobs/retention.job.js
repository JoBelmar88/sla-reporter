const cron = require('node-cron');
const { pool, logAudit } = require('../config/db');
const config = require('../config/env');

/**
 * Consulta el tamaño actual de la base de datos MySQL y verifica umbral preventivo (85% - RNF-05).
 */
async function checkDatabaseStorage() {
  const [rows] = await pool.execute(
    `SELECT
       ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS size_mb,
       COUNT(*) AS total_tablas
     FROM information_schema.tables
     WHERE table_schema = ?`,
    [config.db.database]
  );

  const sizeMb = Number(rows[0]?.size_mb || 0);
  const maxMb = config.retention.maxDbSizeMb;
  const usagePercent = Number(((sizeMb / maxMb) * 100).toFixed(2));
  const alertTriggered = usagePercent >= config.retention.diskWarnPercent;

  if (alertTriggered) {
    const msg = `Capacidad de BD MySQL en ${usagePercent}% (${sizeMb} MB / ${maxMb} MB). Umbral preventivo: ${config.retention.diskWarnPercent}%.`;
    console.warn(`[RETENTION] ${msg}`);
    await logAudit('RETENTION_JOB', 'WARN', 'DB_CAPACITY_WARNING', msg);
  }

  return {
    database: config.db.database,
    size_mb: sizeMb,
    max_mb: maxMb,
    usage_percent: usagePercent,
    warn_threshold_percent: config.retention.diskWarnPercent,
    alert_triggered: alertTriggered,
  };
}

/**
 * Depura métricas históricas más antiguas que METRIC_RETENTION_DAYS (Riesgo R3 / RNF-05).
 */
async function runRetentionCleanup() {
  try {
    const storage = await checkDatabaseStorage();
    const cutoff = new Date(
      Date.now() - config.retention.metricRetentionDays * 24 * 3600 * 1000
    )
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');

    const [result] = await pool.execute(
      `DELETE FROM metrica
       WHERE fecha_registro < ?`,
      [cutoff]
    );

    if (result.affectedRows > 0) {
      const msg = `Depuración automática completada: ${result.affectedRows} registros antiguos eliminados (> ${config.retention.metricRetentionDays} días).`;
      console.log(`[RETENTION] ${msg}`);
      await logAudit('RETENTION_JOB', 'INFO', 'METRICS_PRUNED', msg);
    }

    return {
      deleted_rows: result.affectedRows,
      storage,
    };
  } catch (err) {
    console.error('[RETENTION] Error en tarea de retención:', err.message);
    await logAudit('RETENTION_JOB', 'ERROR', 'RETENTION_FAILED', err.message);
    return null;
  }
}

function startRetentionJob() {
  console.log(
    `[RETENTION] CronJob diario de capacidad/depuración programado (retención: ${config.retention.metricRetentionDays} días, alerta: ${config.retention.diskWarnPercent}%).`
  );
  // Todos los días a las 03:00 UTC
  return cron.schedule('0 3 * * *', runRetentionCleanup);
}

module.exports = {
  checkDatabaseStorage,
  runRetentionCleanup,
  startRetentionJob,
};
