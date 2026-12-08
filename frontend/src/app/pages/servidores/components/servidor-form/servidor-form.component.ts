import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Servidor } from '../../../../core/models';

export interface ServidorFormValue {
  nombre: string;
  direccion_ip: string;
  tipo_nodo: string;
  estado_actual: string;
}

@Component({
  selector: 'app-servidor-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './servidor-form.component.html',
  styleUrl: './servidor-form.component.css',
})
export class ServidorFormComponent implements OnChanges {
  @Input() servidor: Servidor | null = null;
  @Output() save = new EventEmitter<ServidorFormValue>();
  @Output() cancelled = new EventEmitter<void>();

  form: ServidorFormValue = {
    nombre: '',
    direccion_ip: '',
    tipo_nodo: 'APP',
    estado_actual: 'ACTIVO',
  };

  ngOnChanges(): void {
    if (this.servidor) {
      this.form = {
        nombre: this.servidor.nombre,
        direccion_ip: this.servidor.direccion_ip,
        tipo_nodo: this.servidor.tipo_nodo,
        estado_actual: this.servidor.estado_actual,
      };
    } else {
      this.form = {
        nombre: '',
        direccion_ip: '',
        tipo_nodo: 'APP',
        estado_actual: 'ACTIVO',
      };
    }
  }

  onSubmit(): void {
    this.save.emit({ ...this.form });
  }
}
