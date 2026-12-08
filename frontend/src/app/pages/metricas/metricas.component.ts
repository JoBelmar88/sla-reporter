import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { Metrica, Servidor } from '../../core/models';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { AlertBannerComponent } from '../../shared/components/alert-banner/alert-banner.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { AreaChartComponent, ChartPoint } from '../../shared/components/area-chart/area-chart.component';

@Component({
  selector: 'app-metricas',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PageHeaderComponent,
    AlertBannerComponent,
    StatusBadgeComponent,
    AreaChartComponent,
  ],
  templateUrl: './metricas.component.html',
  styleUrl: './metricas.component.css',
})
export class MetricasComponent implements OnInit {
  private readonly api = inject(ApiService);

  servidores: Servidor[] = [];
  metricas: Metrica[] = [];
  selectedServidor: number | null = null;
  fechaInicio = new Date().toISOString().slice(0, 10);
  fechaFin = new Date().toISOString().slice(0, 10);
  loading = false;
  errorMsg = '';

  cpuPoints: ChartPoint[] = [];
  ramPoints: ChartPoint[] = [];
  diskPoints: ChartPoint[] = [];

  ngOnInit(): void {
    this.api.getServidores().subscribe({
      next: (list) => (this.servidores = list),
      error: () => {},
    });
    this.loadMetricas();
  }

  loadMetricas(): void {
    if (this.fechaInicio && this.fechaFin && this.fechaInicio > this.fechaFin) {
      this.errorMsg = 'La fecha de inicio no puede ser mayor que la fecha de término.';
      return;
    }

    this.errorMsg = '';
    this.loading = true;

    this.api
      .getMetricas({
        id_servidor: this.selectedServidor,
        fechaInicio: this.fechaInicio,
        fechaFin: this.fechaFin,
        limit: 150,
      })
      .subscribe({
        next: (rows) => {
          this.metricas = rows;
          const ordered = [...rows].reverse();

          if (this.selectedServidor) {
            this.cpuPoints = ordered.map((r) => ({
              label: r.fecha_registro.slice(11, 16),
              value: Number(r.uso_cpu),
            }));
            this.ramPoints = ordered.map((r) => ({
              label: r.fecha_registro.slice(11, 16),
              value: Number(r.uso_ram),
            }));
            this.diskPoints = ordered.map((r) => ({
              label: r.fecha_registro.slice(11, 16),
              value: Number(r.espacio_disco_libre),
            }));
          } else {
            const buckets = new Map<string, { cpu: number; ram: number; disk: number; count: number }>();
            for (const r of ordered) {
              const minuteKey = r.fecha_registro.slice(0, 16);
              const entry = buckets.get(minuteKey) || { cpu: 0, ram: 0, disk: 0, count: 0 };
              entry.cpu += Number(r.uso_cpu);
              entry.ram += Number(r.uso_ram);
              entry.disk += Number(r.espacio_disco_libre);
              entry.count += 1;
              buckets.set(minuteKey, entry);
            }
            const entries = Array.from(buckets.entries());
            this.cpuPoints = entries.map(([k, v]) => ({
              label: k.slice(11, 16),
              value: Number((v.cpu / v.count).toFixed(2)),
            }));
            this.ramPoints = entries.map(([k, v]) => ({
              label: k.slice(11, 16),
              value: Number((v.ram / v.count).toFixed(2)),
            }));
            this.diskPoints = entries.map(([k, v]) => ({
              label: k.slice(11, 16),
              value: Number((v.disk / v.count).toFixed(2)),
            }));
          }

          this.loading = false;
        },
        error: (err) => {
          this.loading = false;
          this.errorMsg = err?.error?.message || 'Error al cargar métricas';
        },
      });
  }
}
