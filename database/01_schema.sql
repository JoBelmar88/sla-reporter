-- ==========================================================
-- SLA Reporter - Esquema de Base de Datos (MySQL 8.0)
-- Basado en el Modelo Entidad-Relación (MER) del proyecto
-- ==========================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ----------------------------------------------------------
-- 1. Tabla: servidor
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS servidor (
  id_servidor INT NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(100) NOT NULL,
  direccion_ip VARCHAR(100) NOT NULL,
  tipo_nodo VARCHAR(20) NOT NULL,
  estado_actual VARCHAR(30) NOT NULL DEFAULT 'ACTIVO',
  PRIMARY KEY (id_servidor),
  UNIQUE KEY uq_servidor_direccion_ip (direccion_ip),
  INDEX idx_servidor_tipo_nodo (tipo_nodo),
  INDEX idx_servidor_estado_actual (estado_actual)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- 2. Tabla: usuario
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS usuario (
  id_usuario INT NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  rol VARCHAR(30) NOT NULL DEFAULT 'OPERADOR',
  fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_usuario),
  UNIQUE KEY uq_usuario_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- 3. Tabla: historial_sla
--    Relación: servidor (1) -- consolida --> (0..*) historial_sla
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS historial_sla (
  id_sla INT NOT NULL AUTO_INCREMENT,
  id_servidor INT NOT NULL,
  mes_anio VARCHAR(7) NOT NULL COMMENT 'Formato YYYY-MM, ej: 2026-12',
  porcentaje_cumplimiento DECIMAL(6, 3) NOT NULL,
  tiempo_caida_min INT NOT NULL DEFAULT 0,
  fecha_calculo DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_sla),
  UNIQUE KEY uq_historial_sla_servidor_mes (id_servidor, mes_anio),
  INDEX idx_historial_sla_mes_anio (mes_anio),
  CONSTRAINT fk_historial_sla_servidor
    FOREIGN KEY (id_servidor) REFERENCES servidor (id_servidor)
    ON UPDATE CASCADE
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- 4. Tabla: metrica
--    Relación: servidor (1) -- registra --> (0..*) metrica
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS metrica (
  id_metrica BIGINT NOT NULL AUTO_INCREMENT,
  id_servidor INT NOT NULL,
  uso_cpu DECIMAL(5, 2) NOT NULL,
  uso_ram DECIMAL(5, 2) NOT NULL,
  espacio_disco_libre DECIMAL(5, 2) NOT NULL,
  uptime BOOLEAN NOT NULL DEFAULT TRUE,
  fecha_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_metrica),
  INDEX idx_metrica_servidor_fecha (id_servidor, fecha_registro),
  INDEX idx_metrica_fecha_registro (fecha_registro),
  CONSTRAINT fk_metrica_servidor
    FOREIGN KEY (id_servidor) REFERENCES servidor (id_servidor)
    ON UPDATE CASCADE
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- 5. Tabla: incidente
--    Relación: servidor (1) -- genera --> (0..*) incidente
--    Relación: usuario  (1) -- gestiona --> (0..*) incidente
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS incidente (
  id_incidente INT NOT NULL AUTO_INCREMENT,
  id_servidor INT NOT NULL,
  id_usuario_asignado INT NULL,
  tipo_alerta VARCHAR(50) NOT NULL,
  descripcion TEXT NULL,
  estado VARCHAR(30) NOT NULL DEFAULT 'ABIERTO',
  fecha_inicio DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_fin DATETIME NULL,
  PRIMARY KEY (id_incidente),
  INDEX idx_incidente_servidor_estado (id_servidor, estado),
  INDEX idx_incidente_usuario_estado (id_usuario_asignado, estado),
  INDEX idx_incidente_fecha_inicio (fecha_inicio),
  CONSTRAINT fk_incidente_servidor
    FOREIGN KEY (id_servidor) REFERENCES servidor (id_servidor)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT fk_incidente_usuario
    FOREIGN KEY (id_usuario_asignado) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
