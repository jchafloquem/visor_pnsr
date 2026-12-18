import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, forkJoin, Observable, of, tap } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import { PagedApiResult } from '../../../core/api/sscpi-api.models';

export interface UsuarioAdminApiDto {
  id: number;
  correo: string;
  nombreCompleto: string;
  cargo: string;
  unidadCodigo: string;
  subunidad?: string | null;
  esValidador: boolean;
  esCoordinador?: boolean;
  activo: boolean;
  roles: string[];
}

export interface UsuarioAdminUpsertPayload {
  id?: number | null;
  correo: string;
  nombreCompleto: string;
  cargo: string;
  unidadCodigo: string;
  subunidad?: string | null;
  esValidador: boolean;
  esCoordinador?: boolean;
  claveInicial?: string | null;
  roles: string[];
  activo: boolean;
  alcanceUnidades?: Array<{ unidadCodigo: string; alcance: string; puedeValidar: boolean }> | null;
}

export interface PermisoAdminApiDto {
  id: number;
  codigo: string;
  modulo: string;
  descripcion: string;
}

export interface RolAdminApiDto {
  id: number;
  codigo: string;
  codigoFront: string;
  nombre: string;
  alcanceDefecto: string;
  politicaContrasenaCodigo: string;
  permisos: string[];
}

export interface RolAdminUpsertPayload {
  id?: number | null;
  codigo: string;
  codigoFront: string;
  nombre: string;
  descripcion?: string | null;
  alcanceDefecto: string;
  politicaContrasenaCodigo?: string | null;
  permisos: string[];
}

export interface EventoAuditoriaApiDto {
  id: number;
  correlacionId: string;
  usuarioId?: number | null;
  usuarioCorreo?: string | null;
  ipOrigen?: string | null;
  esquemaEntidad: string;
  nombreEntidad: string;
  entidadId: string;
  accion: string;
  valoresAntesJson?: string | null;
  valoresDespuesJson?: string | null;
  fechaCreacion: string;
}

@Injectable({ providedIn: 'root' })
export class AdminSeguridadService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = environment.sscpiApiUrl || '/api/v1';

  readonly usuarios = signal<UsuarioAdminApiDto[]>([]);
  readonly roles = signal<RolAdminApiDto[]>([]);
  readonly permisos = signal<PermisoAdminApiDto[]>([]);
  readonly eventosAuditoria = signal<EventoAuditoriaApiDto[]>([]);
  readonly cargando = signal<boolean>(false);

  cargarTodo(): void {
    this.cargando.set(true);
    forkJoin([
      this.loadUsuarios(),
      this.loadRoles(),
      this.loadPermisos(),
      this.loadAuditoria(),
    ])
      .pipe(finalize(() => this.cargando.set(false)))
      .subscribe();
  }

  loadUsuarios(): Observable<UsuarioAdminApiDto[] | null> {
    return this.http.get<UsuarioAdminApiDto[]>(`${this.apiBase}/admin/usuarios`).pipe(
      tap((list) => {
        if (Array.isArray(list)) this.usuarios.set(list);
      }),
      catchError(() => of(null))
    );
  }

  upsertUsuario(payload: UsuarioAdminUpsertPayload): Observable<UsuarioAdminApiDto> {
    const req$ = payload.id
      ? this.http.put<UsuarioAdminApiDto>(`${this.apiBase}/admin/usuarios/${payload.id}`, payload)
      : this.http.post<UsuarioAdminApiDto>(`${this.apiBase}/admin/usuarios`, payload);

    return req$.pipe(
      tap((saved) => {
        this.usuarios.update((list) => {
          const exists = list.some((u) => u.id === saved.id);
          return exists
            ? list.map((u) => (u.id === saved.id ? saved : u))
            : [...list, saved].sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto, 'es'));
        });
      })
    );
  }

  setUsuarioEstado(id: number, activo: boolean): Observable<UsuarioAdminApiDto> {
    return this.http
      .patch<UsuarioAdminApiDto>(`${this.apiBase}/admin/usuarios/${id}/estado`, { activo })
      .pipe(
        tap((saved) => {
          this.usuarios.update((list) => list.map((u) => (u.id === saved.id ? saved : u)));
        })
      );
  }

  loadRoles(): Observable<RolAdminApiDto[] | null> {
    return this.http.get<RolAdminApiDto[]>(`${this.apiBase}/admin/roles`).pipe(
      tap((list) => {
        if (Array.isArray(list)) this.roles.set(list);
      }),
      catchError(() => of(null))
    );
  }

  upsertRol(payload: RolAdminUpsertPayload): Observable<RolAdminApiDto> {
    const req$ = payload.id
      ? this.http.put<RolAdminApiDto>(`${this.apiBase}/admin/roles/${payload.id}`, payload)
      : this.http.post<RolAdminApiDto>(`${this.apiBase}/admin/roles`, payload);

    return req$.pipe(
      tap((saved) => {
        this.roles.update((list) => {
          const exists = list.some((r) => r.id === saved.id);
          return exists ? list.map((r) => (r.id === saved.id ? saved : r)) : [...list, saved];
        });
      })
    );
  }

  loadPermisos(): Observable<PermisoAdminApiDto[] | null> {
    return this.http.get<PermisoAdminApiDto[]>(`${this.apiBase}/admin/permisos`).pipe(
      tap((list) => {
        if (Array.isArray(list)) this.permisos.set(list);
      }),
      catchError(() => of(null))
    );
  }

  loadAuditoria(page = 1, pageSize = 50): Observable<PagedApiResult<EventoAuditoriaApiDto> | null> {
    return this.http
      .get<PagedApiResult<EventoAuditoriaApiDto>>(
        `${this.apiBase}/admin/auditoria?page=${page}&pageSize=${pageSize}`
      )
      .pipe(
        tap((res) => {
          if (res?.items) this.eventosAuditoria.set(res.items);
        }),
        catchError(() => of(null))
      );
  }
}
