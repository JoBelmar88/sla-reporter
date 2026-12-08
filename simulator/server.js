const http = require('http');
const { URL } = require('url');

const NODE_NAME = process.env.NODE_NAME || 'unknown-node';
const NODE_TYPE = process.env.NODE_TYPE || 'APP';
const PORT = parseInt(process.env.METRICS_PORT || '9100', 10);

const startTime = Date.now();

// Baseline realista según tipo de nodo
const defaults =
  NODE_TYPE === 'DB'
    ? { cpu: 45, ram: 60, diskFree: 48 }
    : { cpu: 30, ram: 45, diskFree: 65 };

// Estado actual con pequeñas fluctuaciones orgánicas
const state = {
  cpu: defaults.cpu,
  ram: defaults.ram,
  diskFree: defaults.diskFree,
  override: null, // Permite forzar valores desde /simulate para pruebas de alertas
};

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function jitter(current, base, maxDelta, min, max) {
  const drift = (base - current) * 0.15;
  const noise = (Math.random() - 0.5) * 2 * maxDelta;
  return Number(clamp(current + drift + noise, min, max).toFixed(2));
}

// Actualiza las métricas simuladas cada 5 segundos
setInterval(() => {
  state.cpu = jitter(state.cpu, defaults.cpu, 6, 5, 80);
  state.ram = jitter(state.ram, defaults.ram, 4, 15, 85);
  state.diskFree = jitter(state.diskFree, defaults.diskFree, 1.5, 20, 90);
}, 5000);

function getEffectiveMetrics() {
  const cpu = state.override?.cpu ?? state.cpu;
  const ram = state.override?.ram ?? state.ram;
  const diskFree = state.override?.diskFree ?? state.diskFree;
  const uptimeSeconds = Math.floor((Date.now() - startTime) / 1000);
  return { cpu, ram, diskFree, uptimeSeconds };
}

function formatPrometheusMetrics() {
  const { cpu, ram, diskFree, uptimeSeconds } = getEffectiveMetrics();
  const labels = `node="${NODE_NAME}",node_type="${NODE_TYPE}"`;

  return [
    '# HELP node_cpu_usage_percent Porcentaje actual de uso de CPU del nodo',
    '# TYPE node_cpu_usage_percent gauge',
    `node_cpu_usage_percent{${labels}} ${cpu}`,
    '',
    '# HELP node_memory_usage_percent Porcentaje actual de uso de memoria RAM del nodo',
    '# TYPE node_memory_usage_percent gauge',
    `node_memory_usage_percent{${labels}} ${ram}`,
    '',
    '# HELP node_disk_free_percent Porcentaje de espacio libre en disco del nodo',
    '# TYPE node_disk_free_percent gauge',
    `node_disk_free_percent{${labels}} ${diskFree}`,
    '',
    '# HELP node_uptime_seconds Tiempo de actividad acumulado del nodo en segundos',
    '# TYPE node_uptime_seconds counter',
    `node_uptime_seconds{${labels}} ${uptimeSeconds}`,
    '',
  ].join('\n');
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);

  if (parsedUrl.pathname === '/metrics') {
    res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
    res.end(formatPrometheusMetrics());
    return;
  }

  if (parsedUrl.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        node: NODE_NAME,
        nodeType: NODE_TYPE,
        metrics: getEffectiveMetrics(),
      })
    );
    return;
  }

  // Endpoint auxiliar para pruebas de umbrales (ej: /simulate?cpu=92&diskFree=10)
  if (parsedUrl.pathname === '/simulate') {
    const cpuParam = parsedUrl.searchParams.get('cpu');
    const ramParam = parsedUrl.searchParams.get('ram');
    const diskParam = parsedUrl.searchParams.get('diskFree');

    state.override = {
      cpu: cpuParam !== null ? clamp(Number(cpuParam), 0, 100) : state.override?.cpu,
      ram: ramParam !== null ? clamp(Number(ramParam), 0, 100) : state.override?.ram,
      diskFree: diskParam !== null ? clamp(Number(diskParam), 0, 100) : state.override?.diskFree,
    };

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'Simulación aplicada', metrics: getEffectiveMetrics() }));
    return;
  }

  if (parsedUrl.pathname === '/simulate/reset') {
    state.override = null;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'Simulación restablecida', metrics: getEffectiveMetrics() }));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[${NODE_NAME}] Simulador (${NODE_TYPE}) escuchando en puerto ${PORT} (/metrics)`);
});
