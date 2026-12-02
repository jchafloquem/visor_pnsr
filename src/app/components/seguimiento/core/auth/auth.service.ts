import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, Observable, of, tap } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import {
  AlcanceUnidadApiDto,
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
  readonly isAdmin = computed<boolean>(() => {
    const u = this.currentUser();
    return (
      u.rol === 'admin' ||
      Boolean(u.perms?.admin) ||
      this.permisos().includes('admin.usuarios.ver')
    );
  });

  constructor() {
    if (this.accessToken() && this.isLoggedIn() && this.http) {
      this.loadMe().subscribe();
    }
  }

  /**
   * Autenticación real contra POST /api/v1/auth/login (Sección 8.2).
   */
  loginWithCredentials(correo: string, clave: string): Observable<LoginApiResponse> {
    if (!this.http) {
      throw new Error('HttpClient no está disponible en este contexto.');
    }
    return this.http
      .post<LoginApiResponse>(`${this.apiBase}/auth/login`, { correo, clave })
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
    };

    this.currentUser.set(mappedUser);
    this.isLoggedIn.set(true);
    this.roles.set(me.roles ?? []);
    this.permisos.set(me.permisos ?? []);
    this.menu.set(me.menu ?? []);
    this.alcanceUnidades.set(me.alcanceUnidades ?? []);
    setCorteFecha(me.fechaCorte);

    this.storage.set('me', mappedUser.id);
    this.storage.set('me_profile', mappedUser);
    this.storage.set('logged', true);
    this.storage.set('roles', me.roles ?? []);
    this.storage.set('permisos', me.permisos ?? []);
    this.storage.set('menu', me.menu ?? []);
    this.storage.set('alcance_unidades', me.alcanceUnidades ?? []);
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
    this.storage.set('logged', false);
    this.storage.remove('access_token');
    this.storage.remove('refresh_token');
    this.storage.remove('me_profile');
    this.storage.remove('roles');
    this.storage.remove('alcance_unidades');
    this.storage.remove('permisos');
    this.storage.remove('menu');
  }

  hasPermission(permissionCode: string): boolean {
    const perms = this.permisos();
    if (perms.length > 0) {
      return perms.includes(permissionCode);
    }
    // Fallback para modo demo local sin JWT
    const me = this.currentUser();
    if (permissionCode === 'admin.usuarios.ver' || permissionCode === 'admin.auditoria.ver') {
      return me.rol === 'admin' || me.rol === 'upp' || Boolean(me.perms?.admin);
    }
    if (permissionCode === 'parametros.ver' || permissionCode === 'parametros.editar') {
      return me.rol === 'upp' || me.rol === 'admin';
    }
    if (permissionCode === 'priorizados.gestionar') {
      return me.rol === 'upp' || me.rol === 'dir' || me.rol === 'admin';
    }
    if (permissionCode === 'compromisos.crear') {
      return me.rol === 'upp' || me.rol === 'dir';
    }
    if (permissionCode === 'reportes.exportar_borrador_word') {
      return me.rol === 'upp' || (me.rol === 'reg' && Boolean(me.valida));
    }
    return this.isLoggedIn();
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
}
