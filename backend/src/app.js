const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config/env');
const { pool } = require('./config/db');
const { checkPrometheusHealth } = require('./services/prometheus.service');
const { authenticateJWT } = require('./middlewares/auth.middleware');

const authRoutes = require('./routes/auth.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const servidoresRoutes = require('./routes/servidores.routes');
const metricasRoutes = require('./routes/metricas.routes');
const incidentesRoutes = require('./routes/incidentes.routes');
const slaRoutes = require('./routes/sla.routes');
const reportesRoutes = require('./routes/reportes.routes');
const usuariosRoutes = require('./routes/usuarios.routes');
const sistemaRoutes = require('./routes/sistema.routes');

const app = express();

// Seguridad y políticas CORS (Riesgo R2: configurado desde el día 1 para Angular)
app.use(helmet());
app.use(
  cors({
    origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Content-Disposition'],
  })
);
app.use(express.json({ limit: '1mb' }));

// Endpoint público de verificación de salud (sin datos sensibles de infraestructura)
app.get('/api/health', async (req, res) => {
  let dbOk = false;
  try {
    await pool.query('SELECT 1');
    dbOk = true;
  } catch {
    dbOk = false;
  }

  const prom = await checkPrometheusHealth();

  res.status(dbOk ? 200 : 503).json({
    service: 'sla-reporter-backend',
    status: dbOk && prom.ok ? 'ok' : 'degraded',
    mysql: dbOk ? 'up' : 'down',
    prometheus: prom.ok ? 'up' : 'down',
    timestamp: new Date().toISOString(),
  });
});

// Rutas públicas de autenticación (RF-01)
app.use('/api/auth', authRoutes);

// Rutas protegidas por Middleware JWT (RF-01..RF-06)
app.use('/api/dashboard', authenticateJWT, dashboardRoutes);
app.use('/api/servidores', authenticateJWT, servidoresRoutes);
app.use('/api/metricas', authenticateJWT, metricasRoutes);
app.use('/api/incidentes', authenticateJWT, incidentesRoutes);
app.use('/api/sla', authenticateJWT, slaRoutes);
app.use('/api/reportes', authenticateJWT, reportesRoutes);
app.use('/api/usuarios', authenticateJWT, usuariosRoutes);
app.use('/api/sistema', authenticateJWT, sistemaRoutes);

// Manejo de ruta no encontrada
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
  });
});

// Manejo centralizado de errores
app.use((err, req, res, next) => {
  console.error('[API][ERROR]', err);
  res.status(err.status || 500).json({
    error: 'Internal Server Error',
    message: config.nodeEnv === 'development' ? err.message : 'Error interno del servidor',
  });
});

module.exports = app;
