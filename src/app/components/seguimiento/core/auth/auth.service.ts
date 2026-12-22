import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, Observable, of, tap } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import {
  AlcanceUnidadApiDto,
  FuenteEstadoApiDto,
  LoginApiResponse,
  MeApiResponse,
  MenuItemApiDto,
} from '../api/sscpi-api.models';
import { corteFechaSignal, setCorteFecha } from '../config/institutional.constants';
import { NavMode } from '../layout/layout.store';
import { StorageService } from '../storage/storage.service';
import { AreaUsuario, RolUsuario, UnidadOperativa, Usuario } from './auth.models';

const GUEST_USER: Usuario = {
  id: '',
  nombre: 'Usuario',
  cargo: '',
  area: 'UTP',
  sub: '',
  rol: 'reg',
};

@Injectable({ providedIn: 'root' })
export class SspAuthService {
  private readonly storage = inject(StorageService);
  private readonly http = inject(HttpClient, { optional: true });
  private readonly apiBase = environment.sscpiApiUrl || '/api/v1';

  readonly accessToken = signal<string | null>(
    this.storage.get<string | null>('access_token', null),
  );
  readonly currentUser = signal<Usuario>(this.resolveInitialUser());
  readonly isLoggedIn = signal<boolean>(this.storage.get<boolean>('logged', false));

  readonly roles = signal<string[]>(this.storage.get<string[]>('roles', []));
  readonly permisos = signal<string[]>(this.storage.get<string[]>('permisos', []));
  readonly menu = signal<MenuItemApiDto[]>(this.storage.get<MenuItemApiDto[]>('menu', []));
  readonly alcanceUnidades = signal<AlcanceUnidadApiDto[]>(
    this.storage.get<AlcanceUnidadApiDto[]>('alcance_unidades', []),
  );
  readonly fechaCorte = corteFechaSignal.asReadonly();
  readonly sspUltimaActualizacion = signal<string | null>(
    this.storage.get<string | null>('ssp_ultima_act', null),
  );
  readonly sspProximaActualizacion = signal<string | null>(
    this.storage.get<string | null>('ssp_proxima_act', null),
  );
  readonly fuentesEstado = signal<FuenteEstadoApiDto[]>(
    this.storage.get<FuenteEstadoApiDto[]>('fuentes_estado', []),
  );
  readonly hasBackendSession = computed<boolean>(() => Boolean(this.accessToken()));

  readonly userInitials = computed<string>(() =>
    this.getInitials(this.currentUser().nombre),
  );

  readonly userRoleSubtitle = computed<string>(() => {
    const u = this.currentUser();
    return u.rol === 'dir'
      ? 'Dirección Ejecutiva'
      : `${u.cargo} · ${this.formatAreaLabel(u.area)}`;
  });

  readonly isRegistrador = computed<boolean>(() => this.currentUser().rol === 'reg');
  readonly isUpp = computed<boolean>(() => this.currentUser().rol === 'upp');
  readonly isDirector = computed<boolean>(() => this.currentUser().rol === 'dir');
  readonly isJefe = computed<boolean>(() => this.currentUser().rol === 'jefe');
  readonly isLector = computed<boolean>(() => this.currentUser().rol === 'lec');
  readonly isCoord = computed<boolean>(() => this.isCoordUser(this.currentUser()));
  readonly isAdmin = computed<boolean>(() => {
    const u = this.currentUser();
    return (
      u.rol === 'admin' ||
      Boolean(u.perms?.admin) ||
      this.permisos().includes('admin.usuarios.ver')
    );
  });

  constructor() {
    if (!this.accessToken() && this.isLoggedIn()) {
      this.clearLocalSession();
    } else if (this.accessToken() && this.isLoggedIn() && this.http) {
      this.loadMe().subscribe();
    }
  }

  /**
   * Obtiene un desafío CAPTCHA SVG generado por el servidor (GET /api/v1/auth/captcha).
   */
  getCaptcha(): Observable<{ captchaId: string; imageDataUrl: string; expiresInSeconds: number }> {
    if (!this.http) {
      throw new Error('HttpClient no está disponible en este contexto.');
    }
    return this.http.get<{ captchaId: string; imageDataUrl: string; expiresInSeconds: number }>(
      `${this.apiBase}/auth/captcha`,
    );
  }

  /**
   * Autenticación real contra POST /api/v1/auth/login (Sección 8.2) con validación CAPTCHA.
   */
  loginWithCredentials(
    correo: string,
    clave: string,
    captchaId?: string,
    captchaCodigo?: string,
  ): Observable<LoginApiResponse> {
    if (!this.http) {
      throw new Error('HttpClient no está disponible en este contexto.');
    }
    return this.http
      .post<LoginApiResponse>(`${this.apiBase}/auth/login`, {
        correo,
        clave,
        captchaId: captchaId ?? null,
        captchaCodigo: captchaCodigo ?? null,
      })
      .pipe(
        tap((res) => {
          this.accessToken.set(res.accessToken);
          this.storage.set('access_token', res.accessToken);
          this.storage.set('refresh_token', res.refreshToken);
          this.applyMeResponse(res.perfil);
        }),
      );
  }

  /**
   * Solicita el envío de un código de recuperación de 6 dígitos al correo institucional.
   */
  solicitarRecuperacionClave(
    correo: string,
    captchaId: string,
    captchaCodigo: string,
  ): Observable<{ enviado: boolean; mensaje: string }> {
    if (!this.http) {
      throw new Error('HttpClient no está disponible en este contexto.');
    }
    return this.http.post<{ enviado: boolean; mensaje: string }>(
      `${this.apiBase}/auth/recuperar-clave`,
      { correo, captchaId, captchaCodigo },
    );
  }

  /**
   * Restablece la contraseña validando el código de 6 dígitos enviado al correo.
   */
  restablecerClave(
    correo: string,
    codigo: string,
    nuevaClave: string,
  ): Observable<{ enviado: boolean; mensaje: string }> {
    if (!this.http) {
      throw new Error('HttpClient no está disponible en este contexto.');
    }
    return this.http.post<{ enviado: boolean; mensaje: string }>(
      `${this.apiBase}/auth/restablecer-clave`,
      { correo, codigo, nuevaClave },
    );
  }

  /**
   * Refresca perfil, permisos, alcance, menú dinámico y fecha de corte desde GET /api/v1/auth/me.
   */
  loadMe(): Observable<MeApiResponse | null> {
    if (!this.http || !this.accessToken()) {
      return of(null);
    }
    return this.http.get<MeApiResponse>(`${this.apiBase}/auth/me`).pipe(
      tap((me) => this.applyMeResponse(me)),
      catchError(() => of(null)),
    );
  }

  syncNavPreference(preferenciaNav: NavMode): void {
    if (!this.http || !this.accessToken()) return;
    this.http
      .patch(`${this.apiBase}/auth/me/preferencias`, { preferenciaNav })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  private applyMeResponse(me: MeApiResponse): void {
    const areaMap = this.normalizeArea(me.usuario.area);
    const mappedUser: Usuario = {
      id: String(me.usuario.id),
      nombre: me.usuario.nombre,
      cargo: me.usuario.cargo,
      area: areaMap,
      sub: me.usuario.sub ?? '',
      rol: (me.usuario.rol as RolUsuario) ?? 'reg',
      valida: me.usuario.valida,
      coord: (me.usuario as { coord?: boolean }).coord ?? Boolean(me.usuario.valida && /coordinador/i.test(me.usuario.cargo || '')),
    };

    this.currentUser.set(mappedUser);
    this.isLoggedIn.set(true);
    this.roles.set(me.roles ?? []);
    this.permisos.set(me.permisos ?? []);
    this.menu.set(me.menu ?? []);
    this.alcanceUnidades.set(me.alcanceUnidades ?? []);
    setCorteFecha(me.fechaCorte);
    const sspUlt = me.sspUltimaActualizacion ?? null;
    const sspProx = me.sspProximaActualizacion ?? null;
    this.sspUltimaActualizacion.set(sspUlt);
    this.sspProximaActualizacion.set(sspProx);
    const fuentes = me.fuentesEstado ?? [];
    this.fuentesEstado.set(fuentes);

    this.storage.set('me', mappedUser.id);
    this.storage.set('me_profile', mappedUser);
    this.storage.set('logged', true);
    this.storage.set('roles', me.roles ?? []);
    this.storage.set('permisos', me.permisos ?? []);
    this.storage.set('menu', me.menu ?? []);
    this.storage.set('alcance_unidades', me.alcanceUnidades ?? []);
    this.storage.set('ssp_ultima_act', sspUlt);
    this.storage.set('ssp_proxima_act', sspProx);
    this.storage.set('fuentes_estado', fuentes);
  }

  private normalizeArea(raw: string): AreaUsuario {
    const up = (raw || '').trim().toUpperCase();
    if (up === 'AMAZONIA_RURAL' || up === 'AMAZONÍA RURAL') return 'AMAZONÍA RURAL';
    if (up === 'PIASAR') return 'PIASAR';
    if (up === 'UPP') return 'UPP';
    if (up === 'DE') return 'DE';
    return 'UTP';
  }

  /**
   * Establece en memoria el perfil autenticado (usado tras login real o en pruebas unitarias).
   */
  applySessionUser(
    user: Usuario,
    roles: string[] = [],
    permisos: string[] = [],
    menu: MenuItemApiDto[] = [],
    alcanceUnidades: AlcanceUnidadApiDto[] = [],
  ): void {
    this.currentUser.set(user);
    this.isLoggedIn.set(true);
    this.roles.set(roles);
    this.permisos.set(permisos);
    this.menu.set(menu);
    this.alcanceUnidades.set(alcanceUnidades);
    this.storage.set('me', user.id);
    this.storage.set('me_profile', user);
    this.storage.set('logged', true);
    this.storage.set('roles', roles);
    this.storage.set('permisos', permisos);
    this.storage.set('menu', menu);
    this.storage.set('alcance_unidades', alcanceUnidades);
  }

  private resolveInitialUser(): Usuario {
    const savedProfile = this.storage.get<Usuario | null>('me_profile', null);
    if (savedProfile && savedProfile.nombre) {
      return savedProfile;
    }
    return GUEST_USER;
  }

  logout(): void {
    if (this.http && this.accessToken()) {
      this.http
        .post(`${this.apiBase}/auth/logout`, {})
        .pipe(catchError(() => of(null)))
        .subscribe();
    }
    this.clearLocalSession();
  }

  clearLocalSession(): void {
    this.accessToken.set(null);
    this.currentUser.set(GUEST_USER);
    this.isLoggedIn.set(false);
    this.permisos.set([]);
    this.menu.set([]);
    this.roles.set([]);
    this.alcanceUnidades.set([]);
    this.sspUltimaActualizacion.set(null);
    this.sspProximaActualizacion.set(null);
    this.fuentesEstado.set([]);
    this.storage.clearAll();
    this.storage.set('logged', false);
  }

  hasPermission(permissionCode: string): boolean {
    if (!this.isLoggedIn()) return false;
    return this.permisos().includes(permissionCode);
  }

  getUserById(id: string | undefined | null): Usuario {
    const me = this.currentUser();
    if (!id) {
      return { ...GUEST_USER, nombre: '—' };
    }
    if (id === me.id || id === me.nombre) {
      return me;
    }
    return {
      id,
      nombre: id,
      cargo: '',
      area: me.area,
      sub: '',
      rol: 'reg',
    };
  }

  getInitials(nombre: string): string {
    return nombre
      .split(' ')
      .filter((part) => part.length > 0)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  }

  formatAreaLabel(area: AreaUsuario | string): string {
    if (area === 'AMAZONÍA RURAL' || area === 'AMAZONIA_RURAL') return 'Amazonía Rural';
    if (area === 'DE') return 'Dirección Ejecutiva';
    return area;
  }

  canEditUnit(uo: UnidadOperativa | string): boolean {
    const me = this.currentUser();
    if (this.isAdmin()) return true;
    return me.rol === 'reg' && me.area === uo;
  }

  canValidateUnit(uo: UnidadOperativa | string): boolean {
    const me = this.currentUser();
    if (this.isAdmin()) return true;
    return me.rol === 'reg' && Boolean(me.valida) && me.area === uo;
  }

  canCreateRisk(): boolean {
    const me = this.currentUser();
    if (me.rol === 'lec') return false;
    return (
      this.hasPermission('riesgos.crear_editar') ||
      this.hasPermission('riesgos.notificar_upp') ||
      this.isAdmin()
    );
  }

  canPrioritize(): boolean {
    return this.hasPermission('priorizados.gestionar');
  }

  canExportProject(projectUo: UnidadOperativa | string): boolean {
    const me = this.currentUser();
    if (me.rol === 'lec') return false;
    if (me.rol === 'jefe') return projectUo === me.area;
    return me.rol !== 'reg' || projectUo === me.area;
  }

  canExportWordDraft(): boolean {
    return this.hasPermission('reportes.exportar_borrador_word');
  }

  isAssignedToMe(projectUo: string, assignedUserId: string): boolean {
    const me = this.currentUser();
    return me.valida ? projectUo === me.area : assignedUserId === me.id;
  }

  /** v25: ¿El usuario es coordinador activo de subunidad? */
  isCoordUser(u: Usuario | null | undefined): boolean {
    return (
      !!u &&
      u.rol === 'reg' &&
      Boolean(u.coord) &&
      u.activo !== false &&
      (u.area === 'UTP' || u.area === 'PIASAR' || u.area === 'AMAZONÍA RURAL')
    );
  }

  /** v25: Código de subunidad del usuario ('E' Estudios, 'EP' Ejecución de Proyectos, '*' otras unidades). */
  subOfUser(u: Usuario | null | undefined): 'E' | 'EP' | '*' | '' {
    if (!u) return '';
    if (u.area !== 'UTP') return '*';
    const sub = u.sub || '';
    if (/estudio/i.test(sub)) return 'E';
    if (/ejecuc/i.test(sub)) return 'EP';
    return '';
  }

  /** v25: ¿Puede ver la pestaña "Mi equipo y asignación"? */
  canSeeEquipo(): boolean {
    const me = this.currentUser();
    return this.isCoordUser(me) || me.rol === 'jefe' || me.rol === 'upp' || this.isAdmin();
  }

  /** v25: ¿Puede editar asignaciones en "Mi equipo y asignación"? */
  canManageEquipo(): boolean {
    const me = this.currentUser();
    return this.isCoordUser(me) || me.rol === 'jefe' || this.isAdmin();
  }

  /** v25: ¿Puede acceder a "Obras paralizadas" (Destrabe)? */
  canAccessDestrabe(): boolean {
    const me = this.currentUser();
    return me.rol !== 'lec';
  }
}
