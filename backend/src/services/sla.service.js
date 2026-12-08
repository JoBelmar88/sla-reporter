const { pool } = require('../config/db');
const config = require('../config/env');

/**
 * Retorna el mes/año actual en formato YYYY-MM (UTC).
 */
function getCurrentMesAnio() {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Calcula matemáticamente el SLA de un rango de fechas para cada servidor (o uno en particular)
 * a partir de las muestras históricas persistidas en `metrica` (RF-03).
 */
async function calcularSLAPorRango(fechaInicio, fechaFin, idServidor = null) {
  const params = [fechaInicio, fechaFin];
  let serverFilter = '';

  if (idServidor) {
    serverFilter = 'WHERE s.id_servidor = ?';
    params.push(idServidor);
  }

  const [rows] = await pool.execute(
    `SELECT
       s.id_servidor,
       s.nombre,
       s.direccion_ip,
       s.tipo_nodo,
       s.estado_actual,
       COUNT(m.id_metrica) AS total_muestras,
       SUM(CASE WHEN m.uptime = 0 THEN 1 ELSE 0 END) AS muestras_caidas,
       ROUND(AVG(m.uso_cpu), 2) AS cpu_promedio,
       ROUND(AVG(m.uso_ram), 2) AS ram_promedio,
       ROUND(AVG(m.espacio_disco_libre), 2) AS disco_libre_promedio
     FROM servidor s
     LEFT JOIN metrica m
       ON m.id_servidor = s.id_servidor
      AND m.fecha_registro BETWEEN ? AND ?
     ${serverFilter}
     GROUP BY s.id_servidor, s.nombre, s.direccion_ip, s.tipo_nodo, s.estado_actual
     ORDER BY s.id_servidor ASC`,
    params
  );

  const intervalSeconds = config.collector.intervalSeconds;
  const slaMeta = config.collector.slaTargetPercent;

  const servidores = rows.map((row) => {
    const totalMuestras = Number(row.total_muestras || 0);
    const muestrasCaidas = Number(row.muestras_caidas || 0);

    let porcentajeCumplimiento = 100.0;
    if (totalMuestras > 0) {
      porcentajeCumplimiento = Number(
        (((totalMuestras - muestrasCaidas) / totalMuestras) * 100).toFixed(3)
      );
    }

    const segundosCaida = muestrasCaidas * intervalSeconds;
    const tiempoCaidaMin =
      muestrasCaidas > 0 ? Math.max(1, Math.round(segundosCaida / 60)) : 0;

    return {
      id_servidor: row.id_servidor,
      nombre: row.nombre,
      direccion_ip: row.direccion_ip,
      tipo_nodo: row.tipo_nodo,
      estado_actual: row.estado_actual,
      total_muestras: totalMuestras,
      muestras_caidas: muestrasCaidas,
      porcentaje_cumplimiento: porcentajeCumplimiento,
      tiempo_caida_min: tiempoCaidaMin,
      cumple_sla: porcentajeCumplimiento >= slaMeta,
      cpu_promedio: row.cpu_promedio !== null ? Number(row.cpu_promedio) : 0,
      ram_promedio: row.ram_promedio !== null ? Number(row.ram_promedio) : 0,
      disco_libre_promedio:
        row.disco_libre_promedio !== null ? Number(row.disco_libre_promedio) : 0,
    };
  });

  const conDatos = servidores.filter((s) => s.total_muestras > 0);
  const slaGlobal =
    conDatos.length > 0
      ? Number(
          (
            conDatos.reduce((acc, s) => acc + s.porcentaje_cumplimiento, 0) /
            conDatos.length
          ).toFixed(3)
        )
      : 100.0;

  const tiempoCaidaTotalMin = servidores.reduce((acc, s) => acc + s.tiempo_caida_min, 0);

  return {
    sla_meta: slaMeta,
    sla_global: slaGlobal,
    tiempo_caida_total_min: tiempoCaidaTotalMin,
    servidores,
  };
}

/**
 * Recalcula y consolida el cumplimiento SLA de un mes (`YYYY-MM`) en la tabla `historial_sla` (RF-03).
 */
async function recalcularHistorialMensual(mesAnio = getCurrentMesAnio()) {
  if (!/^\d{4}-\d{2}$/.test(mesAnio)) {
    throw new Error('Formato de mes_anio inválido. Use YYYY-MM (ej: 2026-12)');
  }

  const [yearStr, monthStr] = mesAnio.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const startDate = `${mesAnio}-01 00:00:00`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const endDate = `${mesAnio}-${String(lastDay).padStart(2, '0')} 23:59:59`;

  const resumen = await calcularSLAPorRango(startDate, endDate);

  for (const srv of resumen.servidores) {
    await pool.execute(
      `INSERT INTO historial_sla (id_servidor, mes_anio, porcentaje_cumplimiento, tiempo_caida_min, fecha_calculo)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         porcentaje_cumplimiento = VALUES(porcentaje_cumplimiento),
         tiempo_caida_min = VALUES(tiempo_caida_min),
         fecha_calculo = NOW()`,
      [srv.id_servidor, mesAnio, srv.porcentaje_cumplimiento, srv.tiempo_caida_min]
    );
  }

  return {
    mes_anio: mesAnio,
    ...resumen,
  };
}

module.exports = {
  getCurrentMesAnio,
  calcularSLAPorRango,
  recalcularHistorialMensual,
};
