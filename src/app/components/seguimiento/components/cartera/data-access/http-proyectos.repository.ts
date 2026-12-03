import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import {
  AlertasResumenApiResponse,
  BusquedaGlobalApiResponse,
  CatalogosLoteApiDto,
  CompromisosBandejaApiResponse,
  ExportacionBitacoraApiDto,
  LoteCargaApiDto,
  PagedApiResult,
  ParametrosConfigApiDto,
  PriorizadosEstadoApiResponse,
  ProyectoFicha360ApiDto,
  ProyectoResumenApiDto,
  RiesgoDetalleApiDto,
  RiesgoResumenApiDto,
  SeguimientoBandejaApiResponse,
  VerificacionDocumentoApiDto,
} from '../../../core/api/sscpi-api.models';
import { SspAuthService } from '../../../core/auth/auth.service';
import {
  CompromisoSsp,
  ExportTraceItem,
  ParametrosSsp,
  PriorizadoTipo,
  RiesgoSsp,
} from '../models/ssp.models';
import {
  DownloadedReportFile,
  extractDownloadedFile,
  HydratedApiBundle,
  mapBitacoraItem,
  mapHydratedBundleToSnapshot,
  toBackendUoCode,
} from './sscpi-api.mappers';
import {
  LocalProyectosRepository,
  ProyectosRepository,
  SspRepositorySnapshot,
} from './ssp-domain.store';

export type { DownloadedReportFile, HydratedApiBundle } from './sscpi-api.mappers';

export interface SeguimientoApiPayload {
  cui: string;
  fis: number | null;
  det: string;
  completedHitoIds: number[];
  reviewedRisks: boolean;
  archivoEvidenciaId?: number | null;
}

export interface PriorizadoApiPayload {
  modo: 'nuevo' | 'edit' | 'out';
  cui: string;
  tipo: PriorizadoTipo;
  meta: string;
  fm: string;
  sust: string;
  mot: string;
  archivoSustentoId?: number | null;
}

/**
 * Repositorio HTTP real contra /api/v1/* (Sección 8.1).
 * Implementa el transporte de datos detrás de PROYECTOS_REPOSITORY delegando la transformación DTO
 * a `sscpi-api.mappers.ts`.
 */
@Injectable({ providedIn: 'root' })
export class HttpProyectosRepository implements ProyectosRepository {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly auth = inject(SspAuthService);
  private readonly localFallback = inject(LocalProyectosRepository);
  private readonly apiBase = environment.sscpiApiUrl || '/api/v1';

  loadInitialSnapshot(): SspRepositorySnapshot {
    return this.localFallback.loadInitialSnapshot();
  }

  buildFreshSeedSnapshot(): SspRepositorySnapshot {
    return this.localFallback.buildFreshSeedSnapshot();
  }

  private get canCallApi(): boolean {
    return Boolean(this.http && this.auth.hasBackendSession());
  }

  private fetchAllProyectos(): Observable<PagedApiResult<ProyectoResumenApiDto> | null> {
    if (!this.http) return of(null);
    const pageSize = 2000;
    return this.http
      .get<PagedApiResult<ProyectoResumenApiDto>>(`${this.apiBase}/proyectos?page=1&pageSize=${pageSize}`)
      .pipe(
        switchMap((first) => {
          if (!first || first.items.length >= first.totalCount) return of(first);
          const totalPages = Math.ceil(first.totalCount / Math.max(1, first.pageSize || pageSize));
          const rest: Observable<PagedApiResult<ProyectoResumenApiDto> | null>[] = [];
          for (let page = 2; page <= totalPages; page++) {
            rest.push(
              this.http!
                .get<PagedApiResult<ProyectoResumenApiDto>>(
                  `${this.apiBase}/proyectos?page=${page}&pageSize=${first.pageSize || pageSize}`
                )
                .pipe(catchError(() => of(null)))
            );
          }
          if (!rest.length) return of(first);
          return forkJoin(rest).pipe(
            map((pages) => ({
              ...first,
              items: [
                ...first.items,
                ...pages.flatMap((p) => p?.items ?? []),
              ],
            }))
          );
        }),
        catchError(() => of(null))
      );
  }

  hydrateFromApi(): Observable<HydratedApiBundle | null> {
    if (!this.canCallApi || !this.http) return of(null);

    const canReadParams = this.auth.hasPermission('parametros.ver');
    return forkJoin({
      proyectos: this.fetchAllProyectos(),
      riesgos: this.http
        .get<RiesgoResumenApiDto[]>(`${this.apiBase}/riesgos`)
        .pipe(catchError(() => of(null))),
      compromisos: this.http
        .get<CompromisosBandejaApiResponse>(`${this.apiBase}/compromisos`)
        .pipe(catchError(() => of(null))),
      seguimiento: this.http
        .get<SeguimientoBandejaApiResponse>(`${this.apiBase}/seguimiento`)
        .pipe(catchError(() => of(null))),
      priorizados: this.http
        .get<PriorizadosEstadoApiResponse>(`${this.apiBase}/priorizados`)
        .pipe(catchError(() => of(null))),
      catalogos: this.http
        .get<CatalogosLoteApiDto>(`${this.apiBase}/catalogos`)
        .pipe(catchError(() => of(null))),
      parametros: canReadParams
        ? this.http
            .get<ParametrosConfigApiDto>(`${this.apiBase}/parametros`)
            .pipe(catchError(() => of(null)))
        : of(null),
      bitacora: this.http
        .get<PagedApiResult<ExportacionBitacoraApiDto>>(`${this.apiBase}/reportes/bitacora?page=1&pageSize=50`)
        .pipe(catchError(() => of(null))),
      alertas: this.http
        .get<AlertasResumenApiResponse>(`${this.apiBase}/alertas`)
        .pipe(catchError(() => of(null))),
    });
  }

  loadHydratedSnapshot(): Observable<Partial<SspRepositorySnapshot> | null> {
    return this.hydrateFromApi().pipe(
      map((bundle) => {
        if (!bundle) return null;
        return mapHydratedBundleToSnapshot(bundle, {
          userId: this.auth.currentUser().id,
          fechaCorte: this.auth.fechaCorte(),
          baseParams: this.localFallback.loadInitialSnapshot().parametros,
        });
      })
    );
  }

  fetchFicha360(cui: string): Observable<ProyectoFicha360ApiDto | null> {
    if (!this.canCallApi || !this.http) return of(null);
    return this.http
      .get<ProyectoFicha360ApiDto>(`${this.apiBase}/proyectos/${encodeURIComponent(cui)}`)
      .pipe(catchError(() => of(null)));
  }

  fetchRiesgoDetalle(id: string | number): Observable<RiesgoDetalleApiDto | null> {
    if (!this.canCallApi || !this.http) return of(null);
    const numId = Number(id);
    if (Number.isNaN(numId)) return of(null);
    return this.http
      .get<RiesgoDetalleApiDto>(`${this.apiBase}/riesgos/${numId}`)
      .pipe(catchError(() => of(null)));
  }

  fetchAlertas(severidad?: string): Observable<AlertasResumenApiResponse | null> {
    if (!this.canCallApi || !this.http) return of(null);
    const q = severidad ? `?sev=${encodeURIComponent(severidad)}` : '';
    return this.http
      .get<AlertasResumenApiResponse>(`${this.apiBase}/alertas${q}`)
      .pipe(catchError(() => of(null)));
  }

  fetchBitacora(page = 1, pageSize = 50): Observable<ExportTraceItem[] | null> {
    if (!this.canCallApi || !this.http) return of(null);
    return this.http
      .get<PagedApiResult<ExportacionBitacoraApiDto>>(
        `${this.apiBase}/reportes/bitacora?page=${page}&pageSize=${pageSize}`
      )
      .pipe(
        map((res) => res.items.map((b) => mapBitacoraItem(b))),
        catchError(() => of(null))
      );
  }

  downloadAyudaMemoria(
    cui: string,
    tipo: 'ej' | 'rg',
    formato: 'pdf' | 'docx' | 'txt'
  ): Observable<DownloadedReportFile | null> {
    if (!this.canCallApi || !this.http) return of(null);
    return this.http
      .get(
        `${this.apiBase}/reportes/ayuda-memoria/${encodeURIComponent(cui)}?tipo=${tipo}&formato=${formato}`,
        { observe: 'response', responseType: 'blob' }
      )
      .pipe(
        map((resp) => extractDownloadedFile(resp, `AyudaMemoria_${cui}.${formato}`)),
        catchError(() => of(null))
      );
  }

  downloadReporteTabular(
    tipo: 'cartera' | 'riesgos' | 'mira',
    formato: 'xlsx' | 'csv' | 'tsv' = 'xlsx'
  ): Observable<DownloadedReportFile | null> {
    if (!this.canCallApi || !this.http) return of(null);
    return this.http
      .get(`${this.apiBase}/reportes/exportar/${tipo}?formato=${formato}`, {
        observe: 'response',
        responseType: 'blob',
      })
      .pipe(
        map((resp) => extractDownloadedFile(resp, `SSCPI_${tipo}.${formato}`)),
        catchError(() => of(null))
      );
  }

  verificarCodigoReporte(codigo: string): Observable<VerificacionDocumentoApiDto | null> {
    if (!this.canCallApi || !this.http) return of(null);
    return this.http
      .get<VerificacionDocumentoApiDto>(
        `${this.apiBase}/reportes/verificar/${encodeURIComponent(codigo.trim().toUpperCase())}`
      )
      .pipe(catchError(() => of(null)));
  }

  searchGlobalApi(query: string): Observable<BusquedaGlobalApiResponse | null> {
    if (!this.canCallApi || !this.http || query.trim().length < 2) return of(null);
    return this.http
      .get<BusquedaGlobalApiResponse>(`${this.apiBase}/busqueda?q=${encodeURIComponent(query.trim())}`)
      .pipe(catchError(() => of(null)));
  }

  reprogramarHito(
    cui: string,
    hitoId: number,
    fechaNueva: string,
    motivo: string,
    version?: number
  ): Observable<boolean> {
    if (!this.canCallApi || !this.http) return of(false);
    const headers: Record<string, string> = {};
    if (version != null) headers['If-Match'] = String(version);
    return this.http
      .post(
        `${this.apiBase}/proyectos/${encodeURIComponent(cui)}/hitos/${hitoId}/reprogramar`,
        { fechaNueva, motivo },
        { headers }
      )
      .pipe(
        map(() => true),
        catchError(() => of(false))
      );
  }

  conciliarContraste(
    cui: string,
    contrasteId: number,
    decision: 'ACEPTADA' | 'CORREGIDA',
    comentario: string
  ): Observable<boolean> {
    if (!this.canCallApi || !this.http) return of(false);
    return this.http
      .post(
        `${this.apiBase}/proyectos/${encodeURIComponent(cui)}/contrastes/${contrasteId}/conciliar`,
        { decision, comentario }
      )
      .pipe(
        map(() => true),
        catchError(() => of(false))
      );
  }

  syncSeguimiento(payload: SeguimientoApiPayload): void {
    if (!this.canCallApi || !this.http) return;
    this.http
      .post(`${this.apiBase}/proyectos/${encodeURIComponent(payload.cui)}/seguimiento`, {
        fis: payload.fis,
        det: payload.det,
        completedHitoIds: payload.completedHitoIds,
        reviewedRisks: payload.reviewedRisks,
        archivoEvidenciaId: payload.archivoEvidenciaId ?? null,
      })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  syncRevisionRiesgos(cui: string): void {
    if (!this.canCallApi || !this.http) return;
    this.http
      .post(`${this.apiBase}/proyectos/${encodeURIComponent(cui)}/riesgos/revision-semanal`, {})
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  syncRiesgo(draft: RiesgoSsp, isNew: boolean, onSynced?: (det: RiesgoDetalleApiDto) => void): void {
    if (!this.canCallApi || !this.http) return;
    const body = {
      cui: draft.cui,
      hitoId: /^\d+$/.test(draft.hito) ? Number(draft.hito) : null,
      comp: draft.comp,
      cats: draft.cats,
      origen: draft.origen,
      mitigable: draft.mitigable,
      causa: draft.causa,
      evento: draft.evento,
      consec: draft.consec,
      p: draft.p,
      i: draft.i,
      estado: draft.estado,
      estrategia: draft.estrategia || null,
      resp: draft.resp || null,
      flim: draft.flim || null,
      acc: draft.acc.map((a) => ({
        id: null,
        t: a.t,
        r: a.r,
        f: a.f || null,
        av: a.av,
        est: a.est,
        archivoEvidenciaId: a.archivoEvidenciaId ?? null,
      })),
      version: draft.version ?? 1,
    };

    const numericId = Number(draft.id);
    const req$ =
      isNew || Number.isNaN(numericId)
        ? this.http.post<RiesgoDetalleApiDto>(`${this.apiBase}/riesgos`, body)
        : this.http.put<RiesgoDetalleApiDto>(`${this.apiBase}/riesgos/${numericId}`, body);

    req$.pipe(catchError(() => of(null))).subscribe((res) => {
      if (res && onSynced) {
        onSynced(res);
      }
    });
  }

  syncRejectRisk(riskId: string, motivo: string): void {
    if (!this.canCallApi || !this.http) return;
    const numericId = Number(riskId);
    if (Number.isNaN(numericId)) return;
    this.http
      .post(`${this.apiBase}/riesgos/${numericId}/rechazar`, { motivo })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  syncValidateRisk(riskId: string): void {
    if (!this.canCallApi || !this.http) return;
    const numericId = Number(riskId);
    if (Number.isNaN(numericId)) return;
    this.http
      .post(`${this.apiBase}/riesgos/${numericId}/validar`, {})
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  syncObserveRisk(riskId: string, observacion: string): void {
    if (!this.canCallApi || !this.http) return;
    const numericId = Number(riskId);
    if (Number.isNaN(numericId)) return;
    this.http
      .post(`${this.apiBase}/riesgos/${numericId}/observar`, { observacion })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  syncCompromiso(
    draft: CompromisoSsp,
    isNew: boolean,
    archivoEvidenciaId?: number | null,
    onSynced?: (res: { id: number; codigo: string; version: number }) => void
  ): void {
    if (!this.canCallApi || !this.http) return;
    const body = {
      cui: draft.cui,
      prob: draft.prob,
      dec: draft.dec,
      resp: draft.resp,
      f: draft.f,
      est: draft.est,
      archivoEvidenciaId: archivoEvidenciaId ?? null,
      version: draft.version ?? 1,
    };

    const numericId = Number(draft.id);
    const req$ =
      isNew || Number.isNaN(numericId)
        ? this.http.post<{ id: number; codigo: string; version: number }>(`${this.apiBase}/compromisos`, body)
        : this.http.put<{ id: number; codigo: string; version: number }>(`${this.apiBase}/compromisos/${numericId}`, body);

    req$.pipe(catchError(() => of(null))).subscribe((res) => {
      if (res && onSynced) {
        onSynced(res);
      }
    });
  }

  syncPriorizado(payload: PriorizadoApiPayload): void {
    if (!this.canCallApi || !this.http) return;
    this.http
      .post(`${this.apiBase}/priorizados`, {
        modo: payload.modo,
        cui: payload.cui,
        tipo: payload.tipo,
        meta: payload.meta,
        fm: payload.fm,
        sust: payload.sust,
        mot: payload.mot,
        archivoSustentoId: payload.archivoSustentoId ?? null,
      })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  syncParametros(params: ParametrosSsp): void {
    if (!this.canCallApi || !this.http) return;
    const anticipaciones: Array<{
      unidadCodigo?: string;
      cui?: string;
      diasHito: number;
      diasAccion: number;
    }> = [];

    for (const [uo, d] of Object.entries(params.dias)) {
      anticipaciones.push({
        unidadCodigo: toBackendUoCode(uo),
        diasHito: d.hito,
        diasAccion: d.accion,
      });
    }
    for (const [cui, d] of Object.entries(params.exc)) {
      anticipaciones.push({
        cui,
        diasHito: d.hito,
        diasAccion: d.accion,
      });
    }

    this.http
      .put(`${this.apiBase}/parametros`, {
        escalasProbabilidad: params.P,
        escalasImpacto: params.I,
        corteBajaMax: params.cBaja,
        corteAltaMin: params.cAlta,
        anticipaciones,
        nuevasCategoriasRiesgo: params.cats,
        motivo: 'Actualización desde pantalla Parámetros',
      })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  syncRestablecerOece(): void {
    if (!this.canCallApi || !this.http) return;
    this.http
      .post(`${this.apiBase}/parametros/restablecer-oece`, {})
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  fetchLotesSincronizacion(): Observable<LoteCargaApiDto[] | null> {
    if (!this.canCallApi || !this.http) return of(null);
    return this.http
      .get<LoteCargaApiDto[]>(`${this.apiBase}/sincronizacion/lotes`)
      .pipe(catchError(() => of(null)));
  }

  ejecutarSincronizacionFuente(
    fuenteCodigo: 'SSP' | 'SSI_MEF' | 'INVIERTE_PE',
    csvFile?: File | null
  ): Observable<LoteCargaApiDto | null> {
    if (!this.canCallApi || !this.http) return of(null);
    const formData = new FormData();
    if (csvFile) {
      formData.append('csvFile', csvFile, csvFile.name);
    }
    return this.http
      .post<LoteCargaApiDto>(
        `${this.apiBase}/sincronizacion/${encodeURIComponent(fuenteCodigo)}/ejecutar`,
        formData
      )
      .pipe(catchError(() => of(null)));
  }
}
