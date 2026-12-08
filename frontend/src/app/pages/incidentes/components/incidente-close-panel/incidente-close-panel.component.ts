import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Incidente } from '../../../../core/models';

@Component({
  selector: 'app-incidente-close-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './incidente-close-panel.component.html',
  styleUrl: './incidente-close-panel.component.css',
})
export class IncidenteClosePanelComponent implements OnChanges {
  @Input({ required: true }) incidente!: Incidente;
  @Output() confirm = new EventEmitter<string | undefined>();
  @Output() cancelled = new EventEmitter<void>();

  notaCierre = '';

  ngOnChanges(): void {
    this.notaCierre = '';
  }

  onConfirm(): void {
    this.confirm.emit(this.notaCierre.trim() || undefined);
  }
}
