import { computed, effect, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { catchError, finalize, map, Observable, of } from 'rxjs';
import {
  AlertaApiDto,
  ContrasteFuenteApiDto,
  ProyectoFicha360ApiDto,
  RiesgoDetalleApiDto,
} from '../../../core/api/sscpi-api.models';
import { SspAuthService } from '../../../core/auth/auth.service';
import { StorageService } from '../../../core/storage/storage.service';
import {
  DEFAULT_OECE_PARAMS,
  DEFAULT_RISK_SUGGESTIONS,
  VALIDATOR_ROLE_LABEL_BY_UO,
} from '../../../core/config/risk-oece.defaults';
import { computeAlertas } from '../../alertas/domain/alert.rules';
import {
  isActiveRisk,
  lvlOfRisk,
  projectRiskLevel,
  scoreRisk,
  sugForProject,
} from '../../riesgos/domain/risk.rules';
import {
  isSegOk,
  normalizeSearchText,
} from '../domain/project-projection.rules';
import { HttpProyectosRepository } from './http-proyectos.repository';
import {
  LocalProyectosRepository,
  ProyectosRepository,
  SspRepositorySnapshot,
} from './proyectos-repository.port';
import {
  parseContratoJson,
  parseSspDetalleFromContratoJson,
} from './sscpi-api.mappers';
import {
  AlertaSsp,
  CompromisoSsp,
  ExportKindCode,
  ExportTraceItem,
  ImpactoLabel,
  NivelRiesgo,
  ParametrosSsp,
  PriorizadoHistItem,
  PriorizadoInfo,
  PriorizadoTipo,
  ProbabilidadLabel,
  ProyectoSsp,
  RiesgoSsp,
  SeguimientoSemanal,
  SeveridadAlerta,
  SugerenciaRiesgoSsp,
  UnidadOperativa,
} from '../models/ssp.models';

export { LocalProyectosRepository };
export type { ProyectosRepository, SspRepositorySnapshot };

function cloneJson<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export const PROYECTOS_REPOSITORY = new InjectionToken<ProyectosRepository>(
  'PROYECTOS_REPOSITORY',
  {
    providedIn: 'root',
    factory: () => inject(HttpProyectosRepository),
  }
);

export type PriFilterValue = '' | 'todos' | PriorizadoTipo;

export interface MatrixCellSelection {
  p: ProbabilidadLabel;
  i: ImpactoLabel;
}

export interface RiskFiltersState {
  q: string;
  niv: '' | NivelRiesgo;
  est: string;
  uo: '' | UnidadOperativa;
}

export type ProjectSortField = 'riesgo' | 'desv' | 'ejec' | 'avance' | 'nombre' | 'cui';

export interface ProjectFiltersState {
  uo: '' | UnidadOperativa;
  q: string;
  dep: string;
  prov: string;
  dist: string;
  etapa: string;
  est: string;
  niv: string;
  culm: string;
  mine: '1' | '0';
  sort: ProjectSortField;
  page: number;
}

const DEFAULT_PROJECT_FILTERS: ProjectFiltersState = {
  uo: '',
  q: '',
  dep: '',
  prov: '',
  dist: '',
  etapa: '',
  est: '',
  niv: '',
  culm: '',
  mine: '1',
  sort: 'riesgo',
  page: 1,
};

@Injectable({ providedIn: 'root' })
export class SspDomainStore {
  private readonly repo = inject(PROYECTOS_REPOSITORY);
  private readonly storage = inject(StorageService);
  private readonly auth = inject(SspAuthService);

  private readonly initial = this.repo.loadInitialSnapshot();

  readonly proyectos = signal<ProyectoSsp[]>(this.initial.projects);
  readonly riesgos = signal<RiesgoSsp[]>(this.initial.risks);
  readonly contrastesByCui = signal<Record<string, ContrasteFuenteApiDto[]>>({});
  readonly backendAlertas = signal<AlertaApiDto[]>([]);
  readonly loading = signal<boolean>(false);
  readonly loadError = signal<string | null>(null);
  private hydratedBackend = false;

  constructor() {
    effect(() => {
      const hasSession = this.auth.hasBackendSession();
      if (hasSession && !this.hydratedBackend) {
        this.hydratedBackend = true;
        this.hydrateFromBackend();
      } else if (!hasSession && this.hydratedBackend) {
        this.hydratedBackend = false;
        this.contrastesByCui.set({});
        this.backendAlertas.set([]);
        this.loadError.set(null);
      }
    });
  }

  hydrateFromBackend(): void {
    this.loading.set(true);
    this.loadError.set(null);

    this.repo
      .loadHydratedSnapshot?.()
      .pipe(
        catchError(() => {
          this.loadError.set('No se pudieron cargar los proyectos desde el servidor. Verifica tu conexión o intenta sincronizar.');
          return of(null);
        }),
        finalize(() => this.loading.set(false))
      )
      .subscribe((snap) => {
        if (!snap) return;
        if (snap.parametros) this.parametros.set(snap.parametros);
        if (snap.priorizados) this.priorizados.set(snap.priorizados);
        if (snap.priorizadosHist) this.priorizadosHist.set(snap.priorizadosHist);
        if (snap.projects !== undefined) {
          this.proyectos.set(snap.projects);
          this.storage.set('proyectos', snap.projects);
        }
        if (snap.seguimientos) this.seguimientos.set(snap.seguimientos);
        if (snap.risks) this.riesgos.set(snap.risks);
        if (snap.commitments) this.compromisos.set(snap.commitments);
        if (snap.exportTraces) this.exportTraces.set(snap.exportTraces);
      });

    this.repo.fetchAlertas?.().subscribe((res) => {
      if (res?.items) this.backendAlertas.set(res.items);
    });
  }

  loadFicha360(cui: string): void {
    this.repo.fetchFicha360?.(cui).subscribe((ficha) => {
      if (!ficha) return;
      const contratoParsed = ficha.contratoJson
        ? parseContratoJson(ficha.contratoJson, ficha.fechaTerminoVigente)
        : undefined;
      const sspParsed = ficha.contratoJson
        ? parseSspDetalleFromContratoJson(ficha.contratoJson)
        : undefined;

      this.proyectos.update((list) =>
        list.map((p) => {
          if (p.cui !== cui) return p;
          return {
            ...p,
            benef: ficha.beneficiarios ?? p.benef,
            conex: ficha.conexiones ?? p.conex,
            inv: ficha.costoInversion || p.inv,
            deficit: ficha.deficitEstimado ?? p.deficit,
            finObra: ficha.fechaTerminoVigente ?? p.finObra,
            contrato: contratoParsed ?? p.contrato,
            ssp: sspParsed ?? p.ssp ?? null,
            pres: ficha.presupuesto
              ? {
                  pia: ficha.presupuesto.pia,
                  pim: ficha.presupuesto.pim,
                  cert: ficha.presupuesto.certificado,
                  comp: ficha.presupuesto.comprometido,
                  dev: ficha.presupuesto.devengado,
                  gir: ficha.presupuesto.girado ?? 0,
                }
              : p.pres,
            hitos: ficha.hitos.map((h) => ({
              id: String(h.id),
              t: h.tipo,
              h: h.descripcion,
              f: h.fechaProgramada,
              est: h.estado,
              real: h.fechaReal ?? '',
            })),
            cv: ficha.curvaS.map((pt) => ({
              f: pt.fecha,
              prog: pt.prog,
              fis: pt.fis,
              fin: pt.fin,
            })),
            fuentePresupuesto: ficha.resumen?.fuentePresupuesto ?? p.fuentePresupuesto ?? null,
            fechaActualizacionPresupuesto:
              ficha.resumen?.fechaActualizacionPresupuesto ?? p.fechaActualizacionPresupuesto ?? null,
            fuenteCurvaS: ficha.resumen?.fuenteCurvaS ?? p.fuenteCurvaS ?? null,
            fechaActualizacionCurvaS:
              ficha.resumen?.fechaActualizacionCurvaS ?? p.fechaActualizacionCurvaS ?? null,
          };
        })
      );

      this.contrastesByCui.update((prev) => ({
        ...prev,
        [cui]: ficha.contrastes ?? [],
      }));
    });
  }

  loadRiesgoDetalle(id: string): Observable<RiesgoSsp | null> {
    const obs = this.repo.fetchRiesgoDetalle?.(id);
    if (!obs) return of(null);

    return obs.pipe(
      map((det) => {
        if (!det) return null;
        let updatedRisk: RiesgoSsp | null = null;
        this.riesgos.update((list) =>
          list.map((r) => {
            if (r.id !== String(det.resumen.id)) return r;
            updatedRisk = {
              ...r,
              version: det.resumen.version,
              hito: det.hitoId ? String(det.hitoId) : '',
              comp: det.comp || r.comp,
              origen: det.origen || r.origen,
              causa: det.causa,
              consec: det.consec,
              estrategia: (det.estrategia as RiesgoSsp['estrategia']) ?? r.estrategia,
              resp: det.resp ?? '',
              flim: det.flim ?? '',
              obs: det.obs ?? '',
              rech: det.rech
                ? { u: '', f: det.fechaRegistro, mot: det.rech }
                : r.rech,
              creado: det.fechaRegistro,
              acc: det.acc.map((a) => ({
                t: a.t,
                r: a.r,
                f: a.f ?? '',
                av: a.av,
                est: a.est,
                ev: a.archivoIds.length ? `Archivo #${a.archivoIds[0]}` : '',
                archivoEvidenciaId: a.archivoIds[0] ?? null,
              })),
              hist: det.historial.map((h) => ({
                f: h.fechaEvento,
                p: h.p as ProbabilidadLabel,
                i: h.i as ImpactoLabel,
                n: h.nota,
                u: h.usuario,
              })),
            };
            return updatedRisk;
          })
        );
        return updatedRisk;
      })
    );
  }

  refreshBitacora(): void {
    this.repo.fetchBitacora?.().subscribe((traces) => {
      if (traces) this.exportTraces.set(traces);
    });
  }
  readonly compromisos = signal<CompromisoSsp[]>(this.initial.commitments);
  readonly seguimientos = signal<Record<string, SeguimientoSemanal>>(this.initial.seguimientos);
  readonly revisiones = signal<Record<string, string>>(this.initial.revisiones);
  readonly priorizados = signal<Record<string, PriorizadoInfo>>(this.initial.priorizados);
  readonly priorizadosHist = signal<PriorizadoHistItem[]>(this.initial.priorizadosHist);
  readonly parametros = signal<ParametrosSsp>(this.initial.parametros);
  readonly exportTraces = signal<ExportTraceItem[]>(this.initial.exportTraces);
  readonly sugerencias = signal<SugerenciaRiesgoSsp[]>(this.initial.suggestions);

  // Global & view filters
  readonly uoFilter = signal<'' | UnidadOperativa>('');
  readonly priFilter = signal<PriFilterValue>('');
  readonly matrixCellFilter = signal<MatrixCellSelection | null>(null);
  readonly catFilter = signal<string>('');
  readonly alertSevFilter = signal<'' | SeveridadAlerta>('');
  readonly riskFilters = signal<RiskFiltersState>({
    q: '',
    niv: '',
    est: 'act',
    uo: '',
  });
  readonly projectFilters = signal<ProjectFiltersState>({ ...DEFAULT_PROJECT_FILTERS });
  readonly projectViewMode = signal<'tabla' | 'cards'>(
    this.storage.get<'tabla' | 'cards'>('pv', 'tabla')
  );
  readonly projectFiltersOpen = signal<boolean>(
    typeof window !== 'undefined' ? window.innerWidth > 760 : true
  );

  // Fast lookup map CUI -> ProyectoSsp
  readonly projectByCui = computed<Record<string, ProyectoSsp>>(() => {
    const map: Record<string, ProyectoSsp> = {};
    for (const p of this.proyectos()) {
      map[p.cui] = p;
    }
    return map;
  });

  // Visible projects for current role + global uoFilter + priFilter (`vis()` in prototype)
  readonly visibleProyectos = computed<ProyectoSsp[]>(() => {
    const me = this.auth.currentUser();
    const uo = this.uoFilter();
    const pri = this.priFilter();
    return this.proyectos().filter(
      (p) =>
        (me.rol !== 'reg' || p.uo === me.area) &&
        (!uo || p.uo === uo) &&
        (!pri || (pri === 'todos' ? !!p.pri : p.pri === pri))
    );
  });

  // Role-scoped projects (`PV()` in prototype)
  readonly roleScopedProyectos = computed<ProyectoSsp[]>(() => {
    const me = this.auth.currentUser();
    return me.rol === 'reg'
      ? this.proyectos().filter((p) => p.uo === me.area)
      : this.proyectos();
  });

  // Role-scoped risks (`RV()` in prototype)
  readonly roleScopedRiesgos = computed<RiesgoSsp[]>(() => {
    const me = this.auth.currentUser();
    const byCui = this.projectByCui();
    return me.rol === 'reg'
      ? this.riesgos().filter((r) => byCui[r.cui]?.uo === me.area)
      : this.riesgos();
  });

  private mapBackendAlertas(
    scopedProjects: readonly ProyectoSsp[]
  ): AlertaSsp[] {
    const byCui = this.projectByCui();
    const scopedSet = new Set(scopedProjects.map((p) => p.cui));
    const risksById = new Map(this.riesgos().map((r) => [r.id, r]));

    return this.backendAlertas()
      .filter((a) => scopedSet.has(a.cui))
      .map((a): AlertaSsp => {
        const proj = byCui[a.cui] ?? scopedProjects.find((p) => p.cui === a.cui)!;
        const rk = a.riesgoId ? (risksById.get(String(a.riesgoId)) ?? null) : null;
        return {
          sev: a.severidad,
          k: a.codigo,
          rn: a.titulo,
          p: proj,
          txt: a.texto,
          f: a.fechaReferencia ?? '',
          sit: a.situacion,
          rk,
          hid: a.hitoId ? String(a.hitoId) : undefined,
        };
      });
  }

  // All alerts for visible projects
  readonly visibleAlertas = computed<AlertaSsp[]>(() => {
    const vis = this.visibleProyectos();
    if (this.auth.hasBackendSession()) {
      return this.mapBackendAlertas(vis);
    }
    return computeAlertas(
      vis,
      this.riesgos(),
      this.parametros(),
      this.revisiones(),
      this.auth.fechaCorte()
    );
  });

  // All alerts for role-scoped projects (used by Bell popover)
  readonly roleAlertas = computed<AlertaSsp[]>(() => {
    const scoped = this.roleScopedProyectos();
    if (this.auth.hasBackendSession()) {
      return this.mapBackendAlertas(scoped);
    }
    return computeAlertas(
      scoped,
      this.riesgos(),
      this.parametros(),
      this.revisiones(),
      this.auth.fechaCorte()
    );
  });

  // Total critical alerts scoped to current user role/unit (used by Sidebar & Header badge)
  readonly criticalAlertsCount = computed<number>(() => {
    return this.roleAlertas().filter((a) => a.sev === 'Crítica').length;
  });

  // Pending weekly registrations count (`#navSegN`)
  readonly pendingSegCount = computed<number>(() => {
    const me = this.auth.currentUser();
    const segs = this.seguimientos();
    return this.proyectos().filter(
      (p) => (me.rol !== 'reg' || this.auth.isAssignedToMe(p.uo, p.asig)) && !isSegOk(p, segs)
    ).length;
  });

  getProject(cui: string): ProyectoSsp | undefined {
    return this.projectByCui()[cui];
  }

  getProjectRisks(cui: string): RiesgoSsp[] {
    return this.riesgos().filter((r) => r.cui === cui);
  }

  getProjectActiveRisks(cui: string): RiesgoSsp[] {
    return this.riesgos().filter((r) => r.cui === cui && isActiveRisk(r));
  }

  getProjectLevel(cui: string): NivelRiesgo | null {
    const computed = projectRiskLevel(cui, this.riesgos(), this.parametros());
    if (computed) return computed;
    const lvl = this.getProject(cui)?.riesgoNivel;
    return lvl === 'CRÍTICO' || lvl === 'ALTA' || lvl === 'MODERADA' || lvl === 'BAJA'
      ? lvl
      : null;
  }

  getRiskScore(r: Pick<RiesgoSsp, 'p' | 'i'>): number {
    return scoreRisk(r, this.parametros());
  }

  getRiskLevel(r: Pick<RiesgoSsp, 'p' | 'i' | 'mitigable'>): NivelRiesgo {
    return lvlOfRisk(r, this.parametros());
  }

  getSuggestionsForProject(cui: string): Array<SugerenciaRiesgoSsp & { k: number }> {
    const p = this.getProject(cui);
    if (!p) return [];
    return sugForProject(p, this.getProjectRisks(cui), this.sugerencias());
  }

  setProjectViewMode(mode: 'tabla' | 'cards'): void {
    this.projectViewMode.set(mode);
    this.storage.set('pv', mode);
  }

  updateProjectFilter<K extends keyof ProjectFiltersState>(
    key: K,
    value: ProjectFiltersState[K]
  ): void {
    this.projectFilters.update((prev) => {
      const next = { ...prev, [key]: value };
      if (key !== 'page') {
        next.page = 1;
      }
      if (key === 'dep') {
        next.prov = '';
        next.dist = '';
      }
      if (key === 'prov') {
        next.dist = '';
      }
      return next;
    });
  }

  clearAllProjectFilters(): void {
    this.projectFilters.update((prev) => ({
      ...DEFAULT_PROJECT_FILTERS,
      mine: prev.mine,
      sort: prev.sort,
    }));
    this.priFilter.set('');
  }

  updateRiskFilter<K extends keyof RiskFiltersState>(key: K, value: RiskFiltersState[K]): void {
    this.riskFilters.update((prev) => ({ ...prev, [key]: value }));
  }

  toggleMatrixCell(p: ProbabilidadLabel, i: ImpactoLabel): void {
    const cur = this.matrixCellFilter();
    if (cur && cur.p === p && cur.i === i) {
      this.matrixCellFilter.set(null);
    } else {
      this.matrixCellFilter.set({ p, i });
    }
  }

  clearMatrixAndCatFilters(): void {
    this.matrixCellFilter.set(null);
    this.catFilter.set('');
  }

  // Global search results (commitments, projects, risks)
  searchGlobal(rawQuery: string): {
    commitments: CompromisoSsp[];
    projects: ProyectoSsp[];
    risks: RiesgoSsp[];
  } {
    const q = normalizeSearchText(rawQuery.trim());
    if (q.length < 2) {
      return { commitments: [], projects: [], risks: [] };
    }
    const scopedProjects = this.roleScopedProyectos();
    const allowedCuis = new Set(scopedProjects.map((p) => p.cui));
    const projects = scopedProjects
      .filter((p) =>
        normalizeSearchText(`${p.cui} ${p.corto} ${p.dist} ${p.dep}`).includes(q)
      )
      .slice(0, 5);
    const risks = this.riesgos()
      .filter((r) =>
        allowedCuis.has(r.cui) &&
        normalizeSearchText(`${r.id} ${r.evento} ${r.causa}`).includes(q)
      )
      .slice(0, 5);
    const commitments = this.compromisos()
      .filter((c) =>
        allowedCuis.has(c.cui) &&
        normalizeSearchText(`${c.id} ${c.dec} ${c.prob}`).includes(q)
      )
      .slice(0, 3);
    return { commitments, projects, risks };
  }

  // --- Mutations ---

  recordWeeklyRiskReview(cui: string): Observable<boolean> {
    const me = this.auth.currentUser();
    const corte = this.auth.fechaCorte();
    const apply = (): void => {
      this.revisiones.update((prev) => {
        const next = { ...prev, [cui]: corte };
        this.storage.set('rev', next);
        return next;
      });
      this.storage.set('revby-' + cui, me.id);
    };

    if (this.auth.hasBackendSession() && this.repo.syncRevisionRiesgos) {
      return this.repo.syncRevisionRiesgos(cui).pipe(
        map((ok) => {
          if (ok) apply();
          return ok;
        })
      );
    }

    apply();
    return of(true);
  }

  saveSeguimiento(input: {
    cui: string;
    fis: number | null;
    det: string;
    completedHitoIds: Record<string, boolean>;
    reviewedRisks: boolean;
    ev: string;
    archivoEvidenciaId?: number | null;
  }): Observable<ProyectoSsp | null> {
    const me = this.auth.currentUser();
    const corte = this.auth.fechaCorte();
    const apply = (): ProyectoSsp | null => {
      let updatedProj: ProyectoSsp | null = null;
      this.proyectos.update((list) =>
        list.map((p) => {
          if (p.cui !== input.cui) return p;
          const copy: ProyectoSsp = {
            ...p,
            hitos: p.hitos.map((h) =>
              input.completedHitoIds[h.id] ? { ...h, est: 'Cumplido', real: corte } : h
            ),
            hist: [...p.hist],
          };
          if (input.fis != null) {
            copy.fis = +input.fis;
            if (copy.hist.length && copy.hist[copy.hist.length - 1].f === corte) {
              copy.hist[copy.hist.length - 1] = {
                ...copy.hist[copy.hist.length - 1],
                fis: +input.fis,
              };
            } else {
              copy.hist.push({ f: corte, fis: +input.fis, prog: copy.prog ?? 0 });
            }
          }
          updatedProj = copy;
          return copy;
        })
      );

      if (input.reviewedRisks) {
        this.revisiones.update((prev) => {
          const next = { ...prev, [input.cui]: corte };
          this.storage.set('rev', next);
          return next;
        });
      }

      this.seguimientos.update((prev) => {
        const next: Record<string, SeguimientoSemanal> = {
          ...prev,
          [input.cui]: {
            f: corte,
            u: me.id,
            fis: input.fis,
            det: input.det,
            ev: input.ev,
          },
        };
        this.storage.set('seg', next);
        return next;
      });
      return updatedProj;
    };

    const completedIds = Object.entries(input.completedHitoIds)
      .filter(([, checked]) => checked)
      .map(([id]) => Number(id))
      .filter((n) => !Number.isNaN(n));

    if (this.auth.hasBackendSession() && this.repo.syncSeguimiento) {
      return this.repo
        .syncSeguimiento({
          cui: input.cui,
          fis: input.fis,
          det: input.det,
          completedHitoIds: completedIds,
          reviewedRisks: input.reviewedRisks,
          archivoEvidenciaId: input.archivoEvidenciaId ?? null,
        })
        .pipe(map((ok) => (ok ? apply() : null)));
    }

    return of(apply());
  }

  saveRiesgo(
    draft: RiesgoSsp,
    previousP?: ProbabilidadLabel,
    previousI?: ImpactoLabel
  ): Observable<{ saved: RiesgoSsp; toastMsg: string } | null> {
    const me = this.auth.currentUser();
    const corte = this.auth.fechaCorte();
    const copy: RiesgoSsp = cloneJson(draft);
    const list = this.riesgos();
    const isNew = !draft.id;

    if (copy.id && previousP && previousI && (copy.p !== previousP || copy.i !== previousI)) {
      copy.hist.push({
        f: corte,
        p: copy.p,
        i: copy.i,
        n: 'Re-evaluación',
        u: me.id,
      });
    }

    if (isNew) {
      const yr = corte.slice(2, 4) || String(new Date().getFullYear()).slice(2, 4);
      const maxNum = Math.max(0, ...list.map((x) => +x.id.slice(5) || 0));
      copy.id = `R-${yr}-${String(maxNum + 1).padStart(4, '0')}`;
      copy.hist = [
        {
          f: corte,
          p: copy.p,
          i: copy.i,
          n: copy.estado === 'Propuesto' ? 'Notificado por la UPP' : 'Registro inicial',
          u: me.id,
        },
      ];
      if (copy.acc.length && copy.estado === 'Identificado') {
        copy.estado = 'En tratamiento';
      }
    }

    if (me.rol === 'reg') {
      copy.val = me.valida ? 'Validado' : 'Por validar';
      copy.valBy = me.valida ? me.id : '';
      copy.valF = me.valida ? corte : '';
      if (!me.valida) {
        copy.obs = '';
      }
    }
    copy.act = me.id;
    copy.actF = corte;

    const buildToast = (risk: RiesgoSsp): string => {
      const p = this.getProject(risk.cui);
      const uoLabel = p ? this.auth.formatAreaLabel(p.uo) : '';
      const validatorName = p
        ? (VALIDATOR_ROLE_LABEL_BY_UO[p.uo] ?? `Coordinación ${uoLabel}`)
        : 'Coordinación de UO';
      const displayCode = risk.codigo || risk.id;
      return risk.estado === 'Propuesto'
        ? `Riesgo ${displayCode} notificado a ${uoLabel}: queda Propuesto`
        : me.rol === 'reg' && !me.valida
          ? `Riesgo ${displayCode} guardado. Pasa a validación de ${validatorName}`
          : `Riesgo ${displayCode} guardado y validado por ${me.nombre}`;
    };

    if (this.auth.hasBackendSession() && this.repo.syncRiesgo) {
      return this.repo.syncRiesgo(copy, isNew).pipe(
        map((det) => {
          if (!det) return null;
          copy.id = String(det.resumen.id);
          copy.codigo = det.resumen.codigo;
          copy.version = det.resumen.version;
          this.upsertRiskInStore(copy);
          return { saved: copy, toastMsg: buildToast(copy) };
        })
      );
    }

    this.upsertRiskInStore(copy);
    return of({ saved: copy, toastMsg: buildToast(copy) });
  }

  acceptProposedRisk(risk: RiesgoSsp): Observable<RiesgoSsp | null> {
    const me = this.auth.currentUser();
    const corte = this.auth.fechaCorte();
    const copy: RiesgoSsp = cloneJson(risk);
    copy.estado = copy.acc.length ? 'En tratamiento' : 'Identificado';
    copy.hist.push({
      f: corte,
      p: copy.p,
      i: copy.i,
      n: 'Aceptado por la UO',
      u: me.id,
    });
    copy.act = me.id;
    copy.actF = corte;

    if (this.auth.hasBackendSession() && this.repo.syncAcceptRisk) {
      return this.repo.syncAcceptRisk(copy.id).pipe(
        map((det) => {
          if (!det) return null;
          copy.version = det.resumen.version;
          this.upsertRiskInStore(copy);
          return copy;
        })
      );
    }

    this.upsertRiskInStore(copy);
    return of(copy);
  }

  rejectProposedRisk(risk: RiesgoSsp, motivo: string): Observable<RiesgoSsp | null> {
    const me = this.auth.currentUser();
    const corte = this.auth.fechaCorte();
    const copy: RiesgoSsp = cloneJson(risk);
    copy.estado = 'Rechazado';
    copy.rech = { u: me.id, f: corte, mot: motivo.trim() };
    copy.hist.push({
      f: corte,
      p: copy.p,
      i: copy.i,
      n: 'Rechazado: ' + motivo.trim(),
      u: me.id,
    });
    copy.act = me.id;
    copy.actF = corte;

    if (this.auth.hasBackendSession() && this.repo.syncRejectRisk) {
      return this.repo.syncRejectRisk(copy.id, motivo.trim()).pipe(
        map((ok) => {
          if (!ok) return null;
          this.upsertRiskInStore(copy);
          return copy;
        })
      );
    }

    this.upsertRiskInStore(copy);
    return of(copy);
  }

  validateRisk(risk: RiesgoSsp): Observable<RiesgoSsp | null> {
    const me = this.auth.currentUser();
    const copy: RiesgoSsp = cloneJson(risk);
    copy.val = 'Validado';
    copy.valBy = me.id;
    copy.valF = this.auth.fechaCorte();
    copy.obs = '';

    if (this.auth.hasBackendSession() && this.repo.syncValidateRisk) {
      return this.repo.syncValidateRisk(copy.id).pipe(
        map((ok) => {
          if (!ok) return null;
          this.upsertRiskInStore(copy);
          return copy;
        })
      );
    }

    this.upsertRiskInStore(copy);
    return of(copy);
  }

  observeRisk(risk: RiesgoSsp, observacion: string): Observable<RiesgoSsp | null> {
    const me = this.auth.currentUser();
    const copy: RiesgoSsp = cloneJson(risk);
    copy.val = 'Observado';
    copy.valBy = me.id;
    copy.valF = this.auth.fechaCorte();
    copy.obs = observacion.trim();

    if (this.auth.hasBackendSession() && this.repo.syncObserveRisk) {
      return this.repo.syncObserveRisk(copy.id, observacion.trim()).pipe(
        map((ok) => {
          if (!ok) return null;
          this.upsertRiskInStore(copy);
          return copy;
        })
      );
    }

    this.upsertRiskInStore(copy);
    return of(copy);
  }

  private upsertRiskInStore(risk: RiesgoSsp): void {
    this.riesgos.update((prev) => {
      const idx = prev.findIndex((x) => x.id === risk.id);
      const next = idx >= 0 ? prev.map((x, i) => (i === idx ? risk : x)) : [...prev, risk];
      this.storage.set('riesgos', next);
      return next;
    });
  }

  saveCompromiso(
    draft: CompromisoSsp,
    archivoEvidenciaId?: number | null
  ): Observable<CompromisoSsp | null> {
    const isNew = !draft.id;
    const copy: CompromisoSsp = cloneJson(draft);
    const list = this.compromisos();
    if (isNew) {
      const maxNum = Math.max(0, ...list.map((x) => +x.id.slice(2) || 0));
      copy.id = 'C-' + String(maxNum + 1).padStart(3, '0');
    }

    const upsertLocal = (item: CompromisoSsp): void => {
      this.compromisos.update((prev) => {
        const idx = prev.findIndex((x) => x.id === item.id);
        const next = idx >= 0 ? prev.map((x, i) => (i === idx ? item : x)) : [...prev, item];
        this.storage.set('comp', next);
        return next;
      });
    };

    if (this.auth.hasBackendSession() && this.repo.syncCompromiso) {
      return this.repo.syncCompromiso(copy, isNew, archivoEvidenciaId).pipe(
        map((res) => {
          if (!res) return null;
          copy.id = String(res.id);
          copy.codigo = res.codigo;
          copy.version = res.version;
          upsertLocal(copy);
          return copy;
        })
      );
    }

    upsertLocal(copy);
    return of(copy);
  }

  savePriorizado(input: {
    modo: 'nuevo' | 'edit' | 'out';
    cui: string;
    tipo: PriorizadoTipo;
    meta: string;
    fm: string;
    sust: string;
    mot: string;
    archivoSustentoId?: number | null;
  }): Observable<boolean> {
    const me = this.auth.currentUser();
    const applyLocal = (): void => {
      const currentPris = { ...this.priorizados() };
      const currentHist = [...this.priorizadosHist()];
      const ant = currentPris[input.cui];

      if (input.modo === 'out') {
        if (ant) {
          currentHist.push({
            f: this.auth.fechaCorte(),
            cui: input.cui,
            acc: 'Retiro',
            de: ant.tipo,
            a: '',
            mot: input.mot,
            u: me.id,
          });
        }
        delete currentPris[input.cui];
      } else if (input.modo === 'nuevo') {
        currentPris[input.cui] = {
          tipo: input.tipo,
          meta: input.meta,
          fm: input.fm,
          sust: input.sust,
          desde: this.auth.fechaCorte(),
          u: me.id,
        };
        currentHist.push({
          f: this.auth.fechaCorte(),
          cui: input.cui,
          acc: 'Inclusión',
          de: '',
          a: input.tipo,
          mot: input.mot || 'Incluido en la cartera priorizada',
          u: me.id,
        });
      } else {
        const oldTipo = ant ? ant.tipo : input.tipo;
        currentHist.push({
          f: this.auth.fechaCorte(),
          cui: input.cui,
          acc: oldTipo !== input.tipo ? 'Cambio de tipo' : 'Cambio de meta',
          de: oldTipo,
          a: input.tipo,
          mot: input.mot,
          u: me.id,
        });
        currentPris[input.cui] = {
          ...(ant || { desde: this.auth.fechaCorte(), u: me.id }),
          tipo: input.tipo,
          meta: input.meta,
          fm: input.fm,
          sust: input.sust,
        };
      }

      this.priorizados.set(currentPris);
      this.priorizadosHist.set(currentHist);
      this.storage.set('pri', currentPris);
      this.storage.set('prih', currentHist);

      this.proyectos.update((list) =>
        list.map((p) => {
          const px = currentPris[p.cui] || null;
          return {
            ...p,
            pri: px ? px.tipo : '',
            priX: px,
          };
        })
      );
    };

    if (this.auth.hasBackendSession() && this.repo.syncPriorizado) {
      return this.repo.syncPriorizado(input).pipe(
        map((ok) => {
          if (ok) applyLocal();
          return ok;
        })
      );
    }

    applyLocal();
    return of(true);
  }

  updateParametros(updater: (current: ParametrosSsp) => ParametrosSsp): Observable<boolean> {
    const next = updater(cloneJson(this.parametros()));
    if (this.auth.hasBackendSession() && this.repo.syncParametros) {
      return this.repo.syncParametros(next).pipe(
        map((ok) => {
          if (ok) {
            this.parametros.set(next);
            this.storage.set('params', next);
          }
          return ok;
        })
      );
    }
    this.parametros.set(next);
    this.storage.set('params', next);
    return of(true);
  }

  resetParametrosOece(): Observable<boolean> {
    const def = cloneJson(DEFAULT_OECE_PARAMS);
    if (this.auth.hasBackendSession() && this.repo.syncRestablecerOece) {
      return this.repo.syncRestablecerOece().pipe(
        map((ok) => {
          if (ok) {
            this.parametros.set(def);
            this.storage.set('params', def);
          }
          return ok;
        })
      );
    }
    this.parametros.set(def);
    this.storage.set('params', def);
    return of(true);
  }

  recordExportTrace(kind: ExportKindCode, label: string, fmt: string, payload: string): ExportTraceItem {
    const me = this.auth.currentUser();
    const now = new Date();
    const pad = (n: number): string => String(n).padStart(2, '0');
    const fecha = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
    const hora = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const raw = `${kind}|${label}|${fmt}|${me.id}|${fecha}|${hora}|${payload.length}|${payload.slice(0, 240)}`;
    let h = 0x811c9dc5;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    const cod = `PNSR-${kind}-${(h >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
    const rec: ExportTraceItem = {
      cod,
      kind,
      label,
      fmt,
      u: me.id,
      fecha,
      hora,
      corte: this.auth.fechaCorte(),
    };

    this.exportTraces.update((prev) => {
      const next = [rec, ...prev].slice(0, 60);
      this.storage.set('exp', next);
      return next;
    });

    return rec;
  }

  verifyExportCode(rawCode: string): ExportTraceItem | false | null {
    const c = (rawCode || '').trim().toUpperCase();
    if (!c) return null;
    return this.exportTraces().find((x) => x.cod === c) || false;
  }

  refreshFromBackend(): void {
    this.hydrateFromBackend();
    this.auth.loadMe().subscribe();
  }
}
