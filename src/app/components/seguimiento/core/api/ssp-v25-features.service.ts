import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { SspDomainStore } from '../../components/cartera/data-access/ssp-domain.store';
import {
  DestrabeCargaLog,
  DestrabeColMap,
  DestrabeProcesoEtapa,
  DestrabeRegistro,
  ProyectoSsp,
  SeguimientoSemanal,
} from '../../components/cartera/models/ssp.models';
import {
  AreaUsuario,
  AuditEventTipo,
  AuditLogEntry,
  PerfilBaseKey,
  RolUsuario,
  Usuario,
} from '../auth/auth.models';
import { SspAuthService } from '../auth/auth.service';

export interface AsignacionProyectoMap {
  [cui: string]: {
    asig?: string;
    asigV?: string;
  };
}

export interface EquipoBulkRow {
  cui: string;
  asigId: string;
  asigNombre: string;
  asigVId: string;
  asigVNombre: string;
  ok: boolean;
  error?: string;
}

export interface DestrabePreviewRow {
  cui: string;
  existe: boolean;
  proyectoNombre: string;
  es: string;
  mot: string;
  fPar: string;
  fEst: string;
  acc: string;
  resp: string;
  sub: string;
  det: string;
  ok: boolean;
}

export interface TableroDrillFilter {
  uo?: string;
  estado?: string;
  riesgo?: string;
  culm?: string;
  dep?: string;
  eo?: string;
  quick?: 'all' | 'pri' | 'comp' | 'cont' | 'par';
}

interface EquipoUsuarioApiDto {
  id: number;
  nombre: string;
  cargo: string;
  area: string;
  sub: string;
  rol: string;
  valida: boolean;
  coord: boolean;
  activo: boolean;
}

interface DestrabeFichaApiDto {
  id: number;
  cui: string;
  es: string;
  sub?: string | null;
  mot?: string | null;
  hito?: string | null;
  fPar?: string | null;
  fEst?: string | null;
  estSit?: string | null;
  acc?: string | null;
  accR?: string | null;
  resp?: string | null;
  pres2027?: number | null;
  apm2027?: number | null;
  procesoSeleccionJson?: string | null;
  motivoInclusionRetiro?: string | null;
  fUpd: string;
}

interface DestrabeCargaLogApiDto {
  id: number;
  fecha: string;
  archivo: string;
  hoja: string;
  usuario: string;
  totalFilas: number;
  aplicadas: number;
  omitidas: number;
}

interface DestrabeEstadoApiResponse {
  fichas: DestrabeFichaApiDto[];
  cargas: DestrabeCargaLogApiDto[];
}

const VALID_ES_PARALIZADA = new Set(['Paralizada', 'Reactivada', 'Destrabada']);

export const DEFAULT_PROCESO_SELECCION: DestrabeProcesoEtapa[] = [
  { etapa: 'Convocatoria', prog: '', real: '' },
  { etapa: 'Buena pro', prog: '', real: '' },
  { etapa: 'Consentimiento', prog: '', real: '' },
  { etapa: 'Contrato', prog: '', real: '' },
];

/**
 * Servicio de capacidades v25 conectado al backend real (/api/v1/equipo, /api/v1/destrabe, /api/v1/seguimiento/validar).
 * Sin datos mock ni valores de prototipo.
 */
@Injectable({ providedIn: 'root' })
export class SspV25FeaturesService {
  private readonly store = inject(SspDomainStore);
  private readonly auth = inject(SspAuthService);
  private readonly http = inject(HttpClient, { optional: true });
  private readonly apiBase = environment.sscpiApiUrl || '/api/v1';

  readonly asignaciones = signal<AsignacionProyectoMap>({});
  readonly destrabeMap = signal<Record<string, DestrabeRegistro>>({});
  readonly eoOverrides = signal<Record<string, { eo: string; sub?: string }>>({});
  readonly destrabeCargas = signal<DestrabeCargaLog[]>([]);
  readonly segValidaciones = signal<
    Record<string, Pick<SeguimientoSemanal, 'valEstado' | 'valUsuario' | 'valFecha' | 'valObs'>>
  >({});

  readonly teamUsers = signal<Usuario[]>([]);
  readonly v25Audit = signal<AuditLogEntry[]>([]);
  readonly dfPctThreshold = computed<number>(() => this.store.parametros().dfPct ?? 15);

  readonly pendingDrillFilter = signal<TableroDrillFilter | null>(null);
  private hydratedBackend = false;

  constructor() {
    effect(() => {
      const hasSession = this.auth.hasBackendSession();
      if (hasSession && !this.hydratedBackend) {
        this.hydratedBackend = true;
        this.hydrateFromBackend();
      } else if (!hasSession && this.hydratedBackend) {
        this.hydratedBackend = false;
        this.asignaciones.set({});
        this.destrabeMap.set({});
        this.eoOverrides.set({});
        this.destrabeCargas.set([]);
        this.segValidaciones.set({});
        this.teamUsers.set([]);
        this.v25Audit.set([]);
      }
    });
  }

  hydrateFromBackend(): void {
    if (!this.http || !this.auth.hasBackendSession()) return;

    if (this.auth.hasPermission('equipo.ver')) {
      this.http
        .get<EquipoUsuarioApiDto[]>(`${this.apiBase}/equipo/usuarios`)
        .pipe(catchError(() => of(null)))
        .subscribe((rows) => {
          if (!rows) return;
          const mapped: Usuario[] = rows.map((u) => ({
            id: String(u.id),
            nombre: u.nombre,
            cargo: u.cargo,
            area: this.normalizeArea(u.area),
            sub: u.sub ?? '',
            rol: (u.rol as RolUsuario) || 'reg',
            valida: u.valida,
            coord: u.coord,
            activo: u.activo,
          }));
          this.setTeamUsers(mapped);
        });
    }

    if (this.auth.hasPermission('destrabe.ver')) {
      this.http
        .get<DestrabeEstadoApiResponse>(`${this.apiBase}/destrabe`)
        .pipe(catchError(() => of(null)))
        .subscribe((res) => {
        if (!res) return;
        const nextMap: Record<string, DestrabeRegistro> = {};
        const nextEo: Record<string, { eo: string; sub?: string }> = {};
        for (const f of res.fichas ?? []) {
          let proc: DestrabeProcesoEtapa[] | undefined;
          if (f.procesoSeleccionJson) {
            try {
              proc = JSON.parse(f.procesoSeleccionJson) as DestrabeProcesoEtapa[];
            } catch {
              proc = undefined;
            }
          }
          nextMap[f.cui] = {
            cui: f.cui,
            es: f.es,
            sub: f.sub ?? '',
            mot: f.mot ?? '',
            hito: f.hito ?? '',
            fPar: f.fPar ?? '',
            fEst: f.fEst ?? '',
            estSit: f.estSit ?? '',
            det: f.estSit ?? '',
            acc: f.acc ?? '',
            accR: f.accR ?? '',
            resp: f.resp ?? '',
            pres2027: f.pres2027 ?? null,
            apm2027: f.apm2027 ?? null,
            procesoSeleccion: proc,
            motivoInclusionRetiro: f.motivoInclusionRetiro ?? '',
            fUpd: f.fUpd,
          };
          nextEo[f.cui] = { eo: f.es, sub: f.sub ?? '' };
        }
        this.destrabeMap.set(nextMap);
        this.eoOverrides.set(nextEo);

        const logs: DestrabeCargaLog[] = (res.cargas ?? []).map((c) => ({
          id: String(c.id),
          fecha: new Date(c.fecha).toLocaleString('es-PE'),
          archivo: c.archivo,
          hoja: c.hoja,
          usuario: c.usuario,
          totalFilas: c.totalFilas,
          aplicadas: c.aplicadas,
          omitidas: c.omitidas,
        }));
        this.destrabeCargas.set(logs);
      });
    }
  }

  private normalizeArea(raw: string): AreaUsuario {
    const up = (raw || '').trim().toUpperCase();
    if (up === 'AMAZONIA_RURAL' || up === 'AMAZONÍA RURAL') return 'AMAZONÍA RURAL';
    if (up === 'PIASAR') return 'PIASAR';
    if (up === 'UPP') return 'UPP';
    if (up === 'DE') return 'DE';
    return 'UTP';
  }

  setTeamUsers(users: Usuario[]): void {
    this.teamUsers.set(users);
  }

  setDfPctThreshold(val: number): void {
    const clamped = Math.max(1, Math.min(50, Math.round(val)));
    this.store.updateParametros((pr) => ({ ...pr, dfPct: clamped })).subscribe();
  }

  private addAuditEntry(tipo: AuditEventTipo, acc: string, det: string): void {
    const me = this.auth.currentUser();
    const item: AuditLogEntry = {
      id: `V25-${Date.now()}`,
      ts: new Date().toISOString().slice(0, 16).replace('T', ' '),
      u: me.nombre,
      un: me.cargo || 'Usuario',
      area: me.area,
      perf: (me.rol as PerfilBaseKey) || 'reg',
      tipo,
      acc,
      det,
    };
    const next = [item, ...this.v25Audit()].slice(0, 50);
    this.v25Audit.set(next);
  }

  /** Proyectos enriquecidos con asignaciones y estado de paralización */
  readonly projectsEnriched = computed<ProyectoSsp[]>(() => {
    const asig = this.asignaciones();
    const eoc = this.eoOverrides();
    return this.store.proyectos().map((p) => {
      const ov = asig[p.cui];
      const eoOv = eoc[p.cui];
      const eo = eoOv?.eo ?? p.eo ?? '';
      return {
        ...p,
        asig: ov?.asig ?? p.asig,
        asigV: ov?.asigV ?? p.asigV,
        eo,
        eoSub: eoOv?.sub ?? p.eoSub ?? '',
        par: eo ? eo === 'Paralizada' : Boolean(p.par || /paralizada/i.test(p.estado)),
      };
    });
  });

  /** Subunidad normativa v25 del proyecto ('E' Estudios, 'EP' Ejecución, '*' PIASAR/AR) */
  pSub(p: ProyectoSsp): 'E' | 'EP' | '*' {
    if (p.uo !== 'UTP') return '*';
    if (p.sub === 'E' || p.sub === 'EP') return p.sub;
    return p.etapa === 'Ficha técnica' || p.etapa === 'Expediente técnico' ? 'E' : 'EP';
  }

  /** ¿El usuario puede ser asignado como validador? */
  canValUser(u: Usuario | null | undefined): boolean {
    return !!u && u.rol === 'reg' && u.activo !== false && (Boolean(u.valida) || Boolean(u.coord));
  }

  /** ¿El coordinador cubre este proyecto? */
  coordCovers(u: Usuario | null | undefined, p: ProyectoSsp): boolean {
    if (!this.auth.isCoordUser(u) || !u) return false;
    if (u.area !== p.uo) return false;
    const subU = this.auth.subOfUser(u);
    return subU === '*' || subU === this.pSub(p);
  }

  /** Coordinador asignado automáticamente por unidad/subunidad */
  coordOf(p: ProyectoSsp): Usuario | null {
    const pool = this.teamUsers().length ? this.teamUsers() : [this.auth.currentUser()];
    const coords = pool.filter((u) => this.coordCovers(u, p));
    return coords[0] ?? null;
  }

  /** Validador efectivo del proyecto (asigV explícito o coordinador fallback) */
  vldOf(p: ProyectoSsp): string {
    const ov = this.asignaciones()[p.cui];
    const asigV = ov?.asigV ?? p.asigV ?? '';
    return asigV || this.coordOf(p)?.id || '';
  }

  /** ¿El usuario actual puede validar este proyecto? */
  canValProject(p: ProyectoSsp | null | undefined): boolean {
    if (!p) return false;
    const me = this.auth.currentUser();
    if (me.rol !== 'reg') return false;
    return this.vldOf(p) === me.id;
  }

  /** Alcance v25 MINE(p): registrador, validador o coordinador de subunidad */
  isMyVisibleProject(p: ProyectoSsp): boolean {
    const me = this.auth.currentUser();
    if (this.auth.isCoordUser(me)) return this.coordCovers(me, p);
    return p.asig === me.id || p.asigV === me.id;
  }

  /** Alcance v25 MIREG(p): proyectos donde el usuario registra o coordina */
  isMyRegProject(p: ProyectoSsp): boolean {
    const me = this.auth.currentUser();
    if (this.auth.isCoordUser(me)) return this.coordCovers(me, p);
    return p.asig === me.id;
  }

  /** Cuenta de ítems pendientes por validar (excluye avances auto-registrados) */
  readonly pendingValidarCount = computed<number>(() => {
    const me = this.auth.currentUser();
    if (me.rol !== 'reg') return 0;
    const myValProjects = this.projectsEnriched().filter((p) => this.canValProject(p));
    const myValCuis = new Set(myValProjects.map((p) => p.cui));

    const segs = this.store.seguimientos();
    const vals = this.segValidaciones();
    let count = 0;
    for (const p of myValProjects) {
      const seg = segs[p.cui];
      if (!seg) continue;
      if (seg.u && (seg.u === me.id || seg.u === me.nombre)) continue;
      const vEstado = vals[p.cui]?.valEstado ?? seg.valEstado;
      if (vEstado !== 'validado') count++;
    }
    for (const r of this.store.riesgos()) {
      if (myValCuis.has(r.cui) && r.estado !== 'Cerrado' && r.val !== 'Validado') {
        count++;
      }
    }
    return count;
  });

  /** Cuenta de proyectos sin registrador asignado */
  readonly pendingEquipoCount = computed<number>(() => {
    const me = this.auth.currentUser();
    if (!this.auth.canManageEquipo()) return 0;
    return this.projectsEnriched().filter((p) => {
      const inScope = this.auth.isCoordUser(me)
        ? this.coordCovers(me, p)
        : me.rol === 'jefe'
          ? p.uo === me.area
          : true;
      return inScope && !p.asig;
    }).length;
  });

  /** Registra o actualiza la asignación (persiste en backend + estado local) */
  assignProject(cui: string, asig: string, asigV: string, motivo?: string): void {
    const current = { ...this.asignaciones() };
    current[cui] = { asig, asigV };
    this.asignaciones.set(current);

    this.store.proyectos.update((list) =>
      list.map((p) => (p.cui === cui ? { ...p, asig, asigV } : p)),
    );

    if (this.http && this.auth.hasBackendSession()) {
      const toLong = (v: string): number | null => {
        const n = Number(v);
        return v && Number.isFinite(n) && n > 0 ? n : null;
      };
      this.http
        .put(`${this.apiBase}/equipo/asignaciones/${encodeURIComponent(cui)}`, {
          usuarioIdResponsable: toLong(asig),
          usuarioIdValidador: toLong(asigV),
          motivo: motivo ?? null,
        })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }

    this.addAuditEntry(
      'Asignación de proyectos',
      'Asignación individual',
      `CUI ${cui}: Reg=${asig || '—'} · Val=${asigV || 'Coordinador'}${motivo ? ` (${motivo})` : ''}`,
    );
  }

  /** Cambia rol Registrador ↔ Validador de un integrante del equipo */
  toggleTeamUserValidator(userId: string, esValidador: boolean, motivo: string): void {
    const nextUsers = this.teamUsers().map((u) =>
      u.id === userId ? { ...u, valida: esValidador } : u,
    );
    this.setTeamUsers(nextUsers);

    if (!esValidador) {
      const nextAsig = { ...this.asignaciones() };
      for (const [cui, entry] of Object.entries(nextAsig)) {
        if (entry.asigV === userId) {
          nextAsig[cui] = { ...entry, asigV: '' };
        }
      }
      this.asignaciones.set(nextAsig);
      this.store.proyectos.update((list) =>
        list.map((p) => (p.asigV === userId ? { ...p, asigV: '' } : p)),
      );
    }

    if (this.http && this.auth.hasBackendSession() && Number.isFinite(Number(userId))) {
      this.http
        .patch(`${this.apiBase}/equipo/usuarios/${Number(userId)}/perfil`, {
          esValidador,
          motivo,
        })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }

    this.addAuditEntry(
      'Usuarios y permisos',
      esValidador ? 'Habilitar validador' : 'Retirar validador',
      `Usuario ${userId}: ${esValidador ? 'Validador' : 'Registrador'} (${motivo})`,
    );
  }

  /** Aplica un lote validado de asignaciones (persiste en backend + estado local) */
  applyEquipoBatch(rows: EquipoBulkRow[]): number {
    const valid = rows.filter((r) => r.ok);
    if (!valid.length) return 0;
    const current = { ...this.asignaciones() };
    const mapByCui = new Map<string, EquipoBulkRow>();
    for (const r of valid) {
      current[r.cui] = { asig: r.asigId, asigV: r.asigVId };
      mapByCui.set(r.cui, r);
    }
    this.asignaciones.set(current);

    this.store.proyectos.update((list) =>
      list.map((p) => {
        const hit = mapByCui.get(p.cui);
        return hit ? { ...p, asig: hit.asigId, asigV: hit.asigVId } : p;
      }),
    );

    if (this.http && this.auth.hasBackendSession()) {
      const toLong = (v: string): number | null => {
        const n = Number(v);
        return v && Number.isFinite(n) && n > 0 ? n : null;
      };
      this.http
        .post(`${this.apiBase}/equipo/asignaciones/lote`, {
          items: valid.map((r) => ({
            cui: r.cui,
            usuarioIdResponsable: toLong(r.asigId),
            usuarioIdValidador: toLong(r.asigVId),
          })),
        })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }

    this.addAuditEntry(
      'Asignación de proyectos',
      'Carga masiva',
      `Carga masiva de ${valid.length} asignaciones en Mi equipo`,
    );
    return valid.length;
  }

  /** Parsea filas de Excel/CSV para asignación de equipo con validación estricta */
  parseEquipoRows(rawRows: string[][]): EquipoBulkRow[] {
    if (rawRows.length < 2) return [];
    const header = rawRows[0].map((h) => h.trim().toLowerCase());
    const idxCui = header.findIndex((h) => h.includes('cui'));
    const idxReg = header.findIndex((h) => h.includes('reg') || h.includes('responsable') || h.includes('especialista'));
    const idxVal = header.findIndex((h) => h.includes('val'));

    const users = this.teamUsers().length ? this.teamUsers() : [this.auth.currentUser()];
    const projectCuis = new Set(this.projectsEnriched().map((p) => p.cui));
    const seenCuis = new Set<string>();
    const results: EquipoBulkRow[] = [];

    for (let i = 1; i < rawRows.length; i++) {
      const row = rawRows[i];
      const cui = (row[idxCui >= 0 ? idxCui : 0] ?? '').replace(/\D/g, '');
      const regText = (row[idxReg >= 0 ? idxReg : 1] ?? '').trim();
      const valText = idxVal >= 0 ? (row[idxVal] ?? '').trim() : '';

      if (!cui) continue;
      const regUser = this.findUserByText(users, regText);
      const valUser = valText ? this.findUserByText(users, valText) : null;

      let error: string | undefined;
      if (seenCuis.has(cui)) error = 'CUI duplicado en el archivo';
      else if (!projectCuis.has(cui)) error = 'CUI no encontrado en cartera';
      else if (regText && !regUser) error = `Registrador no reconocido: "${regText}"`;
      else if (valText && !valUser) error = `Validador no reconocido: "${valText}"`;
      else if (valUser && !this.canValUser(valUser)) error = `${valUser.nombre} no tiene perfil de validador`;
      else if (regUser && valUser && regUser.id === valUser.id) {
        error = 'El registrador y validador deben ser personas distintas';
      }
      seenCuis.add(cui);

      results.push({
        cui,
        asigId: regUser?.id ?? '',
        asigNombre: regUser?.nombre ?? regText,
        asigVId: valUser?.id ?? '',
        asigVNombre: valUser?.nombre ?? valText,
        ok: !error,
        error,
      });
    }
    return results;
  }

  private findUserByText(users: Usuario[], text: string): Usuario | null {
    if (!text) return null;
    const norm = text.toLowerCase().trim();
    return (
      users.find(
        (u) =>
          u.id.toLowerCase() === norm ||
          u.nombre.toLowerCase() === norm ||
          u.nombre.toLowerCase().includes(norm),
      ) ?? null
    );
  }

  /** Valida u observa el avance semanal de un proyecto (persiste en backend) */
  validateWeeklyProgress(cui: string, estado: 'validado' | 'observado', obs = ''): void {
    const me = this.auth.currentUser();
    const today = new Date().toISOString().slice(0, 10);
    const current = { ...this.segValidaciones() };
    current[cui] = {
      valEstado: estado,
      valUsuario: me.nombre,
      valFecha: today,
      valObs: obs.trim(),
    };
    this.segValidaciones.set(current);
    this.store.seguimientos.update((map) => {
      const existing = map[cui];
      if (!existing) return map;
      return {
        ...map,
        [cui]: {
          ...existing,
          valEstado: estado,
          valUsuario: me.nombre,
          valFecha: today,
          valObs: obs.trim(),
        },
      };
    });

    if (this.http && this.auth.hasBackendSession()) {
      this.http
        .patch(`${this.apiBase}/seguimiento/${encodeURIComponent(cui)}/validar`, {
          estado,
          observacion: obs.trim() || null,
        })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }

    this.addAuditEntry(
      'Seguimiento',
      `Validación ${estado}`,
      `CUI ${cui}: avance ${estado}${obs ? ` — ${obs}` : ''}`,
    );
  }

  /** Guarda ficha completa de 15 campos de destrabe (persiste en backend) */
  saveDestrabe(reg: DestrabeRegistro): void {
    const today = new Date().toISOString().slice(0, 10);
    const nextMap = { ...this.destrabeMap() };
    nextMap[reg.cui] = { ...reg, fUpd: today };
    this.destrabeMap.set(nextMap);

    const nextEo = { ...this.eoOverrides() };
    nextEo[reg.cui] = { eo: reg.es, sub: reg.sub ?? '' };
    this.eoOverrides.set(nextEo);

    if (this.http && this.auth.hasBackendSession()) {
      this.http
        .put(`${this.apiBase}/destrabe/${encodeURIComponent(reg.cui)}`, {
          es: reg.es,
          sub: reg.sub ?? null,
          mot: reg.mot ?? null,
          hito: reg.hito ?? null,
          fPar: reg.fPar ?? null,
          fEst: reg.fEst ?? null,
          estSit: reg.estSit ?? reg.det ?? null,
          acc: reg.acc ?? null,
          accR: reg.accR ?? null,
          resp: reg.resp ?? null,
          pres2027: reg.pres2027 ?? null,
          apm2027: reg.apm2027 ?? null,
          procesoSeleccionJson: reg.procesoSeleccion ? JSON.stringify(reg.procesoSeleccion) : null,
          motivoInclusionRetiro: reg.motivoInclusionRetiro ?? null,
        })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }

    this.addAuditEntry(
      'Seguimiento',
      'Ficha de destrabe',
      `Destrabe CUI ${reg.cui}: ${reg.es}${reg.mot ? ` (${reg.mot})` : ''}`,
    );
  }

  /** Retira un proyecto del seguimiento de destrabe con motivo obligatorio */
  retireDestrabe(cui: string, motivo: string): void {
    const nextMap = { ...this.destrabeMap() };
    delete nextMap[cui];
    this.destrabeMap.set(nextMap);

    const nextEo = { ...this.eoOverrides() };
    delete nextEo[cui];
    this.eoOverrides.set(nextEo);

    if (this.http && this.auth.hasBackendSession()) {
      this.http
        .delete(`${this.apiBase}/destrabe/${encodeURIComponent(cui)}`, {
          params: { motivo },
        })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }

    this.addAuditEntry('Seguimiento', 'Retiro de destrabe', `CUI ${cui}: ${motivo}`);
  }

  /** Autodetecta columnas para la importación Excel de Obras paralizadas */
  autoDetectDestrabeColumns(headers: string[]): DestrabeColMap {
    const find = (patterns: RegExp[]): number =>
      headers.findIndex((h) => patterns.some((rx) => rx.test(h)));

    return {
      cui: Math.max(0, find([/cui/i, /c[oó]digo/i])),
      es: Math.max(1, find([/estado/i, /situaci[oó]n/i])),
      mot: find([/motivo/i, /causal/i, /raz[oó]n/i]),
      fPar: find([/fecha.*paral/i, /f\.?\s*paral/i]),
      fEst: find([/fecha.*estim/i, /reactiv/i, /destrabe/i]),
      acc: find([/acci[oó]n/i, /medida/i, /gesti[oó]n/i]),
      resp: find([/resp/i, /encarg/i, /especialista/i]),
      sub: find([/sub\s*estado/i, /detalle.*estado/i]),
      det: find([/observ/i, /detalle/i, /comentario/i]),
    };
  }

  /** Previsualiza la carga de Obras paralizadas con un mapeo de columnas */
  previewDestrabeRows(rows: string[][], map: DestrabeColMap): DestrabePreviewRow[] {
    if (rows.length < 2) return [];
    const byCui = new Map(this.projectsEnriched().map((p) => [p.cui, p]));
    const out: DestrabePreviewRow[] = [];

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const cui = (r[map.cui] ?? '').replace(/\D/g, '');
      if (!cui) continue;
      const proj = byCui.get(cui);
      const rawEs = (r[map.es] ?? 'Paralizada').trim();
      const es = VALID_ES_PARALIZADA.has(rawEs)
        ? rawEs
        : /react/i.test(rawEs)
          ? 'Reactivada'
          : /destrab/i.test(rawEs)
            ? 'Destrabada'
            : 'Paralizada';

      out.push({
        cui,
        existe: Boolean(proj),
        proyectoNombre: proj?.corto ?? proj?.nombre ?? 'No encontrado en cartera',
        es,
        mot: map.mot !== undefined && map.mot >= 0 ? (r[map.mot] ?? '').trim() : '',
        fPar: map.fPar !== undefined && map.fPar >= 0 ? (r[map.fPar] ?? '').trim() : '',
        fEst: map.fEst !== undefined && map.fEst >= 0 ? (r[map.fEst] ?? '').trim() : '',
        acc: map.acc !== undefined && map.acc >= 0 ? (r[map.acc] ?? '').trim() : '',
        resp: map.resp !== undefined && map.resp >= 0 ? (r[map.resp] ?? '').trim() : '',
        sub: map.sub !== undefined && map.sub >= 0 ? (r[map.sub] ?? '').trim() : '',
        det: map.det !== undefined && map.det >= 0 ? (r[map.det] ?? '').trim() : '',
        ok: Boolean(proj),
      });
    }
    return out;
  }

  /** Aplica la carga validada de Obras paralizadas (persiste en backend) */
  applyDestrabeCarga(
    fileName: string,
    sheetName: string,
    preview: DestrabePreviewRow[],
  ): DestrabeCargaLog {
    const me = this.auth.currentUser();
    const today = new Date().toISOString().slice(0, 10);
    const nextDtb = { ...this.destrabeMap() };
    const nextEo = { ...this.eoOverrides() };
    let aplicadas = 0;

    for (const row of preview) {
      if (!row.ok) continue;
      aplicadas++;
      nextEo[row.cui] = { eo: row.es, sub: row.sub };
      nextDtb[row.cui] = {
        ...nextDtb[row.cui],
        cui: row.cui,
        es: row.es,
        sub: row.sub,
        mot: row.mot,
        det: row.det,
        estSit: row.det,
        fPar: row.fPar,
        fEst: row.fEst,
        acc: row.acc,
        resp: row.resp,
        fUpd: today,
      };
    }

    this.destrabeMap.set(nextDtb);
    this.eoOverrides.set(nextEo);

    if (this.http && this.auth.hasBackendSession()) {
      this.http
        .post(`${this.apiBase}/destrabe/cargas`, {
          archivoNombre: fileName,
          hojaNombre: sheetName,
          items: preview
            .filter((r) => r.ok)
            .map((r) => ({
              cui: r.cui,
              es: r.es,
              sub: r.sub || null,
              mot: r.mot || null,
              fPar: r.fPar || null,
              fEst: r.fEst || null,
              acc: r.acc || null,
              resp: r.resp || null,
              det: r.det || null,
            })),
        })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }

    const log: DestrabeCargaLog = {
      id: `DTB-${Date.now()}`,
      fecha: new Date().toLocaleString('es-PE'),
      archivo: fileName,
      hoja: sheetName,
      usuario: me.nombre,
      totalFilas: preview.length,
      aplicadas,
      omitidas: preview.length - aplicadas,
    };
    const nextLogs = [log, ...this.destrabeCargas()].slice(0, 20);
    this.destrabeCargas.set(nextLogs);

    this.addAuditEntry(
      'Seguimiento',
      'Carga Obras paralizadas',
      `Carga Obras paralizadas (${fileName}): ${aplicadas} aplicadas, ${log.omitidas} omitidas`,
    );
    return log;
  }
}
