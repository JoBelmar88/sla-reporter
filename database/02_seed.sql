-- ==========================================================
-- SLA Reporter - Datos Iniciales (Seed)
-- Pre-carga los 5 nodos simulados y un usuario administrador base
-- ==========================================================

SET NAMES utf8mb4;

-- ----------------------------------------------------------
-- 1. Nodos críticos simulados (coinciden con docker-compose.yml y prometheus.yml)
-- ----------------------------------------------------------
INSERT IGNORE INTO servidor (nombre, direccion_ip, tipo_nodo, estado_actual) VALUES
  ('app-wms',       'app-wms:9100',       'APP', 'ACTIVO'),
  ('app-tracking',  'app-tracking:9100',  'APP', 'ACTIVO'),
  ('app-ruteo',     'app-ruteo:9100',     'APP', 'ACTIVO'),
  ('db-inventario', 'db-inventario:9104', 'DB',  'ACTIVO'),
  ('db-clientes',   'db-clientes:9104',   'DB',  'ACTIVO');

-- ----------------------------------------------------------
-- 2. Usuario inicial de desarrollo
--    NOTA: Reemplazar password_hash con un hash bcrypt real al implementar autenticación en el backend.
-- ----------------------------------------------------------
INSERT IGNORE INTO usuario (nombre, email, password_hash, rol) VALUES
  ('Administrador SLA', 'admin@slareporter.local', 'PENDING_BCRYPT_HASH_REPLACE_IN_BACKEND', 'ADMIN');
