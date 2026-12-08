import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { LoginComponent } from './pages/login/login.component';
import { LayoutComponent } from './shared/layout/layout/layout.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';
import { ServidoresComponent } from './pages/servidores/servidores.component';
import { MetricasComponent } from './pages/metricas/metricas.component';
import { IncidentesComponent } from './pages/incidentes/incidentes.component';
import { ReportesComponent } from './pages/reportes/reportes.component';
import { AjustesComponent } from './pages/ajustes/ajustes.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: DashboardComponent },
      { path: 'servidores', component: ServidoresComponent },
      { path: 'metricas', component: MetricasComponent },
      { path: 'incidentes', component: IncidentesComponent },
      { path: 'reportes', component: ReportesComponent },
      { path: 'ajustes', component: AjustesComponent },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
