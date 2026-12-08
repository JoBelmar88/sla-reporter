# SLA Reporter

Plataforma centralizada de **observabilidad, gestión de incidentes y reportería ejecutiva de SLA** para infraestructura TI crítica (Empresa de Servicios Logísticos S.A.).

---

## Arquitectura del Stack (8 contenedores Docker)

| Servicio | Tecnología | Puerto local | Descripción |
| :--- | :--- | :--- | :--- |
| `frontend` | Angular 18 + Nginx | `80` (`FRONTEND_PORT`) | SPA del dashboard y proxy inverso `/api/*` hacia el backend |
| `backend` | Node.js 20 + Express | `3000` (`BACKEND_PORT`) | API REST JWT/RBAC, recolector PromQL cada 10 s, motor SLA, PDF y retención |
| `mysql` | MySQL 8.0 | `3306` (`MYSQL_PORT`) | Persistencia relacional (`servidor`, `metrica`, `incidente`, `historial_sla`, `usuario`, `auditoria_sistema`) |
| `prometheus` | Prometheus | `9090` | Scraping cada 10 s de métricas de los 5 nodos simulados |
| `app-wms`, `app-tracking`, `app-ruteo` | Node.js 20 (Simulador) | Interno `9100` | Nodos simulados de aplicaciones (`/metrics`, `/health`, `/simulate`) |
| `db-inventario`, `db-clientes` | Node.js 20 (Simulador) | Interno `9104` | Nodos simulados de bases de datos (`/metrics`, `/health`, `/simulate`) |

---

## Requisitos Previos

- **Docker Desktop** (Windows AMD64 / macOS / Linux) con **Docker Compose v2** (`docker compose`).
- *(Opcional para desarrollo local fuera de Docker)* **Node.js 20+**.

---

## Puesta en Marcha Rápida

1. Copia el archivo de variables de entorno de ejemplo (si aún no existe `.env`):
   ```powershell
   Copy-Item .env.example .env
   ```
2. Levanta todos los contenedores (reconstruyendo imágenes tras cambios):
   ```powershell
   docker compose up -d --build
   ```
3. Verifica que los servicios estén arriba:
   - **Aplicación Web (Frontend):** http://localhost
   - **Salud del Backend:** http://localhost:3000/api/health
   - **Prometheus Targets:** http://localhost:9090/targets

### Credenciales Iniciales (Desarrollo)
- **Correo:** `admin@slareporter.local`
- **Contraseña:** `admin123`
- **Rol:** `ADMIN`

> Puedes personalizar estas credenciales y los umbrales SLA editando `.env` antes de iniciar.

---

## Roles y Permisos (RBAC)

| Rol | Capacidades |
| :--- | :--- |
| **`GERENCIA`** | Solo lectura en Dashboard, Servidores, Métricas, Incidentes, Salud/Auditoría y descarga de Reportes PDF SLA. |
| **`OPERADOR`** | Todo lo de `GERENCIA` + crear/asignar/atender/resolver incidentes (con nota de cierre), forzar recolección y recalcular SLA mensual. |
| **`ADMIN`** | Todo lo de `OPERADOR` + crear/editar servidores, ejecutar depuración/retención de BD y crear/modificar roles de usuarios desde **Ajustes**. |

> El registro público (`/api/auth/register`) siempre asigna el rol `OPERADOR` por seguridad.

---

## Principales Endpoints de la API

- **Públicos:** `GET /api/health`, `POST /api/auth/login`, `POST /api/auth/register`
- **Autenticados (JWT Bearer):**
  - `GET /api/auth/me`
  - `GET /api/dashboard/resumen?horas=24`
  - `GET/POST/PUT /api/servidores`
  - `GET /api/metricas?id_servidor=&fechaInicio=&fechaFin=&limit=`
  - `GET/POST/PATCH /api/incidentes`, `PATCH /api/incidentes/:id/cerrar`
  - `GET /api/sla/resumen`, `GET /api/sla/historial`, `POST /api/sla/recalcular`
  - `GET /api/reportes/sla/pdf?fechaInicio=YYYY-MM-DD&fechaFin=YYYY-MM-DD`
  - `GET/POST /api/usuarios`, `PATCH /api/usuarios/:id/rol`
  - `GET /api/sistema/salud`, `GET /api/sistema/auditoria`, `POST /api/sistema/recolectar`, `POST /api/sistema/depurar`

---

## Guía de Pruebas y Demo de Incidentes

### 1. Pruebas unitarias del backend
Se pueden ejecutar dentro del contenedor backend (o localmente tras `npm install` en `backend/`):
```powershell
docker compose exec backend npm test
```

### 2. Pruebas E2E / Smoke QA contra el stack en vivo
Valida salud, autenticación JWT (`401`), bloqueo RBAC (`403`), dashboard, cálculo SLA y generación de PDF (`%PDF-` y `400` en fechas inválidas):
```powershell
node backend/scripts/qa-smoke.js
```

### 3. Simular una alerta de CPU / RAM / Disco en vivo (RF-04)
Dispara una sobrecarga sostenida en `app-wms` desde la red Docker:
```powershell
docker compose exec app-wms wget -qO- "http://127.0.0.1:9100/simulate?cpu=95&ram=92&diskFree=10"
```
Tras 2 ciclos consecutivos (~20 segundos), el nodo pasará a `CRITICO` y se abrirán incidentes automáticos en el Dashboard y en **Incidentes**. Para normalizarlo:
```powershell
docker compose exec app-wms wget -qO- "http://127.0.0.1:9100/simulate/reset"
```

### 4. Simular caída de un nodo o de Prometheus (RNF-04)
- **Caída de nodo:** `docker compose stop app-ruteo` (genera alerta `NODO_CAIDO` y baja el SLA); restaurar con `docker compose start app-ruteo`.
- **Fallo de Prometheus:** `docker compose stop prometheus` (el backend registra el fallo en `auditoria_sistema` sin caerse); restaurar con `docker compose start prometheus`.

---

## Estructura del Proyecto

```text
sla-reporter/
├── backend/         # API Express, CronJobs (telemetría y retención), PDF, tests y QA
├── database/        # Esquema MySQL (01_schema.sql), seed (02_seed.sql) y auditoría (03_auditoria.sql)
├── frontend/        # SPA Angular 18 + Nginx reverse proxy
├── prometheus/      # Configuración de scraping (prometheus.yml)
├── simulator/       # Simulador liviano de métricas Prometheus para los 5 nodos
├── docker-compose.yml
└── .env.example
```
