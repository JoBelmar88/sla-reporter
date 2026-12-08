const config = require('../config/env');
const { logAudit } = require('../config/db');

/**
 * Ejecuta una consulta instantánea PromQL contra Prometheus con timeout estricto (RNF-04: 5000 ms).
 */
async function queryPromQL(promql) {
  const url = `${config.prometheus.url}/api/v1/query?query=${encodeURIComponent(promql)}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), config.prometheus.timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (response.status !== 200) {
      const error = new Error(`Prometheus respondió HTTP ${response.status} para query "${promql}"`);
      error.code = `HTTP_${response.status}`;
      throw error;
    }

    const payload = await response.json();
    if (payload.status !== 'success' || !payload.data || !Array.isArray(payload.data.result)) {
      const error = new Error(`Respuesta inválida de Prometheus para query "${promql}"`);
      error.code = 'PROMETHEUS_INVALID_PAYLOAD';
      throw error;
    }

    return payload.data.result;
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error(
        `Timeout de ${config.prometheus.timeoutMs} ms excedido al consultar Prometheus (${url})`
      );
      timeoutErr.code = 'PROMETHEUS_TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Health check simple hacia Prometheus (usado en /api/health y validación previa).
 */
async function checkPrometheusHealth() {
  const url = `${config.prometheus.url}/-/healthy`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), config.prometheus.timeoutMs);

  try {
    const start = Date.now();
    const res = await fetch(url, { signal: controller.signal });
    return {
      ok: res.status === 200,
      status: res.status,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err.name === 'AbortError' ? 'TIMEOUT' : err.message,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Extrae las 4 métricas clave de todos los nodos monitoreados en Prometheus (RF-02).
 * Retorna un mapa indexado por clave de nodo (node label / instance).
 */
async function extraerTelemetriaPrometheus() {
  try {
    const [upRes, cpuRes, ramRes, diskRes] = await Promise.all([
      queryPromQL('up'),
      queryPromQL('node_cpu_usage_percent'),
      queryPromQL('node_memory_usage_percent'),
      queryPromQL('node_disk_free_percent'),
    ]);

    const byKey = new Map();

    const ensureEntry = (metric) => {
      const instance = metric.instance || '';
      const node = metric.node || instance.split(':')[0] || 'unknown';
      const tipoNodo = metric.tipo_nodo || metric.node_type || 'APP';
      const key = instance || node;

      if (!byKey.has(key)) {
        byKey.set(key, {
          node,
          instance,
          tipoNodo,
          uptime: false,
          usoCpu: 0,
          usoRam: 0,
          espacioDiscoLibre: 0,
        });
      }
      return byKey.get(key);
    };

    for (const item of upRes) {
      const entry = ensureEntry(item.metric);
      entry.uptime = Number(item.value?.[1]) === 1;
    }

    for (const item of cpuRes) {
      const entry = ensureEntry(item.metric);
      entry.usoCpu = Number(Number(item.value?.[1] || 0).toFixed(2));
    }

    for (const item of ramRes) {
      const entry = ensureEntry(item.metric);
      entry.usoRam = Number(Number(item.value?.[1] || 0).toFixed(2));
    }

    for (const item of diskRes) {
      const entry = ensureEntry(item.metric);
      entry.espacioDiscoLibre = Number(Number(item.value?.[1] || 0).toFixed(2));
    }

    return Array.from(byKey.values());
  } catch (err) {
    const code = err.code || err.cause?.code || 'PROMETHEUS_CONNECTION_ERROR';
    console.error(`[PROMETHEUS] Error extrayendo telemetría (${code}): ${err.message}`);
    await logAudit('PROMETHEUS_COLLECTOR', 'ERROR', code, err.message);
    return null;
  }
}

module.exports = {
  queryPromQL,
  checkPrometheusHealth,
  extraerTelemetriaPrometheus,
};
