const config = require('./config/env');
const { initDatabase } = require('./config/db');
const app = require('./app');
const { startTelemetryJob } = require('./jobs/telemetry.job');
const { startRetentionJob } = require('./jobs/retention.job');

async function bootstrap() {
  try {
    await initDatabase();

    app.listen(config.port, '0.0.0.0', () => {
      console.log(`[BACKEND] SLA Reporter API escuchando en http://0.0.0.0:${config.port}`);
    });

    // Inicia CronJobs de extracción de telemetría (RF-02) y retención/capacidad (RNF-05)
    startTelemetryJob();
    startRetentionJob();
  } catch (err) {
    console.error('[BACKEND] Error fatal al iniciar la aplicación:', err);
    process.exit(1);
  }
}

bootstrap();
