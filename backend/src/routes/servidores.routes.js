const express = require('express');
const { pool } = require('../config/db');
const { authorizeRoles } = require('../middlewares/auth.middleware');

const router = express.Router();

/**
 * GET /api/servidores
 * Lista todos los servidores con su última métrica registrada y conteo de incidentes activos.
 */
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT
         s.id_servidor,
         s.nombre,
         s.direccion_ip,
         s.tipo_nodo,
         s.estado_actual,
         m.uso_cpu,
         m.uso_ram,
         m.espacio_disco_libre,
         m.uptime,
         m.fecha_registro AS ultima_metrica,
         (
           SELECT COUNT(*)
           FROM incidente i
           WHERE i.id_servidor = s.id_servidor
             AND i.estado IN ('ABIERTO', 'EN_PROGRESO')
         ) AS incidentes_activos
       FROM servidor s
       LEFT JOIN metrica m ON m.id_metrica = (
         SELECT m2.id_metrica
         FROM metrica m2
         WHERE m2.id_servidor = s.id_servidor
         ORDER BY m2.fecha_registro DESC, m2.id_metrica DESC
         LIMIT 1
       )
       ORDER BY s.id_servidor ASC`
    );

    return res.json(
      rows.map((r) => ({
        ...r,
        uptime: r.uptime !== null ? Boolean(r.uptime) : null,
      }))
    );
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/servidores/:id
 */
router.get('/:id', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Bad Request', message: 'ID de servidor inválido' });
    }

    const [rows] = await pool.execute(
      'SELECT * FROM servidor WHERE id_servidor = ? LIMIT 1',
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Not Found', message: 'Servidor no encontrado' });
    }

    const [ultimasMetricas] = await pool.execute(
      `SELECT * FROM metrica
       WHERE id_servidor = ?
       ORDER BY fecha_registro DESC, id_metrica DESC
       LIMIT 30`,
      [id]
    );

    return res.json({
      ...rows[0],
      metricas_recientes: ultimasMetricas.map((m) => ({
        ...m,
        uptime: Boolean(m.uptime),
      })),
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/servidores (solo ADMIN)
 */
router.post('/', authorizeRoles('ADMIN'), async (req, res, next) => {
  try {
    const nombre = (req.body.nombre || '').trim();
    const direccionIp = (req.body.direccion_ip || '').trim();
    const tipoNodo = (req.body.tipo_nodo || 'APP').trim().toUpperCase();
    const estadoActual = (req.body.estado_actual || 'ACTIVO').trim().toUpperCase();

    if (!nombre || !direccionIp) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'nombre y direccion_ip son obligatorios',
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO servidor (nombre, direccion_ip, tipo_nodo, estado_actual)
       VALUES (?, ?, ?, ?)`,
      [nombre, direccionIp, tipoNodo, estadoActual]
    );

    return res.status(201).json({
      id_servidor: result.insertId,
      nombre,
      direccion_ip: direccionIp,
      tipo_nodo: tipoNodo,
      estado_actual: estadoActual,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        error: 'Conflict',
        message: 'Ya existe un servidor con esa direccion_ip',
      });
    }
    return next(err);
  }
});

/**
 * PUT /api/servidores/:id (solo ADMIN)
 */
router.put('/:id', authorizeRoles('ADMIN'), async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Bad Request', message: 'ID de servidor inválido' });
    }

    const [existing] = await pool.execute(
      'SELECT * FROM servidor WHERE id_servidor = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Not Found', message: 'Servidor no encontrado' });
    }

    const current = existing[0];
    const nombre = (req.body.nombre || current.nombre).trim();
    const direccionIp = (req.body.direccion_ip || current.direccion_ip).trim();
    const tipoNodo = (req.body.tipo_nodo || current.tipo_nodo).trim().toUpperCase();
    const estadoActual = (req.body.estado_actual || current.estado_actual).trim().toUpperCase();

    await pool.execute(
      `UPDATE servidor
       SET nombre = ?, direccion_ip = ?, tipo_nodo = ?, estado_actual = ?
       WHERE id_servidor = ?`,
      [nombre, direccionIp, tipoNodo, estadoActual, id]
    );

    return res.json({
      id_servidor: id,
      nombre,
      direccion_ip: direccionIp,
      tipo_nodo: tipoNodo,
      estado_actual: estadoActual,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        error: 'Conflict',
        message: 'Ya existe otro servidor con esa direccion_ip',
      });
    }
    return next(err);
  }
});

module.exports = router;
