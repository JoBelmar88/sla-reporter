const express = require('express');
const { pool } = require('../config/db');
const { authorizeRoles } = require('../middlewares/auth.middleware');
const { checkPrometheusHealth } = require('../services/prometheus.service');
const { checkDatabaseStorage, runRetentionCleanup } = require('../jobs/retention.job');
const { runTelemetryCycle } = require('../jobs/telemetry.job');

const router = express.Router();

/**
 * GET /api/sistema/salud (RNF-04 / RNF-05)
 */
router.get('/salud', async (req, res, next) => {
  try {
    const [prometheus, almacenamiento] = await Promise.all([
      checkPrometheusHealth(),
      checkDatabaseStorage(),
    ]);

    return res.json({
      backend: { ok: true, uptime_segundos: Math.round(process.uptime()) },
      prometheus,
      almacenamiento_mysql: almacenamiento,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/sistema/auditoria (RNF-04)
 * Muestra las trazas técnicas registradas ante errores de red o alertas de capacidad.
 */
router.get('/auditoria', async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number.parseInt(req.query.limit || '50', 10) || 50));
    const [rows] = await pool.query(
      `SELECT id_auditoria, origen, nivel, codigo_error, mensaje, fecha_evento
       FROM auditoria_sistema
       ORDER BY fecha_evento DESC, id_auditoria DESC
       LIMIT ${limit}`
    );
    return res.json(rows);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/sistema/recolectar (ADMIN, OPERADOR)
 * Permite disparar manualmente un ciclo de extracción desde Prometheus (útil en QA/Postman).
 */
router.post('/recolectar', authorizeRoles('ADMIN', 'OPERADOR'), async (req, res, next) => {
  try {
    await runTelemetryCycle();
    return res.json({ message: 'Ciclo de recolección de telemetría ejecutado' });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/sistema/depurar (RNF-05 - solo ADMIN)
 * Ejecuta manualmente la verificación de capacidad y limpieza de métricas antiguas.
 */
router.post('/depurar', authorizeRoles('ADMIN'), async (req, res, next) => {
  try {
    const result = await runRetentionCleanup();
    return res.json({ message: 'Proceso de retención ejecutado', result });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
