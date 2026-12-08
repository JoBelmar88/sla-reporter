export interface Usuario {
  id_usuario: number;
  nombre: string;
  email: string;
  rol: string;
  fecha_creacion?: string;
}

export interface LoginResponse {
  token: string;
  usuario: Usuario;
}

export interface Servidor {
  id_servidor: number;
  nombre: string;
  direccion_ip: string;
  tipo_nodo: string;
  estado_actual: string;
  uso_cpu?: number | null;
  uso_ram?: number | null;
  espacio_disco_libre?: number | null;
  uptime?: boolean | null;
  fecha_registro?: string | null;
  ultima_metrica?: string | null;
  incidentes_activos?: number;
}

export interface Metrica {
  id_metrica: number;
  id_servidor: number;
  servidor_nombre?: string;
  tipo_nodo?: string;
  uso_cpu: number;
  uso_ram: number;
  espacio_disco_libre: number;
  uptime: boolean;
  fecha_registro: string;
}

export interface Incidente {
  id_incidente: number;
  id_servidor: number;
  servidor_nombre: string;
  tipo_nodo?: string;
  id_usuario_asignado: number | null;
  usuario_asignado_nombre: string | null;
  tipo_alerta: string;
  descripcion: string | null;
  estado: 'ABIERTO' | 'EN_PROGRESO' | 'RESUELTO' | string;
  fecha_inicio: string;
  fecha_fin: string | null;
  duracion_min: number;
}

export interface SerieHistoricaPunto {
  minuto: string;
  cpu_promedio: number;
  ram_promedio: number;
  disco_libre_promedio: number;
  disponibilidad_porcentaje: number;
}

export interface DashboardResumen {
  ventana_horas: number;
  kpis: {
    tiempo_en_linea_porcentaje: number;
    sla_meta: number;
    alertas_activas: number;
    servidores_totales: number;
    servidores_activos: number;
    cpu_global_actual: number;
    ram_global_actual: number;
  };
  servidores: Servidor[];
  serie_historica: SerieHistoricaPunto[];
  incidentes_activos: Incidente[];
}

export interface SlaServidorResumen {
  id_servidor: number;
  nombre: string;
  direccion_ip: string;
  tipo_nodo: string;
  estado_actual: string;
  total_muestras: number;
  muestras_caidas: number;
  porcentaje_cumplimiento: number;
  tiempo_caida_min: number;
  cumple_sla: boolean;
  cpu_promedio: number;
  ram_promedio: number;
  disco_libre_promedio: number;
}

export interface SlaResumenResponse {
  periodo: { fechaInicio?: string; fechaFin?: string; mes_anio?: string };
  sla_meta: number;
  sla_global: number;
  tiempo_caida_total_min: number;
  servidores: SlaServidorResumen[];
}

export interface HistorialSla {
  id_sla: number;
  id_servidor: number;
  servidor_nombre: string;
  tipo_nodo: string;
  direccion_ip: string;
  mes_anio: string;
  porcentaje_cumplimiento: number;
  tiempo_caida_min: number;
  fecha_calculo: string;
}

export interface SistemaSalud {
  backend: { ok: boolean; uptime_segundos: number };
  prometheus: { ok: boolean; status: number; latencyMs?: number; error?: string };
  almacenamiento_mysql: {
    database: string;
    size_mb: number;
    max_mb: number;
    usage_percent: number;
    warn_threshold_percent: number;
    alert_triggered: boolean;
  };
}

export interface AuditoriaItem {
  id_auditoria: number;
  origen: string;
  nivel: string;
  codigo_error: string | null;
  mensaje: string;
  fecha_evento: string;
}
