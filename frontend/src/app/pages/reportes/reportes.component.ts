import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { HistorialSla, Servidor, SlaResumenResponse } from '../../core/models';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { AlertBannerComponent } from '../../shared/components/alert-banner/alert-banner.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { SlaDonutComponent } from '../../shared/components/sla-donut/sla-donut.component';

@Component({
  selector: 'app-reportes',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PageHeaderComponent,
    AlertBannerComponent,
    StatusBadgeComponent,
    SlaDonutComponent,
  ],
  templateUrl: './reportes.component.html',
  styleUrl: './reportes.component.css',
})
export class ReportesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  readonly canOperate = this.auth.canOperate();

  servidores: Servidor[] = [];
  resumen: SlaResumenResponse | null = null;
  historial: HistorialSla[] = [];

  fechaInicio = `${new Date().toISOString().slice(0, 7)}-01`;
  fechaFin = new Date().toISOString().slice(0, 10);
  selectedServidor: number | null = null;

  loading = false;
  downloading = false;
  recalculating = false;
  errorMsg = '';
  successMsg = '';

  get isRangeValid(): boolean {
    return Boolean(this.fechaInicio && this.fechaFin && this.fechaInicio <= this.fechaFin);
  }

  ngOnInit(): void {
    this.api.getServidores().subscribe({
      next: (list) => (this.servidores = list),
      error: () => {},
    });
    this.loadResumen();
    this.loadHistorial();
  }

  loadResumen(): void {
    if (!this.isRangeValid) return;
    this.loading = true;
    this.errorMsg = '';
    this.api.getSlaResumen(this.fechaInicio, this.fechaFin, this.selectedServidor).subscribe({
      next: (data) => {
        this.resumen = data;
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.errorMsg = err?.error?.message || 'Error al calcular el resumen SLA';
      },
    });
  }

  loadHistorial(): void {
    this.api.getSlaHistorial().subscribe({
      next: (rows) => (this.historial = rows),
      error: () => {},
    });
  }

  recalcularMensual(): void {
    this.recalculating = true;
    this.errorMsg = '';
    this.successMsg = '';
    this.api.recalcularSla().subscribe({
      next: () => {
        this.recalculating = false;
        this.successMsg = 'Historial SLA del mes actual recalculado y guardado en MySQL.';
        this.loadHistorial();
        this.loadResumen();
      },
      error: (err) => {
        this.recalculating = false;
        this.errorMsg = err?.error?.message || 'Error al recalcular SLA mensual';
      },
    });
  }

  exportarPdf(): void {
    if (!this.isRangeValid) return;
    this.downloading = true;
    this.errorMsg = '';
    this.successMsg = '';

    this.api.descargarReportePdf(this.fechaInicio, this.fechaFin, this.selectedServidor).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `reporte-sla_${this.fechaInicio}_a_${this.fechaFin}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        this.downloading = false;
        this.successMsg = 'Reporte PDF generado y descargado exitosamente.';
      },
      error: () => {
        this.downloading = false;
        this.errorMsg = 'No se pudo generar el reporte PDF. Verifique la conexión con el servidor.';
      },
    });
  }
}
