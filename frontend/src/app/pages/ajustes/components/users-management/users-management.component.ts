import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Usuario } from '../../../../core/models';

export interface CreateUsuarioPayload {
  nombre: string;
  email: string;
  password: string;
  rol: string;
}

@Component({
  selector: 'app-users-management',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './users-management.component.html',
  styleUrl: './users-management.component.css',
})
export class UsersManagementComponent {
  @Input() usuarios: Usuario[] = [];
  @Input() currentUserId: number | null = null;
  @Output() createUser = new EventEmitter<CreateUsuarioPayload>();
  @Output() roleChange = new EventEmitter<{ usuario: Usuario; rol: string }>();

  showForm = false;
  form: CreateUsuarioPayload = {
    nombre: '',
    email: '',
    password: '',
    rol: 'OPERADOR',
  };

  onCreate(): void {
    this.createUser.emit({ ...this.form });
    this.form = { nombre: '', email: '', password: '', rol: 'OPERADOR' };
    this.showForm = false;
  }

  onRoleChange(usuario: Usuario, rol: string): void {
    this.roleChange.emit({ usuario, rol });
  }
}
