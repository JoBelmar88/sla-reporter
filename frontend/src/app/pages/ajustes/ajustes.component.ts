import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { AuditoriaItem, SistemaSalud, Usuario } from '../../core/models';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { AlertBannerComponent } from '../../shared/components/alert-banner/alert-banner.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import {
  CreateUsuarioPayload,
  UsersManagementComponent,
} from './components/users-management/users-management.component';

@Component({
  selector: 'app-ajustes',
  standalone: true,
  imports: [
    CommonModule,
    PageHeaderComponent,
    AlertBannerComponent,
    StatusBadgeComponent,
    UsersManagementComponent,
  ],
  templateUrl: './ajustes.component.html',
  styleUrl: './ajustes.component.css',
})
export class AjustesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  readonly isAdmin = this.auth.isAdmin();
  readonly canOperate = this.auth.canOperate();
  readonly currentUserId = this.auth.getUser()?.id_usuario ?? null;

  salud: SistemaSalud | null = null;
  auditoria: AuditoriaItem[] = [];
  usuarios: Usuario[] = [];
  errorMsg = '';
  successMsg = '';

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.api.getSistemaSalud().subscribe({
      next: (s) => (this.salud = s),
      error: (err) => (this.errorMsg = err?.error?.message || 'Error al obtener salud del sistema'),
    });
    this.api.getAuditoria().subscribe({
      next: (rows) => (this.auditoria = rows),
      error: () => {},
    });
    if (this.isAdmin) {
      this.api.getUsuarios().subscribe({
        next: (rows) => (this.usuarios = rows),
        error: () => {},
      });
    }
  }

  crearUsuario(payload: CreateUsuarioPayload): void {
    this.errorMsg = '';
    this.successMsg = '';
    this.api.createUsuario(payload).subscribe({
      next: (created) => {
        this.successMsg = `Usuario "${created.nombre}" (${created.rol}) creado correctamente.`;
        this.loadAll();
      },
      error: (err) => (this.errorMsg = err?.error?.message || 'No se pudo crear el usuario'),
    });
  }

  cambiarRol(event: { usuario: Usuario; rol: string }): void {
    this.errorMsg = '';
    this.successMsg = '';
    this.api.updateUsuarioRol(event.usuario.id_usuario, event.rol).subscribe({
      next: () => {
        this.successMsg = `Rol de "${event.usuario.nombre}" actualizado a ${event.rol}.`;
        this.loadAll();
      },
      error: (err) => {
        this.errorMsg = err?.error?.message || 'No se pudo actualizar el rol';
        this.loadAll();
      },
    });
  }

  forzarRecoleccion(): void {
    this.errorMsg = '';
    this.successMsg = '';
    this.api.forzarRecoleccion().subscribe({
      next: (res) => {
        this.successMsg = res.message;
        this.loadAll();
      },
      error: (err) => (this.errorMsg = err?.error?.message || 'Error al recolectar'),
    });
  }

  ejecutarDepuracion(): void {
    this.errorMsg = '';
    this.successMsg = '';
    this.api.ejecutarDepuracion().subscribe({
      next: (res) => {
        this.successMsg = res.message;
        this.loadAll();
      },
      error: (err) => (this.errorMsg = err?.error?.message || 'Error al depurar'),
    });
  }
}
