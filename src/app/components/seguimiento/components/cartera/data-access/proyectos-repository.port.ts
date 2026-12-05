import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { StorageService } from '../../../core/storage/storage.service';
import { DEFAULT_OECE_PARAMS, DEFAULT_RISK_SUGGESTIONS } from '../../../core/config/risk-oece.defaults';
import {
  AlertaApiDto,
  ProyectoFicha360ApiDto,
  RiesgoDetalleApiDto,
} from '../../../core/api/sscpi-api.models';
import {
  CompromisoSsp,
  ExportTraceItem,
  ParametrosSsp,
  PriorizadoHistItem,
  PriorizadoInfo,
  PriorizadoTipo,
  ProyectoSsp,
  RiesgoSsp,
  SeguimientoSemanal,
  SugerenciaRiesgoSsp,
} from '../models/ssp.models';

export interface SspRepositorySnapshot {
  projects: ProyectoSsp[];
  risks: RiesgoSsp[];
  commitments: CompromisoSsp[];
  seguimientos: Record<string, SeguimientoSemanal>;
  revisiones: Record<string, string>;
  priorizados: Record<string, PriorizadoInfo>;
  priorizadosHist: PriorizadoHistItem[];
  parametros: ParametrosSsp;
  exportTraces: ExportTraceItem[];
  suggestions: SugerenciaRiesgoSsp[];
}

export interface ProyectosRepository {
  loadInitialSnapshot(): SspRepositorySnapshot;
  buildFreshSeedSnapshot(): SspRepositorySnapshot;
  loadHydratedSnapshot?(): Observable<Partial<SspRepositorySnapshot> | null>;
  fetchFicha360?(cui: string): Observable<ProyectoFicha360ApiDto | null>;
  fetchRiesgoDetalle?(id: string | number): Observable<RiesgoDetalleApiDto | null>;
  fetchAlertas?(severidad?: string): Observable<{ items: AlertaApiDto[] } | null>;
  fetchBitacora?(page?: number, pageSize?: number): Observable<ExportTraceItem[] | null>;
  syncSeguimiento?(payload: {
    cui: string;
    fis: number | null;
    det: string;
    completedHitoIds: number[];
    reviewedRisks: boolean;
    archivoEvidenciaId?: number | null;
  }): Observable<boolean>;
  syncRevisionRiesgos?(cui: string): Observable<boolean>;
  syncRiesgo?(draft: RiesgoSsp, isNew: boolean): Observable<RiesgoDetalleApiDto | null>;
  syncAcceptRisk?(riskId: string): Observable<RiesgoDetalleApiDto | null>;
  syncRejectRisk?(riskId: string, motivo: string): Observable<boolean>;
  syncValidateRisk?(riskId: string): Observable<boolean>;
  syncObserveRisk?(riskId: string, observacion: string): Observable<boolean>;
  syncCompromiso?(
    draft: CompromisoSsp,
    isNew: boolean,
    archivoEvidenciaId?: number | null
  ): Observable<{ id: number; codigo: string; version: number } | null>;
  syncPriorizado?(payload: {
    modo: 'nuevo' | 'edit' | 'out';
    cui: string;
    tipo: PriorizadoTipo;
    meta: string;
    fm: string;
    sust: string;
    mot: string;
    archivoSustentoId?: number | null;
  }): Observable<boolean>;
  syncParametros?(params: ParametrosSsp): Observable<boolean>;
  syncRestablecerOece?(): Observable<boolean>;
}

function cloneJson<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

@Injectable({ providedIn: 'root' })
export class LocalProyectosRepository implements ProyectosRepository {
  private readonly storage = inject(StorageService);

  buildFreshSeedSnapshot(): SspRepositorySnapshot {
    return {
      projects: [],
      risks: [],
      commitments: [],
      seguimientos: {},
      revisiones: {},
      priorizados: {},
      priorizadosHist: [],
      parametros: cloneJson(DEFAULT_OECE_PARAMS),
      exportTraces: [],
      suggestions: cloneJson(DEFAULT_RISK_SUGGESTIONS),
    };
  }

  loadInitialSnapshot(): SspRepositorySnapshot {
    const fresh = this.buildFreshSeedSnapshot();
    const storedProjects = this.storage.get<ProyectoSsp[] | null>('proyectos', null);
    const storedRisks = this.storage.get<RiesgoSsp[] | null>('riesgos', null);
    const storedParams = this.storage.get<ParametrosSsp | null>('params', null);
    const storedRev = this.storage.get<Record<string, string> | null>('rev', null);
    const storedComp = this.storage.get<CompromisoSsp[] | null>('comp', null);
    const storedSeg = this.storage.get<Record<string, SeguimientoSemanal> | null>('seg', null);
    const storedPri = this.storage.get<Record<string, PriorizadoInfo> | null>('pri', null);
    const storedPrih = this.storage.get<PriorizadoHistItem[] | null>('prih', null);
    const storedExp = this.storage.get<ExportTraceItem[] | null>('exp', null);

    const priorizados = storedPri ?? fresh.priorizados;
    const seguimientos = { ...fresh.seguimientos, ...(storedSeg ?? {}) };
    const projects = storedProjects ?? fresh.projects;

    projects.forEach((p) => {
      const px = priorizados[p.cui];
      p.pri = px ? px.tipo : p.pri || '';
      p.priX = px || p.priX || null;
      const sg = seguimientos[p.cui];
      if (sg && sg.fis != null && p.fis != null) {
        p.fis = sg.fis;
      }
    });

    return {
      projects,
      risks: storedRisks ?? fresh.risks,
      commitments: storedComp ?? fresh.commitments,
      seguimientos,
      revisiones: { ...fresh.revisiones, ...(storedRev ?? {}) },
      priorizados,
      priorizadosHist: storedPrih ?? fresh.priorizadosHist,
      parametros: storedParams ?? fresh.parametros,
      exportTraces: storedExp ?? fresh.exportTraces,
      suggestions: fresh.suggestions,
    };
  }
}
