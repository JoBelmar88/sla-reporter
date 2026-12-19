const express = require('express');
const { pool } = require('../config/db');
const { authorizeRoles } = require('../middlewares/auth.middleware');
const { cerrarIncidente, calcularDuracionMin } = require('../services/incident.service');

const router = express.Router();

/**
 * GET /api/incidentes
 * Filtros opcionales: estado, id_servidor, id_usuario_asignado, tipo_alerta, fechaInicio, fechaFin.
 */
router.get('/', async (req, res, next) => {
  try {
    const {
      estado,
      id_servidor,
      id_usuario_asignado,
      tipo_alerta,
      fechaInicio,
      fechaFin,
    } = req.query;
    const where = [];
    const params = [];

    if (estado) {
      const normalized = estado.toUpperCase();
      if (normalized === 'ACTIVOS') {
        where.push("i.estado IN ('ABIERTO', 'EN_PROGRESO')");
      } else {
        where.push('i.estado = ?');
        params.push(normalized);
      }
    }
    if (id_servidor) {
      where.push('i.id_servidor = ?');
      params.push(Number.parseInt(id_servidor, 10));
    }
    if (id_usuario_asignado !== undefined && id_usuario_asignado !== '') {
      const normalizedUser = String(id_usuario_asignado).trim().toUpperCase();
      if (normalizedUser === 'SIN_ASIGNAR' || normalizedUser === 'NULL') {
        where.push('i.id_usuario_asignado IS NULL');
      } else {
        const parsedUserId = Number.parseInt(normalizedUser, 10);
        if (!Number.isNaN(parsedUserId)) {
          where.push('i.id_usuario_asignado = ?');
          params.push(parsedUserId);
        }
      }
    }
    if (tipo_alerta) {
      where.push('i.tipo_alerta = ?');
      params.push(tipo_alerta.toUpperCase());
    }
    if (fechaInicio) {
      where.push('i.fecha_inicio >= ?');
      params.push(`${fechaInicio} 00:00:00`);
    }
    if (fechaFin) {
      where.push('i.fecha_inicio <= ?');
      params.push(`${fechaFin} 23:59:59`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const [rows] = await pool.execute(
      `SELECT
         i.id_incidente,
         i.id_servidor,
         s.nombre AS servidor_nombre,
         s.tipo_nodo,
         i.id_usuario_asignado,
         u.nombre AS usuario_asignado_nombre,
         i.tipo_alerta,
         i.descripcion,
         i.estado,
         i.fecha_inicio,
         i.fecha_fin
       FROM incidente i
       INNER JOIN servidor s ON s.id_servidor = i.id_servidor
       LEFT JOIN usuario u ON u.id_usuario = i.id_usuario_asignado
       ${whereSql}
       ORDER BY i.fecha_inicio DESC
       LIMIT 200`,
      params
    );

    return res.json(
      rows.map((inc) => ({
        ...inc,
        duracion_min: calcularDuracionMin(inc.fecha_inicio, inc.fecha_fin),
      }))
    );
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/incidentes (ADMIN, OPERADOR)
 * Permite registrar un incidente manualmente desde el frontend (Fase de desarrollo CRUD de incidentes).
 */
router.post('/', authorizeRoles('ADMIN', 'OPERADOR'), async (req, res, next) => {
  try {
    const idServidor = Number.parseInt(req.body.id_servidor, 10);
    const idUsuarioAsignado = req.body.id_usuario_asignado
      ? Number.parseInt(req.body.id_usuario_asignado, 10)
      : null;
    const tipoAlerta = (req.body.tipo_alerta || '').trim().toUpperCase();
    const descripcion = (req.body.descripcion || '').trim();

    if (Number.isNaN(idServidor) || !tipoAlerta) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'id_servidor y tipo_alerta son obligatorios',
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO incidente (id_servidor, id_usuario_asignado, tipo_alerta, descripcion, estado, fecha_inicio)
       VALUES (?, ?, ?, ?, 'ABIERTO', NOW())`,
      [idServidor, idUsuarioAsignado, tipoAlerta, descripcion || null]
    );

    return res.status(201).json({
      id_incidente: result.insertId,
      id_servidor: idServidor,
      id_usuario_asignado: idUsuarioAsignado,
      tipo_alerta: tipoAlerta,
      descripcion: descripcion || null,
      estado: 'ABIERTO',
    });
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'El id_servidor o id_usuario_asignado indicado no existe',
      });
    }
    return next(err);
  }
});

/**
 * PATCH /api/incidentes/:id (ADMIN, OPERADOR)
 * Permite asignar técnico, actualizar estado o descripción.
 */
router.patch('/:id', authorizeRoles('ADMIN', 'OPERADOR'), async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Bad Request', message: 'ID de incidente inválido' });
    }

    const [existing] = await pool.execute(
      'SELECT * FROM incidente WHERE id_incidente = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Not Found', message: 'Incidente no encontrado' });
    }

    const current = existing[0];
    const nuevoEstado = req.body.estado ? req.body.estado.trim().toUpperCase() : current.estado;
    const allowedStates = ['ABIERTO', 'EN_PROGRESO', 'RESUELTO'];

    if (!allowedStates.includes(nuevoEstado)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: `Estado inválido. Valores permitidos: ${allowedStates.join(', ')}`,
      });
    }

    const idUsuarioAsignado =
      req.body.id_usuario_asignado !== undefined
        ? req.body.id_usuario_asignado
        : current.id_usuario_asignado;
    const descripcion =
      req.body.descripcion !== undefined ? req.body.descripcion : current.descripcion;

    const fechaFinSql = nuevoEstado === 'RESUELTO' ? 'COALESCE(fecha_fin, NOW())' : 'NULL';

    await pool.execute(
      `UPDATE incidente
       SET estado = ?,
           id_usuario_asignado = ?,
           descripcion = ?,
           fecha_fin = ${fechaFinSql}
       WHERE id_incidente = ?`,
      [nuevoEstado, idUsuarioAsignado, descripcion, id]
    );

    const [updated] = await pool.execute(
      `SELECT i.*, s.nombre AS servidor_nombre, u.nombre AS usuario_asignado_nombre
       FROM incidente i
       INNER JOIN servidor s ON s.id_servidor = i.id_servidor
       LEFT JOIN usuario u ON u.id_usuario = i.id_usuario_asignado
       WHERE i.id_incidente = ?`,
      [id]
    );

    return res.json({
      ...updated[0],
      duracion_min: calcularDuracionMin(updated[0].fecha_inicio, updated[0].fecha_fin),
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * PATCH /api/incidentes/:id/cerrar (ADMIN, OPERADOR)
 * Cierra el incidente asignando el usuario autenticado si no se indica otro.
 */
router.patch('/:id/cerrar', authorizeRoles('ADMIN', 'OPERADOR'), async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Bad Request', message: 'ID de incidente inválido' });
    }

    const userId =
      req.body.id_usuario_asignado !== undefined
        ? req.body.id_usuario_asignado
        : req.user?.id_usuario || null;
    const notaCierre = req.body.nota_cierre || null;

    const closed = await cerrarIncidente(id, userId, notaCierre);
    if (!closed) {
      return res.status(404).json({ error: 'Not Found', message: 'Incidente no encontrado' });
    }

    return res.json(closed);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
