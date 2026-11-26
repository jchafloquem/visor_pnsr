import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { SspAuthService } from '../auth/auth.service';
import {
  CatalogoItemApiDto,
  CatalogosLoteApiDto,
  EscalasRiesgoApiDto,
  TipoAlertaApiDto,
  UnidadOrganicaApiDto,
} from './sscpi-api.models';

const DEFAULT_COMPONENTES = [
  'General',
  'Captación',
  'Línea de conducción',
  'Reservorio',
  'Redes de distribución',
  'UBS / alcantarillado',
  'PTAR',
] as const;

const DEFAULT_ORIGENES = [
  'Seguimiento semanal',
  'Matriz del expediente técnico',
  'Visita de monitoreo',
  'Notificado por la UPP',
] as const;

const DEFAULT_METAS_PRIORIZADAS = [
  'Culminar la obra',
  'Aprobar el expediente técnico',
  'Aprobar la ficha técnica',
  'Convocar el saldo de obra (destrabe)',
  'Iniciar la obra',
] as const;

/**
 * Store centralizado de catálogos maestros normalizados consumidos desde GET /api/v1/catalogos.
 * Elimina el hardcodeo de listas maestras cuando existe sesión autenticada contra el backend.
 */
@Injectable({ providedIn: 'root' })
export class CatalogosStore {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly auth = inject(SspAuthService);
  private readonly apiBase = environment.sscpiApiUrl || '/api/v1';

  readonly loaded = signal<boolean>(false);
  readonly maestras = signal<Record<string, CatalogoItemApiDto[]>>({});
  readonly unidadesOrganicas = signal<UnidadOrganicaApiDto[]>([]);
  readonly escalasRiesgo = signal<EscalasRiesgoApiDto | null>(null);
  readonly tiposAlerta = signal<TipoAlertaApiDto[]>([]);

  readonly componentesObra = computed<readonly string[]>(() => {
    const items = this.maestras()['componentes-obra'];
    return items?.length ? items.map((x) => x.descripcion) : DEFAULT_COMPONENTES;
  });

  readonly origenesRiesgo = computed<readonly string[]>(() => {
    const items = this.maestras()['origenes-riesgo'];
    return items?.length ? items.map((x) => x.descripcion) : DEFAULT_ORIGENES;
  });

  readonly metasPriorizadas = computed<readonly string[]>(() => {
    const items = this.maestras()['metas-priorizadas'];
    return items?.length ? items.map((x) => x.descripcion) : DEFAULT_METAS_PRIORIZADAS;
  });

  readonly categoriasRiesgo = computed<readonly string[]>(() => {
    const items = this.maestras()['categorias-riesgo'];
    return items?.length ? items.map((x) => x.descripcion) : [];
  });

  constructor() {
    effect(() => {
      if (this.auth.hasBackendSession() && !this.loaded()) {
        this.loadAll();
      }
      if (!this.auth.hasBackendSession() && this.loaded()) {
        this.loaded.set(false);
        this.maestras.set({});
        this.unidadesOrganicas.set([]);
        this.escalasRiesgo.set(null);
        this.tiposAlerta.set([]);
      }
    });
  }

  loadAll(): void {
    if (!this.http || !this.auth.hasBackendSession()) return;

    this.http
      .get<CatalogosLoteApiDto>(`${this.apiBase}/catalogos`)
      .pipe(catchError(() => of(null)))
      .subscribe((lote) => {
        if (!lote) return;
        this.maestras.set(lote.maestras ?? {});
        this.unidadesOrganicas.set(lote.unidadesOrganicas ?? []);
        this.escalasRiesgo.set(lote.escalasRiesgo ?? null);
        this.tiposAlerta.set(lote.tiposAlerta ?? []);
        this.loaded.set(true);
      });
  }
}
