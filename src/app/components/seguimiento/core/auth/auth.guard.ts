import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { SspAuthService } from './auth.service';

function buildLoginRedirectTree(router: Router, targetUrl?: string): UrlTree {
  if (
    targetUrl &&
    targetUrl.startsWith('/seguimiento/') &&
    !targetUrl.startsWith('/seguimiento/acceso')
  ) {
    return router.createUrlTree(['/seguimiento/acceso'], {
      queryParams: { returnUrl: targetUrl },
    });
  }
  return router.createUrlTree(['/seguimiento/acceso']);
}

export const sspAuthGuard: CanActivateFn = (_route, state) => {
  const auth = inject(SspAuthService);
  const router = inject(Router);

  if (auth.isLoggedIn()) {
    return true;
  }
  return buildLoginRedirectTree(router, state.url);
};

/**
 * Guard genérico basado en permisos atómicos devueltos por /api/v1/auth/me (Sección 8.2).
 */
export function permissionGuard(permissionCode: string): CanActivateFn {
  return (_route, state) => {
    const auth = inject(SspAuthService);
    const router = inject(Router);

    if (!auth.isLoggedIn()) {
      return buildLoginRedirectTree(router, state.url);
    }
    if (auth.hasPermission(permissionCode)) {
      return true;
    }
    return router.createUrlTree(['/seguimiento/dashboard']);
  };
}

export const uppRoleGuard: CanActivateFn = permissionGuard('parametros.ver');
export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(SspAuthService);
  const router = inject(Router);

  if (!auth.isLoggedIn()) {
    return buildLoginRedirectTree(router, state.url);
  }
  if (
    auth.isAdmin() ||
    auth.hasPermission('admin.usuarios_roles') ||
    auth.hasPermission('admin.usuarios.ver')
  ) {
    return true;
  }
  return router.createUrlTree(['/seguimiento/dashboard']);
};
