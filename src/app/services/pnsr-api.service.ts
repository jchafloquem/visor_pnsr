import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { PnsrAuthService } from './pnsr-auth.service';
import type { PnsrApiResponse, PnsrProject } from './pnsr.models';

@Injectable({ providedIn: 'root' })
export class PnsrApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(PnsrAuthService);
  private readonly baseUrl = environment.pnsrApiUrl;
  private readonly cache = new Map<string, PnsrProject[] | PnsrProject>();

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  async getMonitoreo(tipo = 1, pageSize = 500): Promise<PnsrProject[]> {
    const cacheKey = `monitoreo:${tipo}:${pageSize}`;
    const cached = this.cache.get(cacheKey);
    if (cached instanceof Array) return cached;

    this.loading.set(true);
    this.error.set(null);
    try {
      const all: PnsrProject[] = [];
      for (let pageNumber = 1; ; pageNumber++) {
        const page = await this.request<PnsrApiResponse>(
          '/pnsr/monitoreo',
          { tipo, pageNumber, pageSize },
        );
        if (!page.success) throw new Error(page.errors?.[0] || 'La API PNSR respondió con un error.');
        const records = Array.isArray(page.data) ? page.data : [];
        all.push(...records);
        if (records.length === 0 || records.length < pageSize) break;
      }
      this.cache.set(cacheKey, all);
      return all;
    } catch (error) {
      this.error.set(this.readError(error));
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  async getProjectDetail(idProyecto: number | string): Promise<PnsrProject | null> {
    const key = String(idProyecto);
    const cached = this.cache.get(`project:${key}`);
    if (cached && !Array.isArray(cached)) return cached;

    this.loading.set(true);
    this.error.set(null);
    try {
      const response = await this.request<PnsrApiResponse>('/pnsr/monitoreo', {
        tipo: 1,
        idProyecto: key,
      });
      const project = response.data?.[0] ?? null;
      if (project) this.cache.set(`project:${key}`, project);
      return project;
    } catch (error) {
      this.error.set(this.readError(error));
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  clearCache(): void {
    this.cache.clear();
  }

  private async request<T>(path: string, params: Record<string, unknown>, retried = false): Promise<T> {
    const token = await this.auth.ensureToken();
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) search.set(key, String(value));
    });

    try {
      return await firstValueFrom(this.http.get<T>(
        `${this.baseUrl}${path}?${search.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } },
      ));
    } catch (error) {
      if (!retried && this.auth.isUnauthorized(error)) {
        await this.auth.login();
        return this.request<T>(path, params, true);
      }
      throw error;
    }
  }

  private readError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { errors?: string[] } | null;
      if (body?.errors?.[0]) return body.errors[0];
      if (error.status === 0) return 'No se pudo conectar con la API PNSR o el proxy no está disponible.';
      if (error.status === 401) return 'La sesión SSP expiró. Vuelva a ingresar sus credenciales.';
      if (error.status === 404) {
        return `La ruta PNSR no existe (HTTP 404): ${error.url ?? '/api/pnsr/pnsr/monitoreo'}.`;
      }
      return `Error PNSR (HTTP ${error.status}).`;
    }
    return error instanceof Error ? error.message : 'Error inesperado al consultar la API PNSR.';
  }
}
