import { Routes } from '@angular/router';

export default [
  {
    path: 'map',
    title: 'SIGEPIR - Sistema Georreferenciado de Seguimiento de Proyectos de Inversión y Riesgos',
    loadComponent: () => import('./components/map/map').then(m => m.MapComponent),
  },
  {
    path: '',
    redirectTo: 'map',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'map',
    pathMatch: 'full',
  },
] as Routes
