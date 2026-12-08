const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const config = require('../src/config/env');
const {
  calcularDuracionMin,
  detectarViolacionesUmbral,
} = require('../src/services/incident.service');
const { getCurrentMesAnio } = require('../src/services/sla.service');
const { authenticateJWT, authorizeRoles } = require('../src/middlewares/auth.middleware');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('RF-04: detectarViolacionesUmbral no genera alertas cuando las métricas son saludables', () => {
  const breaches = detectarViolacionesUmbral({
    nombreServidor: 'app-wms',
    uptime: true,
    usoCpu: 42.5,
    usoRam: 55.0,
    espacioDiscoLibre: 60.0,
  });

  assert.equal(breaches.length, 0);
});

test('RF-04: detectarViolacionesUmbral detecta NODO_CAIDO cuando uptime es false', () => {
  const breaches = detectarViolacionesUmbral({
    nombreServidor: 'app-wms',
    uptime: false,
    usoCpu: 0,
    usoRam: 0,
    espacioDiscoLibre: 0,
  });

  assert.equal(breaches.length, 1);
  assert.equal(breaches[0].tipoAlerta, 'NODO_CAIDO');
});

test('RF-04: detectarViolacionesUmbral detecta múltiples umbrales críticos simultáneos', () => {
  const breaches = detectarViolacionesUmbral({
    nombreServidor: 'db-inventario',
    uptime: true,
    usoCpu: 92.4,
    usoRam: 88.1,
    espacioDiscoLibre: 9.5,
  });

  const tipos = breaches.map((b) => b.tipoAlerta);
  assert.deepEqual(tipos, ['CPU_ALTA', 'RAM_ALTA', 'DISCO_BAJO']);
});

test('calcularDuracionMin calcula correctamente la duración de incidentes cerrados y nulos', () => {
  assert.equal(calcularDuracionMin(null, null), 0);
  assert.equal(
    calcularDuracionMin('2026-12-07T10:00:00.000Z', '2026-12-07T10:45:00.000Z'),
    45
  );
  assert.equal(
    calcularDuracionMin('2026-12-07T10:00:00.000Z', '2026-12-07T09:50:00.000Z'),
    0
  );
});

test('RF-03: getCurrentMesAnio retorna formato YYYY-MM', () => {
  assert.match(getCurrentMesAnio(), /^\d{4}-\d{2}$/);
});

test('RF-01: authenticateJWT rechaza peticiones sin token con HTTP 401', () => {
  const req = { headers: {} };
  const res = createMockRes();
  let nextCalled = false;

  authenticateJWT(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.error, 'Unauthorized');
});

test('RF-01: authenticateJWT rechaza tokens inválidos con HTTP 401', () => {
  const req = { headers: { authorization: 'Bearer token.invalido.aqui' } };
  const res = createMockRes();
  let nextCalled = false;

  authenticateJWT(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test('RF-01: authenticateJWT acepta un JWT válido y popula req.user', () => {
  const token = jwt.sign(
    { id_usuario: 1, nombre: 'Admin', email: 'admin@slareporter.local', rol: 'ADMIN' },
    config.jwt.secret,
    { expiresIn: '1h' }
  );
  const req = { headers: { authorization: `Bearer ${token}` } };
  const res = createMockRes();
  let nextCalled = false;

  authenticateJWT(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.user.rol, 'ADMIN');
});

test('RBAC: authorizeRoles bloquea roles no autorizados con HTTP 403 y permite roles válidos', () => {
  const middleware = authorizeRoles('ADMIN');

  const reqForbidden = { user: { id_usuario: 2, rol: 'GERENCIA' } };
  const resForbidden = createMockRes();
  let nextForbidden = false;
  middleware(reqForbidden, resForbidden, () => {
    nextForbidden = true;
  });
  assert.equal(nextForbidden, false);
  assert.equal(resForbidden.statusCode, 403);

  const reqAllowed = { user: { id_usuario: 1, rol: 'ADMIN' } };
  const resAllowed = createMockRes();
  let nextAllowed = false;
  middleware(reqAllowed, resAllowed, () => {
    nextAllowed = true;
  });
  assert.equal(nextAllowed, true);
});
