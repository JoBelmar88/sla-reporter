import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Servidor, Usuario } from '../../../../core/models';

export interface IncidenteFormValue {
  id_servidor: number;
  tipo_alerta: string;
  descripcion: string;
  id_usuario_asignado: number | null;
}

@Component({
  selector: 'app-incidente-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './incidente-form.component.html',
  styleUrl: './incidente-form.component.css',
})
export class IncidenteFormComponent implements OnChanges {
  @Input() servidores: Servidor[] = [];
  @Input() usuarios: Usuario[] = [];
  @Output() create = new EventEmitter<IncidenteFormValue>();

  form: IncidenteFormValue = {
    id_servidor: 1,
    tipo_alerta: 'CPU_ALTA',
    descripcion: '',
    id_usuario_asignado: null,
  };

  ngOnChanges(): void {
    if (this.servidores.length > 0 && !this.servidores.some((s) => s.id_servidor === this.form.id_servidor)) {
      this.form.id_servidor = this.servidores[0].id_servidor;
    }
  }

  onSubmit(): void {
    this.create.emit({ ...this.form });
    this.form.descripcion = '';
  }
}
