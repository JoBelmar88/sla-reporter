import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Servidor } from '../../../../core/models';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-server-health-card',
  standalone: true,
  imports: [CommonModule, RouterLink, StatusBadgeComponent],
  templateUrl: './server-health-card.component.html',
  styleUrl: './server-health-card.component.css',
})
export class ServerHealthCardComponent {
  @Input() servidores: Servidor[] = [];
}
