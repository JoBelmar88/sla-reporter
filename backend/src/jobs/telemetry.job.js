const cron = require('node-cron');
const { pool } = require('../config/db');
const config = require('../config/env');
const { extraerTelemetriaPrometheus } = require('../services/prometheus.service');
const { evaluarYRegistrarIncidentes } = require('../services/incident.service');
const { recalcularHistorialMensual } = require('../services/sla.service');

let isRunning = false;
let cycleCounter = 0;

/**
 * Ejecuta un ciclo completo de recolección de telemetría (RF-02, RF-03, RF-04, RNF-01):
 * 1. Extrae métricas desde Prometheus (con timeout 5s y auditoría de fallos).
 * 2. Inserta en `metrica` y actualiza `servidor.estado_actual`.
 * 3. Evalúa umbrales sostenidos y crea registros en `incidente`.
 * 4. Actualiza `historial_sla` del mes vigente periódicamente.
 */
async function runTelemetryCycle() {
  if (isRunning) return;
  isRunning = true;

  try {
    const telemetryList = await extraerTelemetriaPrometheus();
    if (!telemetryList) {
      return;
    }

    const [servidores] = await pool.execute('SELECT * FROM servidor');
    const byIp = new Map(servidores.map((s) => [s.direccion_ip, s]));
    const byName = new Map(servidores.map((s) => [s.nombre, s]));

    let insertedCount = 0;

    for (const item of telemetryList) {
      let servidor = byIp.get(item.instance) || byName.get(item.node);

      // Si Prometheus reporta un nodo nuevo no catastrado aún, lo registra automáticamente
      if (!servidor && item.instance) {
        const [res] = await pool.execute(
          `INSERT INTO servidor (nombre, direccion_ip, tipo_nodo, estado_actual)
           VALUES (?, ?, ?, ?)`,
          [item.node, item.instance, item.tipoNodo, item.uptime ? 'ACTIVO' : 'CAIDO']
        );
        servidor = {
          id_servidor: res.insertId,
          nombre: item.node,
          direccion_ip: item.instance,
          tipo_nodo: item.tipoNodo,
          estado_actual: item.uptime ? 'ACTIVO' : 'CAIDO',
        };
      }

      if (!servidor) continue;

      await pool.execute(
        `INSERT INTO metrica (id_servidor, uso_cpu, uso_ram, espacio_disco_libre, uptime, fecha_registro)
         VALUES (?, ?, ?, ?, ?, NOW())`,
        [
          servidor.id_servidor,
          item.usoCpu,
          item.usoRam,
          item.espacioDiscoLibre,
          item.uptime ? 1 : 0,
        ]
      );
      insertedCount += 1;

      const { breachesCount } = await evaluarYRegistrarIncidentes(servidor, item);

      let nuevoEstado = 'ACTIVO';
      if (!item.uptime) {
        nuevoEstado = 'CAIDO';
      } else if (breachesCount > 0) {
        nuevoEstado = 'CRITICO';
      }

      if (servidor.estado_actual !== nuevoEstado) {
        await pool.execute(
          'UPDATE servidor SET estado_actual = ? WHERE id_servidor = ?',
          [nuevoEstado, servidor.id_servidor]
        );
      }
    }

    cycleCounter += 1;
    // Recalcula historial_sla del mes en curso en el primer ciclo y luego cada 6 ciclos (~1 min)
    if (cycleCounter === 1 || cycleCounter % 6 === 0) {
      await recalcularHistorialMensual();
    }

    if (cycleCounter === 1 || cycleCounter % 30 === 0) {
      console.log(
        `[COLLECTOR] Ciclo #${cycleCounter} OK — ${insertedCount} métricas persistidas en MySQL.`
      );
    }
  } catch (err) {
    console.error('[COLLECTOR] Error inesperado en ciclo de telemetría:', err.message);
  } finally {
    isRunning = false;
  }
}

function startTelemetryJob() {
  const seconds = Math.max(5, Math.min(59, config.collector.intervalSeconds));
  const expression = `*/${seconds} * * * * *`;

  console.log(
    `[COLLECTOR] CronJob de telemetría iniciado cada ${seconds}s (umbral sostenido: ${config.collector.sustainedBreachCount} ciclos).`
  );

  // Ejecuta un primer ciclo inmediato al iniciar
  runTelemetryCycle();

  return cron.schedule(expression, runTelemetryCycle);
}

module.exports = {
  runTelemetryCycle,
  startTelemetryJob,
};
