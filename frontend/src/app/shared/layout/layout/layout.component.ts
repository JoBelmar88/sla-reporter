import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Subscription, interval } from 'rxjs';
import { AuthService } from '../../../core/auth.service';
import { ApiService } from '../../../core/api.service';
import { Usuario } from '../../../core/models';
import { TopbarComponent } from '../topbar/topbar.component';
import { SidebarComponent } from '../sidebar/sidebar.component';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, TopbarComponent, SidebarComponent],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.css',
})
export class LayoutComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private alertsPollSub?: Subscription;

  user: Usuario | null = null;
  activeAlerts = 0;

  ngOnInit(): void {
    this.user = this.auth.getUser();
    this.refreshAlertsCount();
    this.alertsPollSub = interval(15000).subscribe(() => this.refreshAlertsCount());
  }

  ngOnDestroy(): void {
    this.alertsPollSub?.unsubscribe();
  }

  private refreshAlertsCount(): void {
    this.api.getIncidentes({ estado: 'ACTIVOS' }).subscribe({
      next: (list) => (this.activeAlerts = list.length),
      error: () => {},
    });
  }

  logout(): void {
    this.auth.logout();
  }
}
