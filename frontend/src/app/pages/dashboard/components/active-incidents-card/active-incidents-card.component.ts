import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Incidente } from '../../../../core/models';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-active-incidents-card',
  standalone: true,
  imports: [CommonModule, RouterLink, StatusBadgeComponent],
  templateUrl: './active-incidents-card.component.html',
  styleUrl: './active-incidents-card.component.css',
})
export class ActiveIncidentsCardComponent {
  @Input() incidentes: Incidente[] = [];
}
