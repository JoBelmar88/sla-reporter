import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subscription, interval } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { DashboardResumen } from '../../core/models';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { AlertBannerComponent } from '../../shared/components/alert-banner/alert-banner.component';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { AreaChartComponent, ChartPoint } from '../../shared/components/area-chart/area-chart.component';
import { ServerHealthCardComponent } from './components/server-health-card/server-health-card.component';
import { ActiveIncidentsCardComponent } from './components/active-incidents-card/active-incidents-card.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    PageHeaderComponent,
    AlertBannerComponent,
    KpiCardComponent,
    StatusBadgeComponent,
    AreaChartComponent,
    ServerHealthCardComponent,
    ActiveIncidentsCardComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private pollSub?: Subscription;

  data: DashboardResumen | null = null;
  selectedHours = 24;
  loading = false;
  errorMsg = '';

  cpuPoints: ChartPoint[] = [];
  ramPoints: ChartPoint[] = [];

  ngOnInit(): void {
    this.loadData();
    this.pollSub = interval(10000).subscribe(() => this.loadData(true));
  }

  ngOnDestroy(): void {
    this.pollSub?.unsubscribe();
  }

  changeWindow(hours: number): void {
    this.selectedHours = hours;
    this.loadData();
  }

  loadData(silent = false): void {
    if (!silent) this.loading = true;
    this.errorMsg = '';

    this.api.getDashboardResumen(this.selectedHours).subscribe({
      next: (res) => {
        this.data = res;
        this.cpuPoints = res.serie_historica.map((p) => ({
          label: p.minuto.slice(11, 16),
          value: Number(p.cpu_promedio),
        }));
        this.ramPoints = res.serie_historica.map((p) => ({
          label: p.minuto.slice(11, 16),
          value: Number(p.ram_promedio),
        }));
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.errorMsg = err?.error?.message || 'Error al cargar el resumen del dashboard';
      },
    });
  }

  get slaFormatted(): string {
    return this.data ? `${this.data.kpis.tiempo_en_linea_porcentaje.toFixed(2)}%` : '—';
  }

  get slaOk(): boolean {
    return Boolean(this.data && this.data.kpis.tiempo_en_linea_porcentaje >= this.data.kpis.sla_meta);
  }

  get serversBreakdownText(): string {
    if (!this.data) return '';
    const appCount = this.data.servidores.filter((s) => s.tipo_nodo === 'APP').length;
    const dbCount = this.data.servidores.filter((s) => s.tipo_nodo === 'DB').length;
    const otherCount = this.data.servidores.length - appCount - dbCount;
    const parts = [`${appCount} de aplicaciones`, `${dbCount} bases de datos`];
    if (otherCount > 0) parts.push(`${otherCount} otros`);
    return `Nodos: ${parts.join(' · ')}`;
  }
}
