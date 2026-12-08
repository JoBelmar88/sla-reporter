/**
 * Pobla datos realistas de historial SLA, métricas, incidentes, usuarios de demo y auditoría
 * para demostraciones y generación de reportes PDF completos.
 * Uso dentro del contenedor backend:
 *   docker compose exec backend node scripts/seed-demo.js
 */

const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/db');
const { recalcularHistorialMensual } = require('../src/services/sla.service');

async function ensureUser(nombre, email, password, rol) {
  const [rows] = await pool.execute('SELECT id_usuario FROM usuario WHERE email = ? LIMIT 1', [email]);
  if (rows.length > 0) {
    return rows[0].id_usuario;
  }
  const hash = await bcrypt.hash(password, 10);
  const [res] = await pool.execute(
    'INSERT INTO usuario (nombre, email, password_hash, rol) VALUES (?, ?, ?, ?)',
    [nombre, email, hash, rol]
  );
  return res.insertId;
}

async function main() {
  console.log('=== SLA Reporter - Poblado de datos históricos de demostración ===');

  // 1. Limpia usuarios temporales generados por qa-smoke.js
  await pool.execute("DELETE FROM usuario WHERE email LIKE 'qa_op_%@slareporter.local'");

  // 2. Asegura usuarios de demostración para cada rol RBAC
  const operadorId = await ensureUser(
    'Carlos Mendoza',
    'operador@slareporter.local',
    'operador123',
    'OPERADOR'
  );
  await ensureUser(
    'Patricia Morales',
    'gerencia@slareporter.local',
    'gerencia123',
    'GERENCIA'
  );
  console.log('[DEMO] Usuarios RBAC verificados (ADMIN, OPERADOR, GERENCIA).');

  // 3. Obtiene el mapa de servidores por nombre
  const [servidores] = await pool.execute('SELECT id_servidor, nombre, tipo_nodo FROM servidor');
  const srvMap = new Map(servidores.map((s) => [s.nombre, s.id_servidor]));

  // 4. Consolida historial SLA de los 3 meses previos (2026-09, 2026-10, 2026-11)
  const historialPrevio = [
    // Septiembre 2026
    { nombre: 'app-wms', mes: '2026-09', pct: 99.965, caida: 15 },
    { nombre: 'app-tracking', mes: '2026-09', pct: 100.0, caida: 0 },
    { nombre: 'app-ruteo', mes: '2026-09', pct: 99.92, caida: 35 },
    { nombre: 'db-inventario', mes: '2026-09', pct: 99.98, caida: 9 },
    { nombre: 'db-clientes', mes: '2026-09', pct: 100.0, caida: 0 },
    // Octubre 2026
    { nombre: 'app-wms', mes: '2026-10', pct: 99.91, caida: 40 },
    { nombre: 'app-tracking', mes: '2026-10', pct: 99.78, caida: 98 },
    { nombre: 'app-ruteo', mes: '2026-10', pct: 99.95, caida: 22 },
    { nombre: 'db-inventario', mes: '2026-10', pct: 99.64, caida: 161 },
    { nombre: 'db-clientes', mes: '2026-10', pct: 99.99, caida: 4 },
    // Noviembre 2026
    { nombre: 'app-wms', mes: '2026-11', pct: 99.94, caida: 26 },
    { nombre: 'app-tracking', mes: '2026-11', pct: 99.985, caida: 6 },
    { nombre: 'app-ruteo', mes: '2026-11', pct: 99.42, caida: 250 },
    { nombre: 'db-inventario', mes: '2026-11', pct: 99.91, caida: 39 },
    { nombre: 'db-clientes', mes: '2026-11', pct: 99.97, caida: 13 },
  ];

  for (const h of historialPrevio) {
    const idSrv = srvMap.get(h.nombre);
    if (!idSrv) continue;
    await pool.execute(
      `INSERT INTO historial_sla (id_servidor, mes_anio, porcentaje_cumplimiento, tiempo_caida_min, fecha_calculo)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         porcentaje_cumplimiento = VALUES(porcentaje_cumplimiento),
         tiempo_caida_min = VALUES(tiempo_caida_min),
         fecha_calculo = NOW()`,
      [idSrv, h.mes, h.pct, h.caida]
    );
  }
  console.log('[DEMO] Historial SLA de 2026-09, 2026-10 y 2026-11 consolidado (15 registros).');

  // 5. Inserta muestras de caída histórica en metrica dentro del mes actual (si aún no existen suficientes caídas)
  const [downCheck] = await pool.execute(
    "SELECT COUNT(*) AS total FROM metrica WHERE uptime = 0 AND fecha_registro >= '2026-12-01 00:00:00'"
  );
  if (Number(downCheck[0]?.total || 0) < 30) {
    const downtimeEvents = [
      // Caída de ~8 min en app-ruteo el 03-12-2026 (48 muestras de 10s)
      { nombre: 'app-ruteo', startIso: '2026-12-03T14:20:00Z', samples: 48 },
      // Caída de ~5 min en db-inventario el 05-12-2026 (30 muestras de 10s)
      { nombre: 'db-inventario', startIso: '2026-12-05T19:10:00Z', samples: 30 },
    ];

    for (const ev of downtimeEvents) {
      const idSrv = srvMap.get(ev.nombre);
      if (!idSrv) continue;
      const startMs = new Date(ev.startIso).getTime();
      for (let i = 0; i < ev.samples; i += 1) {
        const ts = new Date(startMs + i * 10000).toISOString().slice(0, 19).replace('T', ' ');
        await pool.execute(
          `INSERT INTO metrica (id_servidor, uso_cpu, uso_ram, espacio_disco_libre, uptime, fecha_registro)
           VALUES (?, 0, 0, 0, 0, ?)`,
          [idSrv, ts]
        );
      }
    }
    console.log('[DEMO] Muestras históricas de indisponibilidad (uptime=0) agregadas en diciembre 2026.');
  }

  // 6. Inserta incidentes históricos realistas en diciembre 2026 (evitando duplicar si ya se ejecutó)
  const demoIncidents = [
    {
      nombre: 'app-ruteo',
      usuario: operadorId,
      tipo: 'NODO_CAIDO',
      desc: 'El nodo app-ruteo dejó de responder en Prometheus (up == 0).\n[Cierre]: Servicio de ruteo reiniciado tras falla de contenedor; disponibilidad normalizada.',
      estado: 'RESUELTO',
      inicio: '2026-12-03 14:20:20',
      fin: '2026-12-03 14:28:10',
    },
    {
      nombre: 'db-inventario',
      usuario: operadorId,
      tipo: 'RAM_ALTA',
      desc: 'Uso de memoria RAM sostenido en 91.4% (umbral crítico > 85%).\n[Cierre]: Se optimizaron consultas sin índice y se liberó buffer pool de MySQL.',
      estado: 'RESUELTO',
      inicio: '2026-12-05 19:05:00',
      fin: '2026-12-05 19:22:00',
    },
    {
      nombre: 'db-clientes',
      usuario: operadorId,
      tipo: 'DISCO_BAJO',
      desc: 'Espacio libre en disco crítico: 12.8% (umbral mínimo < 15%).\n[Cierre]: Rotación de binlogs y limpieza de archivos temporales ejecutada.',
      estado: 'RESUELTO',
      inicio: '2026-12-06 11:10:00',
      fin: '2026-12-06 11:34:00',
    },
    {
      nombre: 'app-tracking',
      usuario: operadorId,
      tipo: 'CPU_ALTA',
      desc: 'Uso de CPU sostenido en 89.2% durante carga masiva de despachos.',
      estado: 'EN_PROGRESO',
      inicio: '2026-12-08 09:40:00',
      fin: null,
    },
  ];

  for (const inc of demoIncidents) {
    const idSrv = srvMap.get(inc.nombre);
    if (!idSrv) continue;
    const [exists] = await pool.execute(
      'SELECT id_incidente FROM incidente WHERE id_servidor = ? AND tipo_alerta = ? AND fecha_inicio = ? LIMIT 1',
      [idSrv, inc.tipo, inc.inicio]
    );
    if (exists.length === 0) {
      await pool.execute(
        `INSERT INTO incidente (id_servidor, id_usuario_asignado, tipo_alerta, descripcion, estado, fecha_inicio, fecha_fin)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [idSrv, inc.usuario, inc.tipo, inc.desc, inc.estado, inc.inicio, inc.fin]
      );
    }
  }
  console.log('[DEMO] Incidentes históricos (RESUELTO y EN_PROGRESO) verificados.');

  // 7. Registra trazas preventivas INFO y WARN en auditoria_sistema (complementan el ERROR real de Prometheus)
  const [auditCheck] = await pool.execute(
    "SELECT COUNT(*) AS total FROM auditoria_sistema WHERE codigo_error IN ('METRICS_PRUNED', 'DB_CAPACITY_WARNING')"
  );
  if (Number(auditCheck[0]?.total || 0) === 0) {
    await pool.execute(
      `INSERT INTO auditoria_sistema (origen, nivel, codigo_error, mensaje, fecha_evento) VALUES
       ('RETENTION_JOB', 'INFO', 'METRICS_PRUNED', 'Verificación diaria de retención (90 días) completada correctamente sin pérdida de consolidados SLA.', '2026-12-07 03:00:05'),
       ('RETENTION_JOB', 'WARN', 'DB_CAPACITY_WARNING', 'Simulación QA RNF-05: prueba de alerta preventiva de capacidad de almacenamiento MySQL (umbral 85%).', '2026-12-07 18:15:00')`
    );
    console.log('[DEMO] Trazas de auditoría INFO/WARN registradas.');
  }

  // 8. Recalcula el consolidado SLA del mes en curso (2026-12)
  const resumenActual = await recalcularHistorialMensual();
  console.log(
    `[DEMO] SLA mes ${resumenActual.mes_anio} consolidado: global=${resumenActual.sla_global}%, caída total=${resumenActual.tiempo_caida_total_min} min`
  );

  await pool.end();
}

main().catch((err) => {
  console.error('[DEMO][ERROR]', err);
  process.exit(1);
});
