import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import type { PnsrApiResponse, PnsrProject } from './pnsr.models';

@Injectable({ providedIn: 'root' })
export class PnsrApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.pnsrApiUrl;
  private readonly cache = new Map<string, PnsrProject[] | PnsrProject>();

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  async getMonitoreo(tipo = 1): Promise<PnsrProject[]> {
    const cacheKey = `monitoreo:${tipo}`;
    const cached = this.cache.get(cacheKey);
    if (cached instanceof Array) return cached;

    this.loading.set(true);
    this.error.set(null);
    try {
      const response = await this.request<PnsrApiResponse>('/pnsr/monitoreo', { tipo });
      if (!response.success) throw new Error(response.errors?.[0] || 'La API PNSR respondió con un error.');
      const projects = Array.isArray(response.data) ? response.data : [];
      this.cache.set(cacheKey, projects);
      return projects;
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

  private async request<T>(path: string, params: Record<string, unknown>): Promise<T> {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) search.set(key, String(value));
    });

    return firstValueFrom(this.http.get<T>(
      `${this.baseUrl}${path}?${search.toString()}`,
    ));
  }

  private readError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { errors?: string[] } | null;
      if (body?.errors?.[0]) return body.errors[0];
      if (error.status >= 200 && error.status < 300) {
        return 'El servidor respondió correctamente, pero no devolvió JSON de la API PNSR. Configure el proxy /api/pnsr antes del fallback de Angular.';
      }
      if (error.status === 0) return 'No se pudo conectar con la API PNSR o el proxy no está disponible.';
      if (error.status === 404) {
        return `La ruta PNSR no existe (HTTP 404): ${error.url ?? '/api/pnsr/pnsr/monitoreo'}.`;
      }
      return `Error PNSR (HTTP ${error.status}).`;
    }
    return error instanceof Error ? error.message : 'Error inesperado al consultar la API PNSR.';
  }
}
