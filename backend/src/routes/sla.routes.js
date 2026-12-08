const express = require('express');
const { pool } = require('../config/db');
const { authorizeRoles } = require('../middlewares/auth.middleware');
const {
  getCurrentMesAnio,
  calcularSLAPorRango,
  recalcularHistorialMensual,
} = require('../services/sla.service');

const router = express.Router();

/**
 * GET /api/sla/resumen (RF-03)
 * Soporta ?fechaInicio=YYYY-MM-DD&fechaFin=YYYY-MM-DD o ?mes_anio=YYYY-MM
 */
router.get('/resumen', async (req, res, next) => {
  try {
    const { fechaInicio, fechaFin, mes_anio, id_servidor } = req.query;
    const idSrv = id_servidor ? Number.parseInt(id_servidor, 10) : null;

    let startSql;
    let endSql;
    let periodo;

    if (fechaInicio && fechaFin) {
      if (fechaInicio > fechaFin) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'fechaInicio no puede ser mayor que fechaFin',
        });
      }
      startSql = `${fechaInicio} 00:00:00`;
      endSql = `${fechaFin} 23:59:59`;
      periodo = { fechaInicio, fechaFin };
    } else {
      const targetMes = mes_anio || getCurrentMesAnio();
      if (!/^\d{4}-\d{2}$/.test(targetMes)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'mes_anio debe tener formato YYYY-MM',
        });
      }
      const [y, m] = targetMes.split('-').map(Number);
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      startSql = `${targetMes}-01 00:00:00`;
      endSql = `${targetMes}-${String(lastDay).padStart(2, '0')} 23:59:59`;
      periodo = { mes_anio: targetMes };
    }

    const resumen = await calcularSLAPorRango(startSql, endSql, idSrv);
    return res.json({ periodo, ...resumen });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/sla/historial (RF-03)
 * Consulta los registros consolidados de la tabla `historial_sla`.
 */
router.get('/historial', async (req, res, next) => {
  try {
    const { mes_anio, id_servidor } = req.query;
    const where = [];
    const params = [];

    if (mes_anio) {
      where.push('h.mes_anio = ?');
      params.push(mes_anio);
    }
    if (id_servidor) {
      where.push('h.id_servidor = ?');
      params.push(Number.parseInt(id_servidor, 10));
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const [rows] = await pool.execute(
      `SELECT
         h.id_sla,
         h.id_servidor,
         s.nombre AS servidor_nombre,
         s.tipo_nodo,
         s.direccion_ip,
         h.mes_anio,
         h.porcentaje_cumplimiento,
         h.tiempo_caida_min,
         h.fecha_calculo
       FROM historial_sla h
       INNER JOIN servidor s ON s.id_servidor = h.id_servidor
       ${whereSql}
       ORDER BY h.mes_anio DESC, s.id_servidor ASC`,
      params
    );

    return res.json(rows);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/sla/recalcular (RF-03 - ADMIN, OPERADOR)
 * Fuerza el recálculo y guardado en `historial_sla` para un mes_anio (por defecto mes actual).
 */
router.post('/recalcular', authorizeRoles('ADMIN', 'OPERADOR'), async (req, res, next) => {
  try {
    const mesAnio = (req.body.mes_anio || getCurrentMesAnio()).trim();
    const resultado = await recalcularHistorialMensual(mesAnio);
    return res.json({
      message: `Historial SLA consolidado para ${mesAnio}`,
      ...resultado,
    });
  } catch (err) {
    return res.status(400).json({ error: 'Bad Request', message: err.message });
  }
});

module.exports = router;
