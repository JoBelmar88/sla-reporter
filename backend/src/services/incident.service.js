const { pool } = require('../config/db');
const config = require('../config/env');

// Contador en memoria de infracciones consecutivas por (id_servidor:tipo_alerta)
// Evita falsos positivos por micro-cortes (Control de Umbrales Condicionales)
const consecutiveBreaches = new Map();

/**
 * Calcula la duración en minutos de un incidente (Diagrama de Clases: calcularDuracionMin).
 */
function calcularDuracionMin(fechaInicio, fechaFin) {
  if (!fechaInicio) return 0;
  const start = new Date(fechaInicio).getTime();
  const end = fechaFin ? new Date(fechaFin).getTime() : Date.now();
  return Math.max(0, Math.round((end - start) / 60000));
}

/**
 * Evalúa umbrales críticos de una métrica recién recolectada (RF-04):
 * - up == 0 -> NODO_CAIDO
 * - uso_cpu > 85% -> CPU_ALTA
 * - uso_ram > 85% -> RAM_ALTA
 * - espacio_disco_libre < 15% -> DISCO_BAJO
 */
function detectarViolacionesUmbral(metrica) {
  const { cpuMax, ramMax, diskFreeMin } = config.collector.thresholds;
  const breaches = [];

  if (!metrica.uptime) {
    breaches.push({
      tipoAlerta: 'NODO_CAIDO',
      descripcion: `El nodo ${metrica.nombreServidor} dejó de responder en Prometheus (up == 0).`,
    });
    return breaches;
  }

  if (metrica.usoCpu > cpuMax) {
    breaches.push({
      tipoAlerta: 'CPU_ALTA',
      descripcion: `Uso de CPU sostenido en ${metrica.usoCpu}% (umbral crítico > ${cpuMax}%).`,
    });
  }

  if (metrica.usoRam > ramMax) {
    breaches.push({
      tipoAlerta: 'RAM_ALTA',
      descripcion: `Uso de memoria RAM sostenido en ${metrica.usoRam}% (umbral crítico > ${ramMax}%).`,
    });
  }

  if (metrica.espacioDiscoLibre < diskFreeMin) {
    breaches.push({
      tipoAlerta: 'DISCO_BAJO',
      descripcion: `Espacio libre en disco crítico: ${metrica.espacioDiscoLibre}% (umbral mínimo < ${diskFreeMin}%).`,
    });
  }

  return breaches;
}

/**
 * Aplica control de infracción sostenida y crea un registro inmutable en `incidente`
 * si no existe ya uno abierto para el mismo servidor y tipo de alerta.
 */
async function evaluarYRegistrarIncidentes(servidor, metrica) {
  const allAlertTypes = ['NODO_CAIDO', 'CPU_ALTA', 'RAM_ALTA', 'DISCO_BAJO'];
  const currentBreaches = detectarViolacionesUmbral({
    ...metrica,
    nombreServidor: servidor.nombre,
  });

  const activeSet = new Set(currentBreaches.map((b) => b.tipoAlerta));
  const createdIncidents = [];

  // Reinicia contadores de tipos de alerta que volvieron a estado normal
  for (const tipo of allAlertTypes) {
    const key = `${servidor.id_servidor}:${tipo}`;
    if (!activeSet.has(tipo)) {
      consecutiveBreaches.delete(key);
    }
  }

  for (const breach of currentBreaches) {
    const key = `${servidor.id_servidor}:${breach.tipoAlerta}`;
    const count = (consecutiveBreaches.get(key) || 0) + 1;
    consecutiveBreaches.set(key, count);

    if (count < config.collector.sustainedBreachCount) {
      continue;
    }

    // Verifica si ya existe un incidente abierto o en progreso para evitar duplicados
    const [existing] = await pool.execute(
      `SELECT id_incidente
       FROM incidente
       WHERE id_servidor = ?
         AND tipo_alerta = ?
         AND estado IN ('ABIERTO', 'EN_PROGRESO')
       LIMIT 1`,
      [servidor.id_servidor, breach.tipoAlerta]
    );

    if (existing.length === 0) {
      const [result] = await pool.execute(
        `INSERT INTO incidente (id_servidor, id_usuario_asignado, tipo_alerta, descripcion, estado, fecha_inicio)
         VALUES (?, NULL, ?, ?, 'ABIERTO', NOW())`,
        [servidor.id_servidor, breach.tipoAlerta, breach.descripcion]
      );

      console.warn(
        `[INCIDENTE] Creado #${result.insertId} | ${servidor.nombre} | ${breach.tipoAlerta}: ${breach.descripcion}`
      );
      createdIncidents.push({
        id_incidente: result.insertId,
        id_servidor: servidor.id_servidor,
        tipo_alerta: breach.tipoAlerta,
      });
    }
  }

  return {
    breachesCount: currentBreaches.length,
    createdIncidents,
  };
}

/**
 * Cierra un incidente asignando fecha_fin = NOW() y estado = 'RESUELTO'
 * (Diagrama de Clases: cerrarIncidente).
 */
async function cerrarIncidente(idIncidente, idUsuarioAsignado = null, descripcionExtra = null) {
  const [rows] = await pool.execute(
    'SELECT * FROM incidente WHERE id_incidente = ? LIMIT 1',
    [idIncidente]
  );

  if (rows.length === 0) {
    return null;
  }

  const current = rows[0];
  const finalUserId = idUsuarioAsignado !== null ? idUsuarioAsignado : current.id_usuario_asignado;
  const finalDesc = descripcionExtra
    ? `${current.descripcion || ''}\n[Cierre]: ${descripcionExtra}`.trim()
    : current.descripcion;

  await pool.execute(
    `UPDATE incidente
     SET estado = 'RESUELTO',
         id_usuario_asignado = ?,
         descripcion = ?,
         fecha_fin = COALESCE(fecha_fin, NOW())
     WHERE id_incidente = ?`,
    [finalUserId, finalDesc, idIncidente]
  );

  const [updated] = await pool.execute(
    `SELECT i.*, s.nombre AS servidor_nombre, s.tipo_nodo, u.nombre AS usuario_asignado_nombre
     FROM incidente i
     INNER JOIN servidor s ON s.id_servidor = i.id_servidor
     LEFT JOIN usuario u ON u.id_usuario = i.id_usuario_asignado
     WHERE i.id_incidente = ?`,
    [idIncidente]
  );

  return {
    ...updated[0],
    duracion_min: calcularDuracionMin(updated[0].fecha_inicio, updated[0].fecha_fin),
  };
}

module.exports = {
  calcularDuracionMin,
  detectarViolacionesUmbral,
  evaluarYRegistrarIncidentes,
  cerrarIncidente,
};
