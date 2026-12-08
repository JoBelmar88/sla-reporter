require('dotenv').config();

const parseIntEnv = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const parseFloatEnv = (value, fallback) => {
  const parsed = Number.parseFloat(value);
  return Number.isNaN(parsed) ? fallback : parsed;
};

module.exports = {
  port: parseIntEnv(process.env.BACKEND_PORT || process.env.PORT, 3000),
  nodeEnv: process.env.NODE_ENV || 'development',

  corsOrigin: process.env.CORS_ORIGIN || '*',

  jwt: {
    secret: process.env.JWT_SECRET || 'sla_reporter_jwt_secret_dev_2026',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  },

  db: {
    host: process.env.DB_HOST || 'mysql',
    port: parseIntEnv(process.env.DB_PORT || process.env.MYSQL_PORT, 3306),
    user: process.env.DB_USER || process.env.MYSQL_USER || 'sla_user',
    password: process.env.DB_PASSWORD || process.env.MYSQL_PASSWORD || 'sla_pass_2026',
    database: process.env.DB_NAME || process.env.MYSQL_DATABASE || 'sla_reporter',
  },

  prometheus: {
    url: (process.env.PROMETHEUS_URL || 'http://prometheus:9090').replace(/\/+$/, ''),
    timeoutMs: parseIntEnv(process.env.PROMETHEUS_TIMEOUT_MS, 5000), // RNF-04: máx 5000 ms
  },

  collector: {
    // 10s x 2 detecciones sostenidas = 20s (< 30s requeridos por RNF-01)
    intervalSeconds: parseIntEnv(process.env.COLLECT_INTERVAL_SECONDS, 10),
    sustainedBreachCount: parseIntEnv(process.env.SUSTAINED_BREACH_COUNT, 2),
    slaTargetPercent: parseFloatEnv(process.env.SLA_TARGET_PERCENT, 99.9),
    thresholds: {
      cpuMax: parseFloatEnv(process.env.THRESHOLD_CPU_MAX, 85),
      ramMax: parseFloatEnv(process.env.THRESHOLD_RAM_MAX, 85),
      diskFreeMin: parseFloatEnv(process.env.THRESHOLD_DISK_FREE_MIN, 15),
    },
  },

  retention: {
    metricRetentionDays: parseIntEnv(process.env.METRIC_RETENTION_DAYS, 90),
    maxDbSizeMb: parseFloatEnv(process.env.MAX_DB_SIZE_MB, 1024),
    diskWarnPercent: parseFloatEnv(process.env.DB_WARN_PERCENT, 85), // RNF-05
  },

  defaultAdmin: {
    email: process.env.DEFAULT_ADMIN_EMAIL || 'admin@slareporter.local',
    password: process.env.DEFAULT_ADMIN_PASSWORD || 'admin123',
    nombre: process.env.DEFAULT_ADMIN_NAME || 'Administrador SLA',
  },
};
