import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import {
  CalendarioCortesConfig,
  CartaFianzaSsp,
  CorteVentanaCerrada,
  ProyeccionMensualRegistro,
  ProyectoSsp,
  ValorizacionSsp,
} from '../../components/cartera/models/ssp.models';
import { diffDays, formatDateShort } from '../../components/cartera/domain/project-projection.rules';
import {
  AuditEventTipo,
  AuditLogEntry,
  PerfilBaseKey,
  Usuario,
} from '../auth/auth.models';
import { SspAuthService } from '../auth/auth.service';
import { StorageService } from '../storage/storage.service';
import {
  CalendarioCortesApiDto,
  CartaFianzaApiDto,
  ProyeccionMensualApiDto,
  ValorizacionApiDto,
} from './sscpi-api.models';

export const PERFIL_LABELS: Record<PerfilBaseKey, string> = {
  reg: 'Registrador',
  regv: 'Coordinador / Validador',
  upp: 'UPP',
  jefe: 'Jefe de unidad',
  dir: 'Dirección Ejecutiva',
  lec: 'Consulta',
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

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const DEFAULT_CALENDARIO: CalendarioCortesConfig = {
  semA: 1,
  semAH: '08:00',
  semV: 3,
  semVH: '18:00',
  menN: 2,
  menH: '18:00',
  cerr: { sem: {}, men: {} },
};

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function weekdayOf(iso: string): number {
  return new Date(`${iso}T12:00:00`).getDay();
}

function nextWeekday(iso: string, targetWd: number): string {
  let d = addDaysIso(iso, 1);
  while (weekdayOf(d) !== targetWd) {
    d = addDaysIso(d, 1);
  }
  return d;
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

@Injectable({ providedIn: 'root' })
export class SspV12FeaturesService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly auth = inject(SspAuthService);
  private readonly storage = inject(StorageService);
  private readonly apiBase = environment.sscpiApiUrl || '/api/v1';

  readonly isProduction = environment.production;

  readonly calendario = signal<CalendarioCortesConfig>(DEFAULT_CALENDARIO);
  readonly feriados = signal<string[]>([]);
  readonly reloj = signal<string>(
    environment.production ? 'real' : this.storage.get<string>('v12_reloj', 'real'),
  );

  readonly proyeccionesMensuales = signal<Record<string, Record<string, ProyeccionMensualRegistro>>>({});
  readonly cartasFianzaByCui = signal<Record<string, CartaFianzaSsp[]>>({});
  readonly valorizacionesByCui = signal<Record<string, ValorizacionSsp[]>>({});
  readonly cartasFianzaOverrides = signal<Record<string, Record<string, string>>>({});
  readonly auditLog = signal<AuditLogEntry[]>([]);
  readonly dashboardKpiOrigin = signal<string>('');

  private get canCallApi(): boolean {
    return Boolean(this.http && this.auth.hasBackendSession());
  }

  constructor() {
    effect(() => {
      if (this.auth.hasBackendSession()) {
        this.hydrateCalendarioFromApi();
      } else {
        this.calendario.set(DEFAULT_CALENDARIO);
        this.feriados.set([]);
        this.proyeccionesMensuales.set({});
        this.cartasFianzaByCui.set({});
        this.valorizacionesByCui.set({});
      }
    });
  }

  private isBusinessDay(iso: string): boolean {
    const w = weekdayOf(iso);
    return w > 0 && w < 6 && !this.feriados().includes(iso);
  }

  private businessDaysBetween(startIso: string, endIso: string): number {
    let count = 0;
    let d = startIso;
    while (d < endIso) {
      d = addDaysIso(d, 1);
      if (this.isBusinessDay(d)) count++;
    }
    return count;
  }

  hydrateCalendarioFromApi(): void {
    if (!this.canCallApi || !this.http) return;
    this.http
      .get<CalendarioCortesApiDto>(`${this.apiBase}/parametros/calendario-cortes`)
      .pipe(catchError(() => of(null)))
      .subscribe((dto) => {
        if (!dto) return;
        const semCerr: Record<string, CorteVentanaCerrada> = {};
        const menCerr: Record<string, CorteVentanaCerrada> = {};
        for (const c of dto.cortesCerrados ?? []) {
          const apIso = (c.fechaApertura || '').slice(0, 16);
          const ciIso = (c.fechaCierre || '').slice(0, 16);
          const entry: CorteVentanaCerrada = {
            ab: apIso.slice(0, 10),
            abH: apIso.slice(11, 16) || dto.semAH,
            ve: ciIso.slice(0, 10),
            veH: ciIso.slice(11, 16) || dto.semVH,
            dl: ciIso.slice(0, 10),
            dlH: ciIso.slice(11, 16) || dto.menH,
          };
          if ((c.tipoCorte || '').toUpperCase() === 'MENSUAL') {
            menCerr[c.periodoClave] = entry;
          } else {
            semCerr[c.periodoClave] = entry;
          }
        }
        const cfg: CalendarioCortesConfig = {
          semA: dto.semA,
          semAH: dto.semAH,
          semV: dto.semV,
          semVH: dto.semVH,
          menN: dto.menN,
          menH: dto.menH,
          cerr: { sem: semCerr, men: menCerr },
        };
        this.calendario.set(cfg);
        this.feriados.set(dto.feriados ?? []);
      });
  }

  nowIso(): string {
    const r = this.reloj();
    if (this.isProduction || r === 'real') {
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
    return r;
  }

  todayIso(): string {
    return this.nowIso().slice(0, 10);
  }

  readonly relojLabel = computed<string>(() => {
    const r = this.reloj();
    const now = this.nowIso();
    const prefix = this.isProduction || r === 'real' ? '' : 'Simulación · ';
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
    const corte = this.auth.fechaCorte() || this.todayIso();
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
    while (!this.isBusinessDay(dl)) {
      dl = addDaysIso(dl, -1);
    }
    const mes = new Date(y, m - 1, 1)
      .toLocaleDateString('es-PE', { month: 'long' })
      .toLowerCase();
    const ab = `${pm}-01`;
    const now = this.nowIso();
    const today = now.slice(0, 10);
    const rest = today <= dl ? this.businessDaysBetween(today, dl) : 0;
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

  updateCalendario(patch: Partial<CalendarioCortesConfig>, descripcion: string): Observable<boolean> {
    const next: CalendarioCortesConfig = { ...this.calendario(), ...patch };
    if (!this.canCallApi || !this.http) {
      this.calendario.set(next);
      this.recordAudit('Parámetros', 'Calendario de cortes', descripcion);
      return of(true);
    }

    return this.http
      .put<CalendarioCortesApiDto>(`${this.apiBase}/parametros/calendario-cortes`, {
        semA: next.semA,
        semAH: next.semAH,
        semV: next.semV,
        semVH: next.semVH,
        menN: next.menN,
        menH: next.menH,
        feriados: this.feriados(),
      })
      .pipe(
        map((dto) => {
          const updated: CalendarioCortesConfig = {
            ...next,
            semA: dto.semA,
            semAH: dto.semAH,
            semV: dto.semV,
            semVH: dto.semVH,
            menN: dto.menN,
            menH: dto.menH,
          };
          this.calendario.set(updated);
          this.feriados.set(dto.feriados ?? []);
          this.recordAudit('Parámetros', 'Calendario de cortes', descripcion);
          return true;
        }),
        catchError(() => of(false)),
      );
  }

  setReloj(value: string): void {
    if (this.isProduction) return;
    const next = value || 'real';
    this.reloj.set(next);
    this.storage.set('v12_reloj', next);
  }

  loadProyeccionesMensuales(cui: string): void {
    if (!this.canCallApi || !this.http || !cui) return;
    this.http
      .get<ProyeccionMensualApiDto[]>(`${this.apiBase}/proyectos/${encodeURIComponent(cui)}/proyeccion-mensual`)
      .pipe(catchError(() => of(null)))
      .subscribe((rows) => {
        if (!rows) return;
        const mapByYm: Record<string, ProyeccionMensualRegistro> = {};
        for (const r of rows) {
          mapByYm[r.ym] = {
            fis: r.fis ?? null,
            dev: r.dev,
            f: r.fechaRegistro,
            u: '',
            sem: r.semanas.map((s) => ({ c: s.fecha, fis: s.fis ?? null, h: s.hito })),
          };
        }
        this.proyeccionesMensuales.update((cur) => ({ ...cur, [cui]: mapByYm }));
      });
  }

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
  ): Observable<boolean> {
    if (!this.canCallApi || !this.http) {
      const current = this.proyeccionesMensuales();
      const next = { ...current, [cui]: { ...(current[cui] || {}), [ym]: registro } };
      this.proyeccionesMensuales.set(next);
      this.recordAudit('Seguimiento', 'Proyección mensual', `Proyección ${ym} · ${proyectoCorto} (CUI ${cui})`, { cui });
      return of(true);
    }

    return this.http
      .post<ProyeccionMensualApiDto>(
        `${this.apiBase}/proyectos/${encodeURIComponent(cui)}/proyeccion-mensual`,
        {
          ym,
          fis: registro.fis,
          dev: registro.dev,
          semanas: registro.sem.map((s) => ({ fecha: s.c, fis: s.fis, hito: s.h })),
        },
      )
      .pipe(
        map((dto) => {
          const saved: ProyeccionMensualRegistro = {
            fis: dto.fis ?? null,
            dev: dto.dev,
            f: dto.fechaRegistro,
            u: registro.u,
            sem: dto.semanas.map((s) => ({ c: s.fecha, fis: s.fis ?? null, h: s.hito })),
          };
          this.proyeccionesMensuales.update((current) => ({
            ...current,
            [cui]: { ...(current[cui] || {}), [ym]: saved },
          }));
          this.recordAudit('Seguimiento', 'Proyección mensual', `Proyección ${ym} · ${proyectoCorto} (CUI ${cui})`, { cui });
          return true;
        }),
        catchError(() => of(false)),
      );
  }

  isSaldoObra(p: ProyectoSsp): boolean {
    return Boolean(p.saldo);
  }

  loadCartasFianza(cui: string): void {
    if (!this.canCallApi || !this.http || !cui) return;
    this.http
      .get<CartaFianzaApiDto[]>(`${this.apiBase}/proyectos/${encodeURIComponent(cui)}/cartas-fianza`)
      .pipe(catchError(() => of(null)))
      .subscribe((rows) => {
        if (!rows) return;
        const mapped: CartaFianzaSsp[] = rows.map((cf) => ({
          id: String(cf.id),
          tipo: cf.tipo as CartaFianzaSsp['tipo'],
          de: cf.origen === 'Supervisión' ? 'Supervisión' : 'Contratista',
          emp: cf.empresa,
          monto: cf.monto,
          vence: cf.fechaVencimiento,
        }));
        this.cartasFianzaByCui.update((prev) => ({ ...prev, [cui]: mapped }));
      });
  }

  getCartasFianza(p: ProyectoSsp): CartaFianzaSsp[] {
    const dbRows = this.cartasFianzaByCui()[p.cui];
    if (dbRows && dbRows.length > 0) return dbRows;

    const sspCfs = p.ssp?.cartasFianza ?? [];
    return sspCfs.map((cf, idx) => ({
      id: cf.nroCf || `CF-${idx + 1}`,
      tipo: (cf.tipoCf || 'Fiel cumplimiento') as CartaFianzaSsp['tipo'],
      de: 'Contratista',
      emp: cf.entidadFinanciera || p.contrato.ejecutor || '—',
      monto: cf.monto ?? 0,
      vence: cf.fechaFin || '',
      upd: Boolean(cf.flagVerificado),
    }));
  }

  updateCartasFianza(
    cui: string,
    updates: Record<string, string>,
    proyectoCorto: string,
  ): Observable<boolean> {
    if (!Object.keys(updates).length) return of(true);
    if (!this.canCallApi || !this.http) {
      return of(true);
    }

    return this.http
      .patch<CartaFianzaApiDto[]>(
        `${this.apiBase}/proyectos/${encodeURIComponent(cui)}/cartas-fianza`,
        updates,
      )
      .pipe(
        map((rows) => {
          const mapped: CartaFianzaSsp[] = rows.map((cf) => ({
            id: String(cf.id),
            tipo: cf.tipo as CartaFianzaSsp['tipo'],
            de: cf.origen === 'Supervisión' ? 'Supervisión' : 'Contratista',
            emp: cf.empresa,
            monto: cf.monto,
            vence: cf.fechaVencimiento,
            upd: true,
          }));
          this.cartasFianzaByCui.update((prev) => ({ ...prev, [cui]: mapped }));
          this.recordAudit('Seguimiento', 'Actualización de cartas fianza', `${proyectoCorto} (CUI ${cui})`, { cui });
          return true;
        }),
        catchError(() => of(false)),
      );
  }

  getCartaFianzaStatus(venceIso: string): { label: string; badgeClass: string; days: number } {
    const corte = this.auth.fechaCorte() || this.todayIso();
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

  loadValorizaciones(cui: string): void {
    if (!this.canCallApi || !this.http || !cui) return;
    this.http
      .get<ValorizacionApiDto[]>(`${this.apiBase}/proyectos/${encodeURIComponent(cui)}/valorizaciones`)
      .pipe(catchError(() => of(null)))
      .subscribe((rows) => {
        if (!rows) return;
        const mapped: ValorizacionSsp[] = rows.map((v) => ({
          n: v.numero,
          per: v.periodo,
          monto: v.monto,
          pago: v.fechaPago ?? '',
          est: v.estado === 'PAGADA' || v.estado === 'Pagada' ? 'Pagada' : 'En trámite',
        }));
        this.valorizacionesByCui.update((prev) => ({ ...prev, [cui]: mapped }));
      });
  }

  getValorizaciones(p: ProyectoSsp): ValorizacionSsp[] {
    return this.valorizacionesByCui()[p.cui] ?? [];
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
    this.auditLog.update((prev) => [entry, ...prev].slice(0, 200));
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
