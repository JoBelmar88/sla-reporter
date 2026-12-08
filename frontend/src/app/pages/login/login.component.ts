import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { AlertBannerComponent } from '../../shared/components/alert-banner/alert-banner.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, AlertBannerComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  isRegisterMode = false;
  loading = false;
  errorMsg = '';
  successMsg = '';

  identificador = 'admin@slareporter.local';
  password = '';

  regNombre = '';
  regEmail = '';
  regPassword = '';

  toggleMode(): void {
    this.isRegisterMode = !this.isRegisterMode;
    this.errorMsg = '';
    this.successMsg = '';
  }

  onLogin(): void {
    this.errorMsg = '';
    this.successMsg = '';
    this.loading = true;

    this.auth.login(this.identificador, this.password).subscribe({
      next: () => {
        this.loading = false;
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.loading = false;
        this.errorMsg = err?.error?.message || 'Credenciales inválidas. Verifique sus datos.';
      },
    });
  }

  onRegister(): void {
    this.errorMsg = '';
    this.successMsg = '';
    this.loading = true;

    this.auth.register(this.regNombre, this.regEmail, this.regPassword).subscribe({
      next: () => {
        this.loading = false;
        this.identificador = this.regEmail;
        this.password = '';
        this.isRegisterMode = false;
        this.successMsg = 'Cuenta creada correctamente. Ya puede iniciar sesión.';
      },
      error: (err) => {
        this.loading = false;
        this.errorMsg = err?.error?.message || 'No se pudo completar el registro.';
      },
    });
  }
}
