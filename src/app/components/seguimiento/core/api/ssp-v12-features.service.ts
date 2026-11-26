import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import {
  CalendarioCortesConfig,
  CartaFianzaSsp,
  ProyeccionMensualRegistro,
  ProyectoSsp,
  ValorizacionSsp,
} from '../../components/cartera/models/ssp.models';
import { diffDays, formatDateShort } from '../../components/cartera/domain/project-projection.rules';
import {
  AuditEventTipo,
  AuditLogEntry,
  PerfilBaseKey,
  UnidadOperativa,
  Usuario,
} from '../auth/auth.models';
import { SspAuthService } from '../auth/auth.service';
import { CORTE_FECHA } from '../config/institutional.constants';
import { StorageService } from '../storage/storage.service';

export const PERFIL_LABELS: Record<PerfilBaseKey, string> = {
  reg: 'Registrador',
  regv: 'Coordinador / Validador',
  upp: 'UPP',
  jefe: 'Jefe de unidad',
  dir: 'Dirección Ejecutiva',
  lec: 'Consulta',
};

export const PERFIL_DESCRIPTIONS: Record<PerfilBaseKey, string> = {
  reg: 'Registra avances semanales, proyecciones mensuales y riesgos de sus proyectos.',
  regv: 'Registra y valida los riesgos del equipo de su unidad operativa.',
  upp: 'Gestiona compromisos 2026, notifica riesgos, fija parámetros y exporta MIRA.',
  jefe: 'Supervisa alertas, planes de acción, atrasos y reportes de su unidad.',
  dir: 'Supervisa toda la cartera, registra compromisos y decisiones ejecutivas.',
  lec: 'Consulta la información de su unidad en modo solo lectura sin descargas.',
};

export const AUDIT_EVENT_TYPES: readonly AuditEventTipo[] = [
  'Acceso',
  'Usuarios y permisos',
  'Riesgos',
  'Seguimiento',
  'Compromisos',
  'Priorización',
  'Parámetros',
  'Exportaciones',
  'Evidencias',
];

export interface VentanaSemanal {
  c: string;
  ab: string;
  ve: string;
  abH: string;
  veH: string;
  st: 'prox' | 'abierto' | 'hoy' | 'venc';
  nc: string;
  nab: string;
  nve: string;
}

export interface VentanaMensual {
  ym: string;
  ab: string;
  dl: string;
  dlH: string;
  mes: string;
  mesY: string;
  st: 'prox' | 'abierto' | 'pronto' | 'hoy' | 'venc';
  rest: number;
}

export interface CorteNotificacion {
  colorClass: string;
  titulo: string;
  subtitulo: string;
  ruta: string;
}

const FERIADOS_2026 = ['2026-12-08', '2026-12-09', '2026-12-25', '2027-01-01'];
const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const RELOJ_DEFAULT = '2026-11-18T10:00';

const DEFAULT_CALENDARIO: CalendarioCortesConfig = {
  semA: 3,
  semAH: '08:00',
  semV: 4,
  semVH: '18:00',
  menN: 2,
  menH: '18:00',
  cerr: { sem: {}, men: {} },
};

const SEED_ADMIN_USERS: Usuario[] = [
  { id: 'ana', nombre: 'Ana Torres', cargo: 'Especialista de seguimiento', area: 'UTP', sub: 'Sub Unidad de Ejecución de Proyectos', rol: 'reg', activo: true },
  { id: 'luis', nombre: 'Luis Quispe', cargo: 'Coordinador', area: 'UTP', sub: 'Sub Unidad de Estudios', rol: 'reg', valida: true, activo: true },
  { id: 'marco', nombre: 'Marco Huamán', cargo: 'Especialista técnico', area: 'PIASAR', sub: 'UGP PIASAR', rol: 'reg', activo: true },
  { id: 'jorge', nombre: 'Jorge Salas', cargo: 'Coordinador', area: 'PIASAR', sub: 'UGP PIASAR', rol: 'reg', valida: true, activo: true },
  { id: 'rosa', nombre: 'Rosa Paredes', cargo: 'Especialista de seguimiento', area: 'AMAZONÍA RURAL', sub: 'UGP Amazonía Rural', rol: 'reg', activo: true },
  { id: 'carmen', nombre: 'Carmen Vega', cargo: 'Especialista de planeamiento', area: 'UPP', sub: 'Unidad de Planeamiento y Presupuesto', rol: 'upp', activo: true, perms: { admin: true } },
  { id: 'jefe_utp', nombre: 'Carlos Mendoza', cargo: 'Jefe de Unidad', area: 'UTP', sub: 'Unidad Técnica de Proyectos', rol: 'jefe', activo: true },
  { id: 'dir', nombre: 'Dirección Ejecutiva', cargo: 'Director Ejecutivo', area: 'DE', sub: 'Dirección Ejecutiva PNSR', rol: 'dir', activo: true },
  { id: 'lec_utp', nombre: 'Sofía Ramírez', cargo: 'Analista de consulta', area: 'UTP', sub: 'Seguimiento Institucional', rol: 'lec', activo: true },
];

function fnv1a(str: string): number {
  let h = 2166136261;
  for (const ch of String(str)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function weekdayOf(iso: string): number {
  return new Date(`${iso}T12:00:00`).getDay();
}

function isBusinessDay(iso: string): boolean {
  const w = weekdayOf(iso);
  return w > 0 && w < 6 && !FERIADOS_2026.includes(iso);
}

function nextWeekday(iso: string, targetWd: number): string {
  let d = addDaysIso(iso, 1);
  while (weekdayOf(d) !== targetWd) {
    d = addDaysIso(d, 1);
  }
  return d;
}

function businessDaysBetween(startIso: string, endIso: string): number {
  let count = 0;
  let d = startIso;
  while (d < endIso) {
    d = addDaysIso(d, 1);
    if (isBusinessDay(d)) count++;
  }
  return count;
}

export function perfilKeyOf(u: Pick<Usuario, 'rol' | 'valida'>): PerfilBaseKey {
  if (u.rol === 'reg' && u.valida) return 'regv';
  if (u.rol === 'upp' || u.rol === 'jefe' || u.rol === 'dir' || u.rol === 'lec') return u.rol;
  if (u.rol === 'admin') return 'upp';
  return 'reg';
}

export function formatDayLong(iso: string): string {
  if (!iso) return '—';
  return `${DIAS_SEMANA[weekdayOf(iso)]} ${formatDateShort(iso)}`;
}

export function formatDayHour(iso: string, hhmm: string): string {
  return `${formatDayLong(iso)} a las ${hhmm}`;
}

/**
 * Servicio central para las funcionalidades v12 (Calendario de Cortes, Proyección Mensual,
 * Cartas Fianza, Valorizaciones, Saldo de Obra, Administración de Usuarios y Auditoría).
 * Sincroniza con /api/v1/* cuando hay sesión JWT y mantiene respaldo reactivo local.
 */
@Injectable({ providedIn: 'root' })
export class SspV12FeaturesService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly auth = inject(SspAuthService);
  private readonly storage = inject(StorageService);
  private readonly apiBase = environment.sscpiApiUrl || '/api/v1';

  // --- Calendario de cortes y reloj ---
  readonly calendario = signal<CalendarioCortesConfig>(
    this.storage.get<CalendarioCortesConfig>('v12_plz', DEFAULT_CALENDARIO),
  );
  readonly reloj = signal<string>(this.storage.get<string>('v12_reloj', RELOJ_DEFAULT));

  // --- Proyecciones mensuales: { [cui]: { [ym]: ProyeccionMensualRegistro } } ---
  readonly proyeccionesMensuales = signal<Record<string, Record<string, ProyeccionMensualRegistro>>>(
    this.storage.get<Record<string, Record<string, ProyeccionMensualRegistro>>>('v12_prm', {}),
  );

  // --- Cartas fianza actualizadas por el registrador: { [cui]: { [cfId]: venceIso } } ---
  readonly cartasFianzaOverrides = signal<Record<string, Record<string, string>>>(
    this.storage.get<Record<string, Record<string, string>>>('v12_cfx', {}),
  );

  // --- Administración de usuarios y bitácora de auditoría ---
  readonly adminUsers = signal<Usuario[]>(
    this.storage.get<Usuario[]>('v12_users', SEED_ADMIN_USERS),
  );
  readonly auditLog = signal<AuditLogEntry[]>(
    this.storage.get<AuditLogEntry[]>('v12_aud', this.buildInitialAuditSeed()),
  );

  // --- Filtro KPI proveniente del Dashboard ---
  readonly dashboardKpiOrigin = signal<string>('');

  private get canCallApi(): boolean {
    return Boolean(this.http && this.auth.hasBackendSession());
  }

  private buildInitialAuditSeed(): AuditLogEntry[] {
    return [
      {
        id: 'AUD-001',
        ts: '2026-11-17T08:15:00',
        u: 'carmen',
        un: 'Carmen Vega',
        area: 'UPP',
        perf: 'upp',
        tipo: 'Parámetros',
        acc: 'Calendario de cortes configurado',
        det: 'Registro semanal miércoles 08:00 a jueves 18:00',
      },
      {
        id: 'AUD-002',
        ts: '2026-11-17T09:40:00',
        u: 'luis',
        un: 'Luis Quispe',
        area: 'UTP',
        perf: 'regv',
        tipo: 'Riesgos',
        acc: 'Validación de riesgo',
        det: 'Riesgo validado en unidad UTP',
      },
    ];
  }

  nowIso(): string {
    const r = this.reloj();
    if (r === 'real') {
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
    return r || RELOJ_DEFAULT;
  }

  todayIso(): string {
    return this.nowIso().slice(0, 10);
  }

  readonly relojLabel = computed<string>(() => {
    const r = this.reloj();
    const now = this.nowIso();
    const prefix = r === 'real' ? '' : 'Corte · ';
    return `${prefix}${formatDayLong(now.slice(0, 10))} · ${now.slice(11, 16)}`;
  });

  computeWeeklyWindow(corteIso: string): Omit<VentanaSemanal, 'nc' | 'nab' | 'nve'> {
    const cfg = this.calendario();
    const closed = cfg.cerr?.sem?.[corteIso];
    if (closed) {
      return {
        c: corteIso,
        ab: closed.ab,
        ve: closed.ve || closed.ab,
        abH: closed.abH || cfg.semAH,
        veH: closed.veH || cfg.semVH,
        st: 'venc',
      };
    }

    const ab = nextWeekday(corteIso, cfg.semA);
    let ve = ab;
    while (weekdayOf(ve) !== cfg.semV) {
      ve = addDaysIso(ve, 1);
    }
    const now = this.nowIso();
    const st: VentanaSemanal['st'] =
      now > `${ve}T${cfg.semVH}`
        ? 'venc'
        : now < `${ab}T${cfg.semAH}`
          ? 'prox'
          : now.slice(0, 10) === ve
            ? 'hoy'
            : 'abierto';
    return { c: corteIso, ab, ve, abH: cfg.semAH, veH: cfg.semVH, st };
  }

  readonly semWin = computed<VentanaSemanal>(() => {
    const corte = this.auth.fechaCorte() || CORTE_FECHA;
    const cur = this.computeWeeklyWindow(corte);
    const next = this.computeWeeklyWindow(addDaysIso(corte, 7));
    return { ...cur, nc: next.c, nab: next.ab, nve: next.ve };
  });

  nextYearMonth(ym: string): string {
    const y = Number(ym.slice(0, 4));
    const m = Number(ym.slice(5, 7));
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }

  computeMonthlyWindow(ym: string): VentanaMensual {
    const cfg = this.calendario();
    const closed = cfg.cerr?.men?.[ym];
    if (closed) {
      return {
        ym,
        ab: closed.ab,
        dl: closed.dl || closed.ab,
        dlH: closed.dlH || cfg.menH,
        mes: closed.mes || ym,
        mesY: closed.mesY || ym,
        st: 'venc',
        rest: 0,
      };
    }

    const y = Number(ym.slice(0, 4));
    const m = Number(ym.slice(5, 7));
    const pm = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
    const lastDay = new Date(y, m - 1, 0).getDate();
    const lf = `${pm}-${String(lastDay).padStart(2, '0')}`;
    let dl = addDaysIso(lf, -cfg.menN);
    while (!isBusinessDay(dl)) {
      dl = addDaysIso(dl, -1);
    }
    const mes = new Date(y, m - 1, 1)
      .toLocaleDateString('es-PE', { month: 'long' })
      .toLowerCase();
    const ab = `${pm}-01`;
    const now = this.nowIso();
    const today = now.slice(0, 10);
    const rest = today <= dl ? businessDaysBetween(today, dl) : 0;
    const st: VentanaMensual['st'] =
      now > `${dl}T${cfg.menH}`
        ? 'venc'
        : today < ab
          ? 'prox'
          : today === dl
            ? 'hoy'
            : rest <= 5
              ? 'pronto'
              : 'abierto';

    return { ym, ab, dl, dlH: cfg.menH, mes, mesY: `${mes} de ${y}`, st, rest };
  }

  readonly menWin = computed<VentanaMensual>(() => {
    const nextYm = this.nextYearMonth(this.todayIso().slice(0, 7));
    return this.computeMonthlyWindow(nextYm);
  });

  readonly segAbierto = computed<boolean>(() => {
    const st = this.semWin().st;
    return st === 'abierto' || st === 'hoy';
  });

  readonly menAbierto = computed<boolean>(() => {
    const st = this.menWin().st;
    return st !== 'venc' && st !== 'prox';
  });

  cortesDelMes(ym: string): string[] {
    const out: string[] = [];
    let d = `${ym}-01`;
    while (weekdayOf(d) !== 2) d = addDaysIso(d, 1);
    while (d.slice(0, 7) === ym) {
      out.push(d);
      d = addDaysIso(d, 7);
    }
    return out;
  }

  updateCalendario(patch: Partial<CalendarioCortesConfig>, descripcion: string): void {
    const next: CalendarioCortesConfig = { ...this.calendario(), ...patch };
    this.calendario.set(next);
    this.storage.set('v12_plz', next);
    this.recordAudit('Parámetros', 'Calendario de cortes', descripcion);

    if (this.canCallApi && this.http) {
      this.http
        .put(`${this.apiBase}/parametros/calendario-cortes`, next)
        .pipe(catchError(() => of(null)))
        .subscribe();
    }
  }

  setReloj(value: string): void {
    const next = value || 'real';
    this.reloj.set(next);
    this.storage.set('v12_reloj', next);
    this.calendario.update((c) => {
      const updated = { ...c, cerr: { sem: {}, men: {} } };
      this.storage.set('v12_plz', updated);
      return updated;
    });
    this.recordAudit(
      'Parámetros',
      'Fecha de corte simulada',
      next === 'real' ? 'Fecha y hora reales' : next.replace('T', ' '),
    );
  }

  // --- Proyección mensual ---
  getProyeccionMensual(cui: string, ym?: string): ProyeccionMensualRegistro | null {
    const key = ym || this.menWin().ym;
    return this.proyeccionesMensuales()[cui]?.[key] ?? null;
  }

  isProyeccionPendiente(cui: string): boolean {
    return !this.getProyeccionMensual(cui);
  }

  saveProyeccionMensual(
    cui: string,
    ym: string,
    registro: ProyeccionMensualRegistro,
    proyectoCorto: string,
  ): void {
    const current = this.proyeccionesMensuales();
    const next = {
      ...current,
      [cui]: { ...(current[cui] || {}), [ym]: registro },
    };
    this.proyeccionesMensuales.set(next);
    this.storage.set('v12_prm', next);
    this.recordAudit(
      'Seguimiento',
      'Proyección mensual',
      `Proyección ${ym} · ${proyectoCorto} (CUI ${cui})`,
      { cui },
    );

    if (this.canCallApi && this.http) {
      this.http
        .post(`${this.apiBase}/proyectos/${encodeURIComponent(cui)}/proyeccion-mensual`, {
          ym,
          ...registro,
        })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }
  }

  // --- Saldo de obra, Cartas Fianza y Valorizaciones ---
  isSaldoObra(p: ProyectoSsp): boolean {
    if (p.saldo !== undefined) return p.saldo;
    const isDet = /^91001(0[1-9]|1[0-3])$/.test(p.cui);
    return p.cui === '9100105' || (!isDet && p.etapa === 'Ejecución de obra' && fnv1a(p.cui) % 9 === 0);
  }

  getCartasFianza(p: ProyectoSsp): CartaFianzaSsp[] {
    const c = p.contrato;
    if (!c || p.mod !== 'Contrata' || !/obra|Expediente|Destrabe/i.test(p.etapa)) {
      return [];
    }
    const corte = this.auth.fechaCorte() || CORTE_FECHA;
    const h = fnv1a(p.cui);
    const list: CartaFianzaSsp[] = [];
    let v1 = addDaysIso(corte, (h % 300) - 6);
    if (p.cui === '9100103') v1 = addDaysIso(corte, 9);
    if (p.cui === '9100102') v1 = addDaysIso(corte, -2);

    list.push({
      id: 'fc',
      tipo: 'Fiel cumplimiento',
      de: 'Contratista',
      emp: c.ejecutor || '—',
      monto: Math.round((c.monto || 0) * 0.1),
      vence: v1,
    });
    if (p.etapa === 'Ejecución de obra' && h % 3 === 0) {
      list.push({
        id: 'ad',
        tipo: 'Adelanto directo',
        de: 'Contratista',
        emp: c.ejecutor || '—',
        monto: Math.round((c.monto || 0) * 0.1),
        vence: addDaysIso(corte, ((h >>> 3) % 380) + 25),
      });
    }
    if (c.supervisor && !/^(—|No aplica)|por contratar/i.test(c.supervisor)) {
      list.push({
        id: 'fs',
        tipo: 'Fiel cumplimiento',
        de: 'Supervisión',
        emp: c.supervisor,
        monto: Math.round((c.monto || 0) * 0.012),
        vence: addDaysIso(corte, ((h >>> 5) % 320) + 12),
      });
    }

    const overrides = this.cartasFianzaOverrides()[p.cui] || {};
    return list.map((cf) =>
      overrides[cf.id] ? { ...cf, vence: overrides[cf.id], upd: true } : cf,
    );
  }

  updateCartasFianza(
    cui: string,
    updates: Record<string, string>,
    proyectoCorto: string,
  ): void {
    if (!Object.keys(updates).length) return;
    const cur = this.cartasFianzaOverrides();
    const next = {
      ...cur,
      [cui]: { ...(cur[cui] || {}), ...updates },
    };
    this.cartasFianzaOverrides.set(next);
    this.storage.set('v12_cfx', next);
    this.recordAudit(
      'Seguimiento',
      'Actualización de cartas fianza',
      `${proyectoCorto} (CUI ${cui})`,
      { cui },
    );

    if (this.canCallApi && this.http) {
      this.http
        .patch(`${this.apiBase}/proyectos/${encodeURIComponent(cui)}/cartas-fianza`, updates)
        .pipe(catchError(() => of(null)))
        .subscribe();
    }
  }

  getCartaFianzaStatus(venceIso: string): { label: string; badgeClass: string; days: number } {
    const corte = this.auth.fechaCorte() || CORTE_FECHA;
    const d = diffDays(venceIso, corte);
    if (d < 0) {
      return {
        label: `VENCIDA HACE ${Math.abs(d)} D`,
        badgeClass: 'bg-risk-high-bg text-risk-high-text',
        days: d,
      };
    }
    if (d <= 30) {
      return {
        label: `VENCE EN ${d} D`,
        badgeClass:
          d <= 7 ? 'bg-risk-high-bg text-risk-high-text' : 'bg-risk-mid-bg text-risk-mid-text',
        days: d,
      };
    }
    return {
      label: 'VIGENTE',
      badgeClass: 'bg-risk-low-bg text-risk-low-text',
      days: d,
    };
  }

  getValorizaciones(p: ProyectoSsp): ValorizacionSsp[] {
    const c = p.contrato;
    if (!c || p.etapa !== 'Ejecución de obra' || !p.fis || p.mod !== 'Contrata') {
      return [];
    }
    const corte = this.auth.fechaCorte() || CORTE_FECHA;
    const ini = new Date(`${c.inicio || '2026-02-15'}T12:00:00`);
    const cor = new Date(`${corte}T12:00:00`);
    const mm = Math.max(
      1,
      (cor.getFullYear() - ini.getFullYear()) * 12 + cor.getMonth() - ini.getMonth(),
    );
    const n = Math.max(1, Math.min(mm, 10, Math.round(p.fis / 11)));
    const tot = ((c.monto || 0) * p.fis) / 100;
    const list: ValorizacionSsp[] = [];
    for (let i = 1; i <= n; i++) {
      const per = new Date(ini);
      per.setMonth(ini.getMonth() + (mm - n) + i - 1);
      const pg = new Date(per);
      pg.setMonth(per.getMonth() + 1);
      pg.setDate(8 + (fnv1a(p.cui + i) % 15));
      const fp = pg.toISOString().slice(0, 10);
      list.push({
        n: i,
        per: per.toLocaleDateString('es-PE', { month: 'short', year: 'numeric' }),
        monto: Math.round(tot / n),
        pago: fp <= corte ? fp : '',
        est: fp <= corte ? 'Pagada' : 'En trámite',
      });
    }
    return list;
  }

  // --- Administración de usuarios y auditoría ---
  hydrateAdminFromApi(): void {
    if (!this.canCallApi || !this.http) return;
    this.http
      .get<Usuario[]>(`${this.apiBase}/admin/usuarios`)
      .pipe(catchError(() => of(null)))
      .subscribe((users) => {
        if (users && users.length) {
          this.adminUsers.set(users);
        }
      });
    this.http
      .get<AuditLogEntry[]>(`${this.apiBase}/admin/auditoria`)
      .pipe(catchError(() => of(null)))
      .subscribe((logs) => {
        if (logs && logs.length) {
          this.auditLog.set(logs);
        }
      });
  }

  recordAudit(
    tipo: AuditEventTipo,
    acc: string,
    det: string,
    extra?: { ref?: string; cui?: string; antes?: string; despues?: string; mot?: string },
  ): void {
    const me = this.auth.currentUser();
    const entry: AuditLogEntry = {
      id: `AUD-${Date.now().toString(36).toUpperCase()}`,
      ts: this.nowIso(),
      u: me.id || 'sistema',
      un: me.nombre || 'Usuario',
      area: me.area || 'UTP',
      perf: perfilKeyOf(me),
      tipo,
      acc,
      det,
      ...extra,
    };
    const next = [entry, ...this.auditLog()].slice(0, 500);
    this.auditLog.set(next);
    this.storage.set('v12_aud', next);
  }

  saveAdminUser(
    payload: {
      id?: string;
      nombre: string;
      cargo: string;
      area: Usuario['area'];
      sub: string;
      perfil: PerfilBaseKey;
      admin: boolean;
      extra: UnidadOperativa[];
      hasta: string;
      activo: boolean;
    },
    motivo: string,
  ): { ok: boolean; error?: string; message?: string } {
    const nombre = payload.nombre.trim();
    if (!nombre || nombre.split(/\s+/).length < 2) {
      return { ok: false, error: 'Escribe nombres y apellidos.' };
    }
    if (motivo.trim().length < 5) {
      return { ok: false, error: 'Escribe el motivo del cambio (mínimo 5 caracteres).' };
    }

    const rol: Usuario['rol'] = payload.perfil === 'regv' ? 'reg' : payload.perfil;
    const valida = payload.perfil === 'regv';
    const perms: Usuario['perms'] = {};
    if (payload.admin) perms.admin = true;
    const extraClean = payload.extra.filter((u) => u !== payload.area);
    if (extraClean.length && rol !== 'upp' && rol !== 'dir') {
      perms.extra = extraClean;
      if (payload.hasta) perms.hasta = payload.hasta;
    }

    const list = this.adminUsers();
    if (!perms.admin) {
      const otherAdmin = list.some(
        (u) => u.id !== payload.id && (u.perms?.admin || u.rol === 'admin') && u.activo !== false,
      );
      if (!otherAdmin) {
        return { ok: false, error: 'Debe quedar al menos un administrador activo.' };
      }
    }

    if (!payload.id) {
      const created: Usuario = {
        id: 'u' + Date.now().toString(36),
        nombre,
        cargo: payload.cargo.trim(),
        area: payload.area,
        sub: payload.sub.trim(),
        rol,
        valida: valida || undefined,
        activo: payload.activo,
        perms,
      };
      const next = [...list, created];
      this.adminUsers.set(next);
      this.storage.set('v12_users', next);
      this.recordAudit(
        'Usuarios y permisos',
        'Creación de usuario',
        `${created.nombre} · ${PERFIL_LABELS[payload.perfil]} · ${this.auth.formatAreaLabel(created.area)}`,
        { ref: created.id, mot: motivo.trim() },
      );

      if (this.canCallApi && this.http) {
        this.http
          .post(`${this.apiBase}/admin/usuarios`, { ...created, motivo: motivo.trim() })
          .pipe(catchError(() => of(null)))
          .subscribe();
      }
      return { ok: true, message: `Usuario ${created.nombre} creado.` };
    }

    const prev = list.find((u) => u.id === payload.id);
    if (!prev) return { ok: false, error: 'Usuario no encontrado.' };

    const updated: Usuario = {
      ...prev,
      nombre,
      cargo: payload.cargo.trim(),
      area: payload.area,
      sub: payload.sub.trim(),
      rol,
      valida: valida || undefined,
      activo: payload.activo,
      perms,
    };

    const next = list.map((u) => (u.id === updated.id ? updated : u));
    this.adminUsers.set(next);
    this.storage.set('v12_users', next);
    this.recordAudit(
      'Usuarios y permisos',
      'Actualización de usuario y permisos',
      updated.nombre,
      {
        ref: updated.id,
        antes: `${PERFIL_LABELS[perfilKeyOf(prev)]} · ${prev.activo === false ? 'Desactivado' : 'Activo'}`,
        despues: `${PERFIL_LABELS[payload.perfil]} · ${updated.activo === false ? 'Desactivado' : 'Activo'}`,
        mot: motivo.trim(),
      },
    );

    if (this.canCallApi && this.http) {
      this.http
        .put(`${this.apiBase}/admin/usuarios/${encodeURIComponent(updated.id)}`, {
          ...updated,
          motivo: motivo.trim(),
        })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }

    return { ok: true, message: `Cambios guardados para ${updated.nombre}.` };
  }

  getCorteNotificaciones(totalScope: number, pendientesSem: number, pendientesMen: number): CorteNotificacion[] {
    const me = this.auth.currentUser();
    if (me.rol === 'dir' || me.rol === 'lec') return [];
    const w = this.semWin();
    const m = this.menWin();
    const isSummary = me.rol === 'jefe' || me.rol === 'upp';
    const ruta = me.rol === 'reg' ? '/seguimiento/dashboard' : '/seguimiento/avance-semanal';
    const out: CorteNotificacion[] = [];

    if (w.st === 'prox') {
      out.push({
        colorClass: 'bg-ink-muted',
        titulo: `Registro semanal: se abre el ${formatDayHour(w.ab, w.abH)}`,
        subtitulo: `Cierra el ${formatDayHour(w.ve, w.veH)}`,
        ruta,
      });
    } else if (w.st === 'venc') {
      out.push({
        colorClass: pendientesSem > 0 ? 'bg-rojo-nacional' : 'bg-verde-eficiencia',
        titulo: 'Registro semanal cerrado',
        subtitulo: isSummary
          ? `${totalScope - pendientesSem} de ${totalScope} registrados`
          : `${pendientesSem} sin registrar (solo lectura)`,
        ruta,
      });
    } else if (pendientesSem > 0 || isSummary) {
      out.push({
        colorClass: w.st === 'hoy' ? 'bg-rojo-nacional' : 'bg-risk-mid',
        titulo:
          w.st === 'hoy'
            ? `Hoy cierra el registro semanal (${w.veH})`
            : `Registro semanal abierto hasta el ${formatDayHour(w.ve, w.veH)}`,
        subtitulo: isSummary
          ? `${totalScope - pendientesSem} de ${totalScope} registrados`
          : `${pendientesSem} proyecto(s) por registrar`,
        ruta,
      });
    }

    if (m.st === 'venc') {
      out.push({
        colorClass: pendientesMen > 0 ? 'bg-rojo-nacional' : 'bg-verde-eficiencia',
        titulo: `Proyección de ${m.mesY} cerrada`,
        subtitulo: isSummary
          ? `${totalScope - pendientesMen} de ${totalScope} con proyección`
          : `${pendientesMen} sin proyección`,
        ruta,
      });
    } else if (m.st !== 'prox' && (pendientesMen > 0 || isSummary)) {
      out.push({
        colorClass: m.st === 'hoy' ? 'bg-rojo-nacional' : 'bg-risk-mid',
        titulo: `Proyección de ${m.mesY}: cierra el ${formatDayHour(m.dl, m.dlH)}`,
        subtitulo: isSummary
          ? `${totalScope - pendientesMen} de ${totalScope} con proyección`
          : `${pendientesMen} proyecto(s) sin proyección`,
        ruta,
      });
    }

    return out;
  }
}
