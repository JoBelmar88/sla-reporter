import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { LoginResponse, Usuario } from './models';

const TOKEN_KEY = 'sla_reporter_token';
const USER_KEY = 'sla_reporter_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  login(identificador: string, password: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>('/api/auth/login', { identificador, password })
      .pipe(
        tap((res) => {
          localStorage.setItem(TOKEN_KEY, res.token);
          localStorage.setItem(USER_KEY, JSON.stringify(res.usuario));
        })
      );
  }

  register(nombre: string, email: string, password: string): Observable<Usuario> {
    return this.http.post<Usuario>('/api/auth/register', { nombre, email, password });
  }

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  getUser(): Usuario | null {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Usuario;
    } catch {
      return null;
    }
  }

  hasRole(...roles: string[]): boolean {
    const rol = this.getUser()?.rol;
    return Boolean(rol && roles.includes(rol));
  }

  isAdmin(): boolean {
    return this.hasRole('ADMIN');
  }

  canOperate(): boolean {
    return this.hasRole('ADMIN', 'OPERADOR');
  }

  isAuthenticated(): boolean {
    return Boolean(this.getToken());
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.router.navigate(['/login']);
  }
}
