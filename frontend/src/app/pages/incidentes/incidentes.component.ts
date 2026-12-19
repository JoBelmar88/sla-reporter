import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Incidente, Servidor, Usuario } from '../../core/models';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { AlertBannerComponent } from '../../shared/components/alert-banner/alert-banner.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import {
  IncidenteFormComponent,
  IncidenteFormValue,
} from './components/incidente-form/incidente-form.component';
import { IncidenteClosePanelComponent } from './components/incidente-close-panel/incidente-close-panel.component';

@Component({
  selector: 'app-incidentes',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PageHeaderComponent,
    AlertBannerComponent,
    StatusBadgeComponent,
    IncidenteFormComponent,
    IncidenteClosePanelComponent,
  ],
  templateUrl: './incidentes.component.html',
  styleUrl: './incidentes.component.css',
})
export class IncidentesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  readonly canOperate = this.auth.canOperate();
  readonly currentUserId: number | null = this.auth.getUser()?.id_usuario ?? null;

  incidentes: Incidente[] = [];
  servidores: Servidor[] = [];
  usuarios: Usuario[] = [];

  filtroEstado = '';
  filtroServidor: number | null = null;
  filtroUsuario: number | 'SIN_ASIGNAR' | null = this.currentUserId;
  showForm = false;
  closingIncident: Incidente | null = null;
  errorMsg = '';
  successMsg = '';

  ngOnInit(): void {
    this.api.getServidores().subscribe({
      next: (list) => (this.servidores = list),
      error: () => {},
    });
    this.api.getUsuarios().subscribe({
      next: (list) => (this.usuarios = list),
      error: () => {},
    });
    this.loadIncidentes();
  }

  loadIncidentes(): void {
    this.errorMsg = '';
    this.api
      .getIncidentes({
        estado: this.filtroEstado,
        id_servidor: this.filtroServidor,
        id_usuario_asignado: this.filtroUsuario,
      })
      .subscribe({
        next: (rows) => (this.incidentes = rows),
        error: (err) => (this.errorMsg = err?.error?.message || 'Error al cargar incidentes'),
      });
  }

  crearIncidente(payload: IncidenteFormValue): void {
    this.errorMsg = '';
    this.successMsg = '';
    this.api.createIncidente(payload).subscribe({
      next: () => {
        this.successMsg = 'Incidente creado correctamente.';
        this.showForm = false;
        this.loadIncidentes();
      },
      error: (err) => (this.errorMsg = err?.error?.message || 'No se pudo crear el incidente'),
    });
  }

  asignarUsuario(inc: Incidente, idUsuario: number | null): void {
    this.api.updateIncidente(inc.id_incidente, { id_usuario_asignado: idUsuario }).subscribe({
      next: () => this.loadIncidentes(),
      error: (err) => (this.errorMsg = err?.error?.message || 'Error al asignar técnico'),
    });
  }

  cambiarEstado(inc: Incidente, estado: string): void {
    this.api.updateIncidente(inc.id_incidente, { estado }).subscribe({
      next: () => this.loadIncidentes(),
      error: (err) => (this.errorMsg = err?.error?.message || 'Error al actualizar estado'),
    });
  }

  abrirCierre(inc: Incidente): void {
    this.errorMsg = '';
    this.successMsg = '';
    this.closingIncident = inc;
  }

  cancelarCierre(): void {
    this.closingIncident = null;
  }

  confirmarCierre(notaCierre?: string): void {
    if (!this.closingIncident) return;
    const target = this.closingIncident;
    this.api.cerrarIncidente(target.id_incidente, notaCierre).subscribe({
      next: () => {
        this.successMsg = `Incidente #${target.id_incidente} marcado como RESUELTO.`;
        this.cancelarCierre();
        this.loadIncidentes();
      },
      error: (err) => (this.errorMsg = err?.error?.message || 'Error al cerrar incidente'),
    });
  }
}
