const express = require('express');
const { pool } = require('../config/db');
const { calcularSLAPorRango } = require('../services/sla.service');
const { calcularDuracionMin } = require('../services/incident.service');

const router = express.Router();

/**
 * GET /api/dashboard/resumen (RF-05 - Ilustración 5: Dashboard Principal)
 * Entrega KPIs globales, salud actual de cada servidor, serie histórica reciente
 * de CPU/RAM/Disco y lista de incidentes activos.
 */
router.get('/resumen', async (req, res, next) => {
  try {
    const hours = Math.min(168, Math.max(1, Number.parseInt(req.query.horas || '24', 10) || 24));
    const now = new Date();
    const start = new Date(now.getTime() - hours * 3600 * 1000);

    const startSql = start.toISOString().slice(0, 19).replace('T', ' ');
    const endSql = now.toISOString().slice(0, 19).replace('T', ' ');

    const [slaResumen, [latestPerServer], [activeIncidents], [seriesRows]] = await Promise.all([
      calcularSLAPorRango(startSql, endSql),
      pool.execute(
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
           m.fecha_registro
         FROM servidor s
         LEFT JOIN metrica m ON m.id_metrica = (
           SELECT m2.id_metrica
           FROM metrica m2
           WHERE m2.id_servidor = s.id_servidor
           ORDER BY m2.fecha_registro DESC, m2.id_metrica DESC
           LIMIT 1
         )
         ORDER BY s.id_servidor ASC`
      ),
      pool.execute(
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
         WHERE i.estado IN ('ABIERTO', 'EN_PROGRESO')
         ORDER BY i.fecha_inicio DESC
         LIMIT 20`
      ),
      pool.execute(
        `SELECT * FROM (
           SELECT
             DATE_FORMAT(fecha_registro, '%Y-%m-%d %H:%i:00') AS minuto,
             ROUND(AVG(uso_cpu), 2) AS cpu_promedio,
             ROUND(AVG(uso_ram), 2) AS ram_promedio,
             ROUND(AVG(espacio_disco_libre), 2) AS disco_libre_promedio,
             ROUND(AVG(uptime) * 100, 2) AS disponibilidad_porcentaje
           FROM metrica
           WHERE fecha_registro >= ?
           GROUP BY minuto
           ORDER BY minuto DESC
           LIMIT 120
         ) recent
         ORDER BY recent.minuto ASC`,
        [startSql]
      ),
    ]);

    const servidoresActivos = latestPerServer.filter((s) => s.estado_actual === 'ACTIVO').length;
    const cpuGlobalActual =
      latestPerServer.length > 0
        ? Number(
            (
              latestPerServer.reduce((acc, s) => acc + Number(s.uso_cpu || 0), 0) /
              latestPerServer.length
            ).toFixed(2)
          )
        : 0;
    const ramGlobalActual =
      latestPerServer.length > 0
        ? Number(
            (
              latestPerServer.reduce((acc, s) => acc + Number(s.uso_ram || 0), 0) /
              latestPerServer.length
            ).toFixed(2)
          )
        : 0;

    return res.json({
      ventana_horas: hours,
      kpis: {
        tiempo_en_linea_porcentaje: slaResumen.sla_global,
        sla_meta: slaResumen.sla_meta,
        alertas_activas: activeIncidents.length,
        servidores_totales: latestPerServer.length,
        servidores_activos: servidoresActivos,
        cpu_global_actual: cpuGlobalActual,
        ram_global_actual: ramGlobalActual,
      },
      servidores: latestPerServer.map((srv) => ({
        ...srv,
        uptime: Boolean(srv.uptime),
      })),
      serie_historica: seriesRows,
      incidentes_activos: activeIncidents.map((inc) => ({
        ...inc,
        duracion_min: calcularDuracionMin(inc.fecha_inicio, inc.fecha_fin),
      })),
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
