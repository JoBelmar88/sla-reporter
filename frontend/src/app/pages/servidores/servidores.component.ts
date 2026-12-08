import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Servidor } from '../../core/models';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { AlertBannerComponent } from '../../shared/components/alert-banner/alert-banner.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import {
  ServidorFormComponent,
  ServidorFormValue,
} from './components/servidor-form/servidor-form.component';

@Component({
  selector: 'app-servidores',
  standalone: true,
  imports: [
    CommonModule,
    PageHeaderComponent,
    AlertBannerComponent,
    StatusBadgeComponent,
    ServidorFormComponent,
  ],
  templateUrl: './servidores.component.html',
  styleUrl: './servidores.component.css',
})
export class ServidoresComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  readonly isAdmin = this.auth.isAdmin();

  servidores: Servidor[] = [];
  showForm = false;
  editingServidor: Servidor | null = null;
  errorMsg = '';
  successMsg = '';

  ngOnInit(): void {
    this.loadServidores();
  }

  loadServidores(): void {
    this.errorMsg = '';
    this.api.getServidores().subscribe({
      next: (list) => (this.servidores = list),
      error: (err) => (this.errorMsg = err?.error?.message || 'Error al listar servidores'),
    });
  }

  toggleCreateForm(): void {
    if (this.showForm && this.editingServidor === null) {
      this.cancelForm();
      return;
    }
    this.editingServidor = null;
    this.showForm = true;
  }

  editarServidor(srv: Servidor): void {
    this.errorMsg = '';
    this.successMsg = '';
    this.editingServidor = srv;
    this.showForm = true;
  }

  cancelForm(): void {
    this.showForm = false;
    this.editingServidor = null;
  }

  guardarServidor(value: ServidorFormValue): void {
    this.errorMsg = '';
    this.successMsg = '';

    if (this.editingServidor) {
      this.api.updateServidor(this.editingServidor.id_servidor, value).subscribe({
        next: (updated) => {
          this.successMsg = `Servidor "${updated.nombre}" actualizado correctamente.`;
          this.cancelForm();
          this.loadServidores();
        },
        error: (err) => (this.errorMsg = err?.error?.message || 'No se pudo actualizar el servidor'),
      });
      return;
    }

    this.api
      .createServidor({
        nombre: value.nombre,
        direccion_ip: value.direccion_ip,
        tipo_nodo: value.tipo_nodo,
      })
      .subscribe({
        next: () => {
          this.successMsg = `Servidor "${value.nombre}" registrado correctamente.`;
          this.cancelForm();
          this.loadServidores();
        },
        error: (err) => (this.errorMsg = err?.error?.message || 'No se pudo registrar el servidor'),
      });
  }
}
