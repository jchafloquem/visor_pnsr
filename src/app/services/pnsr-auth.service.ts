import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import type { PnsrLoginResponse } from './pnsr.models';

@Injectable({ providedIn: 'root' })
export class PnsrAuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.pnsrApiUrl;
  readonly token = signal<string | null>(null);
  readonly expiresAt = signal<string | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private credentials: { usuario: string; clave: string } | null = null;

  async login(usuario?: string, clave?: string): Promise<PnsrLoginResponse> {
    if (usuario !== undefined || clave !== undefined) {
      const normalizedUsuario = usuario?.trim() ?? '';
      if (!normalizedUsuario || !clave) {
        const message = 'Ingrese su usuario y contraseña SSP.';
        this.error.set(message);
        throw new Error(message);
      }
      this.credentials = { usuario: normalizedUsuario, clave };
    }

    if (!this.credentials) {
      const message = 'Ingrese su usuario y contraseña SSP para iniciar sesión.';
      this.error.set(message);
      throw new Error(message);
    }

    this.loading.set(true);
    this.error.set(null);
    try {
      const response = await firstValueFrom(
        this.http.post<PnsrLoginResponse>(`${this.baseUrl}/auth/login`, this.credentials),
      );
      if (!response.success || !response.data?.token) {
        throw new Error(response.errors?.[0] || 'La autenticación PNSR no devolvió un token.');
      }
      this.token.set(response.data.token);
      this.expiresAt.set(response.data.expiresAt);
      return response;
    } catch (error) {
      const message = this.readError(error);
      this.error.set(message);
      throw new Error(message, { cause: error });
    } finally {
      this.loading.set(false);
    }
  }

  needsLogin(): boolean {
    const expiresAt = this.expiresAt();
    if (!this.token()) return true;
    if (!expiresAt) return false;
    const expires = Date.parse(expiresAt);
    return !Number.isFinite(expires) || expires - Date.now() < 60_000;
  }

  async ensureToken(): Promise<string> {
    if (this.needsLogin()) await this.login();
    const token = this.token();
    if (!token) throw new Error('No fue posible obtener un token PNSR.');
    return token;
  }

  logout(): void {
    this.token.set(null);
    this.expiresAt.set(null);
    this.error.set(null);
    this.credentials = null;
  }

  private readError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { errors?: string[]; message?: string } | null;
      if (body?.errors?.[0]) return body.errors[0];
      if (body?.message) return body.message;
      if (error.status === 0) return 'No se pudo conectar con el API SSP.';
      if (error.status === 401) return 'Usuario o clave SSP incorrectos.';
      if (error.status === 404) return 'No se encontró la ruta de autenticación PNSR.';
      if (error.status === 502) {
        return 'HTTP 502: el proxy local o la API SSP no está disponible. Si usas ng serve, inicia también npm run start:pnsr-proxy y verifica http://localhost:4201/api/pnsr/health; alternativamente, detén ng serve y usa npm start con el puerto 4200 libre. En Netlify, verifica /api/pnsr/health y los logs de la función pnsr-api. La URL SSP ya tiene un valor predeterminado; define PNSR_API_BASE_URL solo si necesitas sobrescribirlo.';
      }
      return `Error al autenticar con SSP (HTTP ${error.status}).`;
    }
    return error instanceof Error ? error.message : 'Error inesperado al autenticar con SSP.';
  }

  isUnauthorized(error: unknown): boolean {
    return error instanceof HttpErrorResponse && error.status === 401;
  }
}
