import {
  HttpClient,
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject, Injector } from '@angular/core';
import { Router } from '@angular/router';
import {
  BehaviorSubject,
  catchError,
  filter,
  finalize,
  switchMap,
  take,
  throwError,
} from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { SspAuthService } from '../auth/auth.service';
import { LayoutStore } from '../layout/layout.store';
import { StorageService } from '../storage/storage.service';
import { LoginApiResponse, ProblemDetails } from './sscpi-api.models';

let isRefreshing = false;
let lastExpiredRedirectAt = 0;
const refreshTokenSubject = new BehaviorSubject<string | null>(null);

function handleSessionExpired(auth: SspAuthService, layout: LayoutStore, router: Router): void {
  auth.clearLocalSession();
  layout.closeDrawer();

  const now = Date.now();
  if (now - lastExpiredRedirectAt > 2000) {
    lastExpiredRedirectAt = now;
    layout.showToast('Tu sesión ha expirado. Inicia sesión nuevamente.', 'error');
  }

  const currentUrl = router.url || '';
  if (!currentUrl.startsWith('/seguimiento/acceso')) {
    const queryParams =
      currentUrl && currentUrl.startsWith('/seguimiento')
        ? { returnUrl: currentUrl }
        : undefined;
    router.navigate(['/seguimiento/acceso'], { queryParams, replaceUrl: true });
  }
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function extractProblemMessage(err: HttpErrorResponse): string {
  const body = err.error as ProblemDetails | string | null | undefined;
  if (body && typeof body === 'object') {
    if (body.errors) {
      const firstErrors = Object.values(body.errors).flat();
      if (firstErrors.length > 0) return firstErrors[0];
    }
    if (body.detail) return body.detail;
    if (body.title) return body.title;
  }
  if (err.status === 0) return 'No se pudo conectar con el servidor SIGEPIR.';
  if (err.status === 401) return 'Sesión expirada o credenciales inválidas.';
  if (err.status === 403) return 'No cuenta con permisos para realizar esta acción.';
  if (err.status === 409) return 'El registro fue modificado por otro usuario. Actualice e intente nuevamente.';
  if (err.status === 429) return 'Demasiadas solicitudes. Espere unos segundos e intente nuevamente.';
  return `Error del servidor (HTTP ${err.status}).`;
}

function attachSscpiHeaders(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (!req.headers.has('X-Correlation-Id')) {
    headers['X-Correlation-Id'] = generateUuid();
  }
  if (req.method === 'POST' && !req.headers.has('Idempotency-Key')) {
    headers['Idempotency-Key'] = generateUuid();
  }
  if (req.method === 'PUT' && !req.headers.has('If-Match')) {
    const body = req.body as { version?: number } | null;
    if (body && typeof body.version === 'number') {
      headers['If-Match'] = String(body.version);
    }
  }
  return req.clone({ setHeaders: headers });
}

/**
 * Interceptor HTTP para /api/v1/* (Sección 8.3):
 * - Authorization: Bearer <token>
 * - Renovación automática en 401 vía POST /api/v1/auth/refresh con mutex concurrente
 * - X-Correlation-Id (UUID)
 * - Idempotency-Key en mutaciones POST
 * - If-Match (VersionRegistro) en mutaciones PUT
 * - Traducción de application/problem+json (RFC 9457) a LayoutStore.showToast(...)
 */
export const sscpiHttpInterceptor: HttpInterceptorFn = (req, next) => {
  const apiBase = environment.sscpiApiUrl || '/api/v1';
  if (!req.url.startsWith(apiBase) && !req.url.includes('/api/v1/')) {
    return next(req);
  }

  const storage = inject(StorageService);
  const layout = inject(LayoutStore);
  const http = inject(HttpClient);
  const router = inject(Router);
  const injector = inject(Injector);
  const token = storage.get<string | null>('access_token', null);

  const cloned = attachSscpiHeaders(req, req.headers.has('Authorization') ? null : token);
  const isAuthEndpoint =
    req.url.includes('/auth/login') ||
    req.url.includes('/auth/refresh') ||
    req.url.includes('/auth/logout') ||
    req.url.includes('/auth/captcha') ||
    req.url.includes('/auth/recuperar-clave') ||
    req.url.includes('/auth/restablecer-clave');

  return next(cloned).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && !isAuthEndpoint) {
        const refreshToken = storage.get<string | null>('refresh_token', null);
        if (refreshToken) {
          if (!isRefreshing) {
            isRefreshing = true;
            refreshTokenSubject.next(null);

            return http
              .post<LoginApiResponse>(`${apiBase}/auth/refresh`, { refreshToken })
              .pipe(
                switchMap((res) => {
                  storage.set('access_token', res.accessToken);
                  storage.set('refresh_token', res.refreshToken);
                  injector.get(SspAuthService).accessToken.set(res.accessToken);
                  refreshTokenSubject.next(res.accessToken);
                  return next(attachSscpiHeaders(req, res.accessToken));
                }),
                catchError((refreshErr) => {
                  refreshTokenSubject.next('');
                  handleSessionExpired(injector.get(SspAuthService), layout, router);
                  return throwError(() => refreshErr);
                }),
                finalize(() => {
                  isRefreshing = false;
                })
              );
          }

          return refreshTokenSubject.pipe(
            filter((newToken): newToken is string => newToken !== null),
            take(1),
            switchMap((newToken) =>
              newToken
                ? next(attachSscpiHeaders(req, newToken))
                : throwError(() => err)
            )
          );
        }

        handleSessionExpired(injector.get(SspAuthService), layout, router);
        return throwError(() => err);
      }

      if (err instanceof HttpErrorResponse) {
        const msg = extractProblemMessage(err);
        layout.showToast(msg);
      }
      return throwError(() => err);
    })
  );
};
