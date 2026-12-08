const express = require('express');
const { pool } = require('../config/db');

const router = express.Router();

/**
 * GET /api/metricas
 * Filtros opcionales: id_servidor, fechaInicio (YYYY-MM-DD), fechaFin (YYYY-MM-DD), limit (máx 1000).
 */
router.get('/', async (req, res, next) => {
  try {
    const { id_servidor, fechaInicio, fechaFin } = req.query;
    const limit = Math.min(1000, Math.max(1, Number.parseInt(req.query.limit || '200', 10) || 200));

    const where = [];
    const params = [];

    if (id_servidor) {
      where.push('m.id_servidor = ?');
      params.push(Number.parseInt(id_servidor, 10));
    }
    if (fechaInicio) {
      where.push('m.fecha_registro >= ?');
      params.push(`${fechaInicio} 00:00:00`);
    }
    if (fechaFin) {
      where.push('m.fecha_registro <= ?');
      params.push(`${fechaFin} 23:59:59`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `SELECT
         m.id_metrica,
         m.id_servidor,
         s.nombre AS servidor_nombre,
         s.tipo_nodo,
         m.uso_cpu,
         m.uso_ram,
         m.espacio_disco_libre,
         m.uptime,
         m.fecha_registro
       FROM metrica m
       INNER JOIN servidor s ON s.id_servidor = m.id_servidor
       ${whereSql}
       ORDER BY m.fecha_registro DESC, m.id_metrica DESC
       LIMIT ${limit}`,
      params
    );

    return res.json(
      rows.map((r) => ({
        ...r,
        uptime: Boolean(r.uptime),
      }))
    );
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
