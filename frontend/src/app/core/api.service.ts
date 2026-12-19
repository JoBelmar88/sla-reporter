import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  AuditoriaItem,
  DashboardResumen,
  HistorialSla,
  Incidente,
  Metrica,
  Servidor,
  SistemaSalud,
  SlaResumenResponse,
  Usuario,
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  getDashboardResumen(horas = 24): Observable<DashboardResumen> {
    return this.http.get<DashboardResumen>('/api/dashboard/resumen', {
      params: new HttpParams().set('horas', String(horas)),
    });
  }

  getServidores(): Observable<Servidor[]> {
    return this.http.get<Servidor[]>('/api/servidores');
  }

  createServidor(payload: {
    nombre: string;
    direccion_ip: string;
    tipo_nodo: string;
  }): Observable<Servidor> {
    return this.http.post<Servidor>('/api/servidores', payload);
  }

  updateServidor(
    id: number,
    payload: {
      nombre?: string;
      direccion_ip?: string;
      tipo_nodo?: string;
      estado_actual?: string;
    }
  ): Observable<Servidor> {
    return this.http.put<Servidor>(`/api/servidores/${id}`, payload);
  }

  getMetricas(filters: {
    id_servidor?: number | null;
    fechaInicio?: string;
    fechaFin?: string;
    limit?: number;
  }): Observable<Metrica[]> {
    let params = new HttpParams();
    if (filters.id_servidor) params = params.set('id_servidor', String(filters.id_servidor));
    if (filters.fechaInicio) params = params.set('fechaInicio', filters.fechaInicio);
    if (filters.fechaFin) params = params.set('fechaFin', filters.fechaFin);
    if (filters.limit) params = params.set('limit', String(filters.limit));
    return this.http.get<Metrica[]>('/api/metricas', { params });
  }

  getIncidentes(filters: {
    estado?: string;
    id_servidor?: number | null;
    id_usuario_asignado?: number | 'SIN_ASIGNAR' | null;
  }): Observable<Incidente[]> {
    let params = new HttpParams();
    if (filters.estado) params = params.set('estado', filters.estado);
    if (filters.id_servidor) params = params.set('id_servidor', String(filters.id_servidor));
    if (filters.id_usuario_asignado !== undefined && filters.id_usuario_asignado !== null) {
      params = params.set('id_usuario_asignado', String(filters.id_usuario_asignado));
    }
    return this.http.get<Incidente[]>('/api/incidentes', { params });
  }

  createIncidente(payload: {
    id_servidor: number;
    tipo_alerta: string;
    descripcion: string;
    id_usuario_asignado?: number | null;
  }): Observable<Incidente> {
    return this.http.post<Incidente>('/api/incidentes', payload);
  }

  updateIncidente(
    id: number,
    payload: { estado?: string; id_usuario_asignado?: number | null; descripcion?: string }
  ): Observable<Incidente> {
    return this.http.patch<Incidente>(`/api/incidentes/${id}`, payload);
  }

  cerrarIncidente(id: number, notaCierre?: string): Observable<Incidente> {
    return this.http.patch<Incidente>(`/api/incidentes/${id}/cerrar`, {
      nota_cierre: notaCierre || undefined,
    });
  }

  getSlaResumen(fechaInicio: string, fechaFin: string, idServidor?: number | null): Observable<SlaResumenResponse> {
    let params = new HttpParams()
      .set('fechaInicio', fechaInicio)
      .set('fechaFin', fechaFin);
    if (idServidor) params = params.set('id_servidor', String(idServidor));
    return this.http.get<SlaResumenResponse>('/api/sla/resumen', { params });
  }

  getSlaHistorial(mesAnio?: string): Observable<HistorialSla[]> {
    let params = new HttpParams();
    if (mesAnio) params = params.set('mes_anio', mesAnio);
    return this.http.get<HistorialSla[]>('/api/sla/historial', { params });
  }

  recalcularSla(mesAnio?: string): Observable<unknown> {
    return this.http.post('/api/sla/recalcular', mesAnio ? { mes_anio: mesAnio } : {});
  }

  descargarReportePdf(fechaInicio: string, fechaFin: string, idServidor?: number | null): Observable<Blob> {
    let params = new HttpParams()
      .set('fechaInicio', fechaInicio)
      .set('fechaFin', fechaFin);
    if (idServidor) params = params.set('id_servidor', String(idServidor));
    return this.http.get('/api/reportes/sla/pdf', {
      params,
      responseType: 'blob',
    });
  }

  getUsuarios(): Observable<Usuario[]> {
    return this.http.get<Usuario[]>('/api/usuarios');
  }

  createUsuario(payload: {
    nombre: string;
    email: string;
    password: string;
    rol: string;
  }): Observable<Usuario> {
    return this.http.post<Usuario>('/api/usuarios', payload);
  }

  updateUsuarioRol(id: number, rol: string): Observable<Usuario> {
    return this.http.patch<Usuario>(`/api/usuarios/${id}/rol`, { rol });
  }

  getSistemaSalud(): Observable<SistemaSalud> {
    return this.http.get<SistemaSalud>('/api/sistema/salud');
  }

  getAuditoria(limit = 50): Observable<AuditoriaItem[]> {
    return this.http.get<AuditoriaItem[]>('/api/sistema/auditoria', {
      params: new HttpParams().set('limit', String(limit)),
    });
  }

  forzarRecoleccion(): Observable<{ message: string }> {
    return this.http.post<{ message: string }>('/api/sistema/recolectar', {});
  }

  ejecutarDepuracion(): Observable<{ message: string }> {
    return this.http.post<{ message: string }>('/api/sistema/depurar', {});
  }
}
