import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface ChartPoint {
  label: string;
  value: number;
}

@Component({
  selector: 'app-area-chart',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './area-chart.component.html',
  styleUrl: './area-chart.component.css',
})
export class AreaChartComponent {
  @Input() points: ChartPoint[] = [];
  @Input() color = '#6366f1';
  @Input() maxVal = 100;
  @Input() threshold: number | null = null;
  @Input() gradientId = 'chartGrad';

  readonly width = 360;
  readonly height = 140;
  readonly padX = 6;
  readonly padY = 10;

  get gridLines(): number[] {
    const innerH = this.height - this.padY * 2;
    return [this.padY, this.padY + innerH * 0.5, this.padY + innerH];
  }

  yForValue(val: number): number {
    const clamped = Math.max(0, Math.min(this.maxVal, val));
    const innerH = this.height - this.padY * 2;
    return this.padY + innerH - (clamped / this.maxVal) * innerH;
  }

  private get coords(): { x: number; y: number }[] {
    if (this.points.length === 0) return [];
    const innerW = this.width - this.padX * 2;
    if (this.points.length === 1) {
      return [
        { x: this.padX, y: this.yForValue(this.points[0].value) },
        { x: this.width - this.padX, y: this.yForValue(this.points[0].value) },
      ];
    }
    return this.points.map((p, idx) => ({
      x: this.padX + (idx / (this.points.length - 1)) * innerW,
      y: this.yForValue(p.value),
    }));
  }

  get linePath(): string {
    const pts = this.coords;
    if (pts.length === 0) return '';
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  }

  get areaPath(): string {
    const pts = this.coords;
    if (pts.length === 0) return '';
    const bottomY = this.height - this.padY;
    const first = pts[0];
    const last = pts[pts.length - 1];
    return `${this.linePath} L ${last.x.toFixed(1)} ${bottomY} L ${first.x.toFixed(1)} ${bottomY} Z`;
  }

  get lastCoords(): { x: number; y: number } | null {
    const pts = this.coords;
    return pts.length > 0 ? pts[pts.length - 1] : null;
  }

  get firstLabel(): string {
    return this.points[0]?.label || '';
  }

  get midLabel(): string {
    if (this.points.length < 3) return '';
    return this.points[Math.floor(this.points.length / 2)]?.label || '';
  }

  get lastLabel(): string {
    return this.points[this.points.length - 1]?.label || '';
  }
}
