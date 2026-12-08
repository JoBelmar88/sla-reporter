/**
 * Script de pruebas E2E / Smoke QA contra una instancia en ejecución de SLA Reporter.
 * Uso:
 *   node scripts/qa-smoke.js
 *   API_URL=http://localhost:3000 node scripts/qa-smoke.js
 */

const assert = require('node:assert/strict');

const API_URL = (process.env.API_URL || 'http://localhost:3000').replace(/\/$/, '');
const ADMIN_EMAIL = process.env.DEFAULT_ADMIN_EMAIL || 'admin@slareporter.local';
const ADMIN_PASSWORD = process.env.DEFAULT_ADMIN_PASSWORD || 'admin123';

async function runStep(name, fn) {
  try {
    await fn();
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}: ${err.message}`);
    throw err;
  }
}

async function main() {
  console.log(`\n=== SLA Reporter - Verificación QA E2E (${API_URL}) ===\n`);

  let adminToken = '';
  let operatorToken = '';

  await runStep('1. GET /api/health responde 200 con MySQL y Prometheus activos', async () => {
    const res = await fetch(`${API_URL}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.mysql, 'up');
    assert.equal(body.prometheus, 'up');
  });

  await runStep('2. RF-01: Rutas protegidas bloquean acceso sin JWT (401)', async () => {
    const res = await fetch(`${API_URL}/api/dashboard/resumen`);
    assert.equal(res.status, 401);
  });

  await runStep('3. RF-01: Login de administrador entrega JWT válido', async () => {
    const res = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.token);
    assert.equal(body.usuario.rol, 'ADMIN');
    adminToken = body.token;
  });

  await runStep('4. Seguridad RBAC: Registro público ignora rol ADMIN y asigna OPERADOR', async () => {
    const uniqueEmail = `qa_op_${Date.now()}@slareporter.local`;
    const regRes = await fetch(`${API_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nombre: 'QA Operador',
        email: uniqueEmail,
        password: 'password123',
        rol: 'ADMIN',
      }),
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    assert.equal(regBody.rol, 'OPERADOR');

    const loginRes = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: uniqueEmail, password: 'password123' }),
    });
    assert.equal(loginRes.status, 200);
    operatorToken = (await loginRes.json()).token;
  });

  await runStep('5. Seguridad RBAC: OPERADOR recibe 403 al intentar crear un servidor', async () => {
    const res = await fetch(`${API_URL}/api/servidores`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${operatorToken}`,
      },
      body: JSON.stringify({
        nombre: 'no-autorizado',
        direccion_ip: 'no-autorizado:9100',
        tipo_nodo: 'APP',
      }),
    });
    assert.equal(res.status, 403);
  });

  await runStep('6. RF-02 / RF-05: Dashboard y Servidores retornan los 5 nodos monitoreados', async () => {
    const res = await fetch(`${API_URL}/api/dashboard/resumen?horas=24`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.servidores.length >= 5, 'Se esperaban al menos 5 servidores');
    assert.equal(typeof body.kpis.tiempo_en_linea_porcentaje, 'number');
  });

  await runStep('7. RF-03: Cálculo de SLA responde con cumplimiento global y por nodo', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 7)}-01`;
    const res = await fetch(
      `${API_URL}/api/sla/resumen?fechaInicio=${monthStart}&fechaFin=${today}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(typeof body.sla_global, 'number');
    assert.ok(Array.isArray(body.servidores));
  });

  await runStep('8. RF-06: Exportación PDF rechaza rangos inválidos (400) y genera PDF válido (200)', async () => {
    const invalidRes = await fetch(
      `${API_URL}/api/reportes/sla/pdf?fechaInicio=2026-12-31&fechaFin=2026-12-01`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(invalidRes.status, 400);

    const today = new Date().toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 7)}-01`;
    const pdfRes = await fetch(
      `${API_URL}/api/reportes/sla/pdf?fechaInicio=${monthStart}&fechaFin=${today}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(pdfRes.status, 200);
    assert.match(pdfRes.headers.get('content-type') || '', /application\/pdf/);
    const buf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(buf.subarray(0, 5).toString('utf8'), '%PDF-');
  });

  console.log('\n=== Todas las verificaciones QA finalizaron exitosamente ===\n');
}

main().catch(() => {
  process.exit(1);
});
