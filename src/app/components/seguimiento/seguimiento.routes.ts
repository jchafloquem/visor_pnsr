import { Routes } from '@angular/router';
import { HttpProyectosRepository } from './components/cartera/data-access/http-proyectos.repository';
import { PROYECTOS_REPOSITORY } from './components/cartera/data-access/ssp-domain.store';
import { adminGuard, permissionGuard, sspAuthGuard, uppRoleGuard } from './core/auth/auth.guard';

export default [
  {
    path: 'acceso',
    title: 'Acceso al sistema · SIGEPIR — PNSR',
    loadComponent: () =>
      import('./components/acceso/login-institutional.component').then(
        (m) => m.AuthLoginInstitutionalComponent
      ),
  },
  {
    path: '',
    canActivate: [sspAuthGuard],
    providers: [{ provide: PROYECTOS_REPOSITORY, useExisting: HttpProyectosRepository }],
    loadComponent: () =>
      import('./components/layout/shell.component').then((m) => m.SspShellComponent),
    children: [
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full',
      },
      {
        path: 'dashboard',
        title: 'Inicio · SIGEPIR — PNSR',
        loadComponent: () =>
          import('./components/dashboard/pages/inicio-page.component').then(
            (m) => m.InicioPageComponent
          ),
      },
      {
        path: 'cartera',
        title: 'Proyectos · SIGEPIR — PNSR',
        loadComponent: () =>
          import('./components/cartera/pages/proyectos-page.component').then(
            (m) => m.ProyectosPageComponent
          ),
      },
      {
        path: 'cartera/:cui',
        title: 'Proyecto · SIGEPIR — PNSR',
        loadComponent: () =>
          import('./components/cartera/pages/proyectos-page.component').then(
            (m) => m.ProyectosPageComponent
          ),
      },
      {
        path: 'registro-semanal',
        redirectTo: 'avance-semanal',
        pathMatch: 'full',
      },
      {
        path: 'avance-semanal',
        title: 'Registro semanal · SIGEPIR — PNSR',
        loadComponent: () =>
          import('./components/avance-semanal/pages/seguimiento-page.component').then(
            (m) => m.SeguimientoPageComponent
          ),
      },
  {
    path: 'vmcs',
    title: 'Compromisos ante el VMCS · SIGEPIR — PNSR',
    loadComponent: () =>
      import('./components/priorizados/pages/priorizados-page.component').then(
        (m) => m.PriorizadosPageComponent
      ),
  },
  {
    path: 'priorizados',
    title: 'Compromisos ante el VMCS · SIGEPIR — PNSR',
    loadComponent: () =>
      import('./components/priorizados/pages/priorizados-page.component').then(
        (m) => m.PriorizadosPageComponent
      ),
  },
      {
        path: 'riesgos',
        title: 'Riesgos · SIGEPIR — PNSR',
        loadComponent: () =>
          import('./components/riesgos/pages/riesgos-page.component').then(
            (m) => m.RiesgosPageComponent
          ),
      },
      {
        path: 'alertas',
        title: 'Alertas · SIGEPIR — PNSR',
        loadComponent: () =>
          import('./components/alertas/pages/alertas-page.component').then(
            (m) => m.AlertasPageComponent
          ),
      },
      {
        path: 'compromisos',
        title: 'Compromisos · SIGEPIR — PNSR',
        loadComponent: () =>
          import('./components/compromisos/pages/compromisos-page.component').then(
            (m) => m.CompromisosPageComponent
          ),
      },
      {
        path: 'reportes',
        title: 'Reportes · SIGEPIR — PNSR',
        loadComponent: () =>
          import('./components/reportes/pages/reportes-page.component').then(
            (m) => m.ReportesPageComponent
          ),
      },
      {
        path: 'validar',
        title: 'Por validar · SIGEPIR — PNSR',
        canActivate: [permissionGuard('seguimiento.validar')],
        loadComponent: () =>
          import('./components/validar/pages/validar-page.component').then(
            (m) => m.ValidarPageComponent
          ),
      },
      {
        path: 'equipo',
        title: 'Mi equipo y asignación · SIGEPIR — PNSR',
        canActivate: [permissionGuard('equipo.ver')],
        loadComponent: () =>
          import('./components/equipo/pages/equipo-page.component').then(
            (m) => m.EquipoPageComponent
          ),
      },
      {
        path: 'destrabe',
        title: 'Obras paralizadas · SIGEPIR — PNSR',
        canActivate: [permissionGuard('destrabe.ver')],
        loadComponent: () =>
          import('./components/destrabe/pages/destrabe-page.component').then(
            (m) => m.DestrabePageComponent
          ),
      },
      {
        path: 'parametros',
        title: 'Parámetros · SIGEPIR — PNSR',
        canActivate: [uppRoleGuard],
        loadComponent: () =>
          import('./components/parametros/pages/parametros-page.component').then(
            (m) => m.ParametrosPageComponent
          ),
      },
      {
        path: 'admin',
        title: 'Administración del sistema · SIGEPIR — PNSR',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./components/admin/pages/admin-page.component').then(
            (m) => m.AdminPageComponent
          ),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'dashboard',
    pathMatch: 'full',
  },
] as Routes;
