-- ==========================================================
-- SLA Reporter - Tabla de Auditoría Interna (RNF-04 / RNF-05)
-- Registra trazas técnicas de fallos de conexión con Prometheus
-- y alertas preventivas de capacidad de almacenamiento.
-- ==========================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS auditoria_sistema (
  id_auditoria BIGINT NOT NULL AUTO_INCREMENT,
  origen VARCHAR(50) NOT NULL COMMENT 'Ej: PROMETHEUS_COLLECTOR, RETENTION_JOB',
  nivel VARCHAR(20) NOT NULL DEFAULT 'ERROR' COMMENT 'INFO, WARN, ERROR',
  codigo_error VARCHAR(60) NULL,
  mensaje TEXT NOT NULL,
  fecha_evento DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_auditoria),
  INDEX idx_auditoria_origen_fecha (origen, fecha_evento),
  INDEX idx_auditoria_nivel (nivel)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
