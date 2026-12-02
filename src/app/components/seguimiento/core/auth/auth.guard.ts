import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SspAuthService } from './auth.service';

export const sspAuthGuard: CanActivateFn = () => {
  const auth = inject(SspAuthService);
  const router = inject(Router);

  if (auth.isLoggedIn()) {
    return true;
  }
  return router.createUrlTree(['/seguimiento/acceso']);
};

/**
 * Guard genérico basado en permisos atómicos devueltos por /api/v1/auth/me (Sección 8.2).
 */
export function permissionGuard(permissionCode: string): CanActivateFn {
  return () => {
    const auth = inject(SspAuthService);
    const router = inject(Router);

    if (!auth.isLoggedIn()) {
      return router.createUrlTree(['/seguimiento/acceso']);
    }
    if (auth.hasPermission(permissionCode)) {
      return true;
    }
    return router.createUrlTree(['/seguimiento/dashboard']);
  };
}

export const uppRoleGuard: CanActivateFn = permissionGuard('parametros.ver');
export const adminGuard: CanActivateFn = () => {
  const auth = inject(SspAuthService);
  const router = inject(Router);

  if (!auth.isLoggedIn()) {
    return router.createUrlTree(['/seguimiento/acceso']);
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
