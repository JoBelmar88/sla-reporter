import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BadgeVariant, StatusBadgeComponent } from '../status-badge/status-badge.component';

@Component({
  selector: 'app-kpi-card',
  standalone: true,
  imports: [CommonModule, StatusBadgeComponent],
  templateUrl: './kpi-card.component.html',
  styleUrl: './kpi-card.component.css',
})
export class KpiCardComponent {
  @Input({ required: true }) label = '';
  @Input({ required: true }) value = '';
  @Input() subtitle = '';
  @Input() badgeLabel = '';
  @Input() badgeVariant: BadgeVariant = 'info';
  @Input() badgeDot = false;
  @Input() tone: 'default' | 'success' | 'danger' | 'primary' = 'default';
}
