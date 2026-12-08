import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

export type BadgeVariant = 'success' | 'danger' | 'warning' | 'info' | 'neutral';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './status-badge.component.html',
  styleUrl: './status-badge.component.css',
})
export class StatusBadgeComponent {
  @Input() label = '';
  @Input() variant?: BadgeVariant;
  @Input() dot = false;

  get resolvedVariant(): BadgeVariant {
    if (this.variant) return this.variant;

    const normalized = (this.label || '').toUpperCase().trim();
    if (['ACTIVO', 'RESUELTO', 'CUMPLE', 'UP', 'OPERATIVO', 'CONECTADO'].includes(normalized)) {
      return 'success';
    }
    if (['CRITICO', 'EN_PROGRESO', 'WARN'].includes(normalized)) {
      return 'warning';
    }
    if (['MANTENCION', 'INFO', 'APP', 'DB'].includes(normalized)) {
      return 'info';
    }
    if (['CAIDO', 'ABIERTO', 'INCUMPLE', 'DOWN', 'ERROR', 'SIN CONEXIÓN'].includes(normalized)) {
      return 'danger';
    }
    return 'neutral';
  }
}
