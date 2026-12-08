import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-sla-donut',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './sla-donut.component.html',
  styleUrl: './sla-donut.component.css',
})
export class SlaDonutComponent {
  @Input() title = 'SLA Global del Período';
  @Input() percentage = 100;
  @Input() target = 99.9;
  @Input() downtimeMinutes = 0;

  readonly circumference = 2 * Math.PI * 54;

  get offset(): number {
    const pct = Math.max(0, Math.min(100, this.percentage));
    return this.circumference * (1 - pct / 100);
  }

  get strokeColor(): string {
    return this.percentage >= this.target ? '#16a34a' : '#dc2626';
  }
}
