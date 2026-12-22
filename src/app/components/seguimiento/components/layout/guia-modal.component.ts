import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { driver } from 'driver.js';
import {
  PERFIL_LABELS,
  perfilKeyOf,
} from '../../core/api/ssp-v12-features.service';
import { SspAuthService } from '../../core/auth/auth.service';
import { LayoutStore } from '../../core/layout/layout.store';
import { IconComponent } from '../shared/icons/icon.component';
import { SspModalComponent } from '../shared/ui/modal/ssp-modal.component';

@Component({
  selector: 'app-guia-modal',
  standalone: true,
  imports: [IconComponent, SspModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './guia-modal.component.html',
  styleUrl: './guia-modal.component.css',
})
export class GuiaModalComponent {
  readonly auth = inject(SspAuthService);
  readonly layout = inject(LayoutStore);
  private readonly router = inject(Router);

  readonly glossary: ReadonlyArray<{ term: string; def: string }> = [
    {
      term: 'Corte',
      def: 'Fecha a la que corresponden los datos. Se actualiza cada semana según el calendario de cortes configurado por UPP.',
    },
    {
      term: 'Curva S',
      def: 'Gráfico del avance acumulado en el tiempo: programado frente a físico y financiero. Si la línea real va por debajo, el proyecto está atrasado.',
    },
    {
      term: 'SPI',
      def: 'Índice de cumplimiento del cronograma: avance físico ÷ avance programado. 1 = al día; menos de 1 = atrasado.',
    },
    {
      term: 'Riesgo',
      def: 'Evento que podría impedir que el proyecto avance o culmine. Se redacta como causa → evento → consecuencia.',
    },
    {
      term: 'Nivel de riesgo',
      def: 'Probabilidad × impacto: Baja, Moderada, Alta. Crítico = alta y no mitigable.',
    },
    {
      term: 'Por validar',
      def: 'El riesgo lo registró un especialista y espera revisión y validación de su coordinador.',
    },
    {
      term: 'Propuesto',
      def: 'La UPP notificó el riesgo a una unidad; la unidad lo acepta o lo rechaza con sustento.',
    },
    {
      term: 'Compromisos priorizados',
      def: 'Proyectos que la Alta Dirección se comprometió a culminar en el año fiscal, con sus contingencias.',
    },
    {
      term: 'Saldo de obra',
      def: 'Ejecución de lo pendiente de una obra paralizada bajo el mismo CUI.',
    },
    {
      term: 'Carta fianza',
      def: 'Garantía vigente del contratista o supervisión; el sistema avisa 30, 15 y 7 días antes de vencer.',
    },
    {
      term: 'Proyección mensual',
      def: 'Meta física y financiera proyectada para el mes siguiente, desglosada por cortes semanales.',
    },
    {
      term: 'Ayuda memoria',
      def: 'Resumen ejecutivo o de riesgos en formato oficial de la Dirección con código de verificación.',
    },
  ];

  readonly profileLabel = computed(() => PERFIL_LABELS[perfilKeyOf(this.auth.currentUser())]);

  startGuidedTour(): void {
    this.layout.closeGuia();
    setTimeout(() => {
      const drv = driver({
        showProgress: true,
        nextBtnText: 'Siguiente',
        prevBtnText: 'Anterior',
        doneBtnText: 'Finalizar',
        steps: [
          {
            element: 'nav[aria-label="Menú principal"]',
            popover: {
              title: 'Menú principal de navegación',
              description:
                'Accede a Inicio, Proyectos, Registro semanal, Por validar, Mi equipo, Obras paralizadas y Reportes según tu perfil.',
            },
          },
          {
            element: '#main-content',
            popover: {
              title: 'Área principal de gestión',
              description:
                'Visualiza el tablero ejecutivo según tu perfil, tu cartera de proyectos asignada, filtros avanzados y fichas actualizadas con información oficial del PNSR.',
            },
          },
        ],
      });
      drv.drive();
    }, 150);
  }

  readonly capabilities = computed<ReadonlyArray<{ text: string; allowed: boolean }>>(() => {
    const k = perfilKeyOf(this.auth.currentUser());
    const map: Record<string, Array<{ text: string; allowed: boolean }>> = {
      reg: [
        { text: 'Registrar el avance semanal, proyección mensual y cartas fianza', allowed: true },
        { text: 'Registrar y actualizar riesgos de tus proyectos', allowed: true },
        { text: 'Validar riesgos del equipo', allowed: false },
        { text: 'Descargar reportes y ayuda memoria PDF de tu unidad', allowed: true },
      ],
      regv: [
        { text: 'Registrar y validar riesgos de tu unidad operativa', allowed: true },
        { text: 'Aceptar o rechazar riesgos notificados por UPP', allowed: true },
        { text: 'Descargar ayuda memoria (PDF y Word borrador)', allowed: true },
        { text: 'Modificar parámetros OECE o calendario de cortes', allowed: false },
      ],
      upp: [
        { text: 'Ver toda la cartera del PNSR y notificar riesgos', allowed: true },
        { text: 'Gestionar compromisos priorizados, parámetros y calendario de cortes', allowed: true },
        { text: 'Exportar reportes tabulares y cifras MIRA', allowed: true },
        { text: 'Registrar avances en nombre de una unidad operativa', allowed: false },
      ],
      jefe: [
        { text: 'Supervisar alertas, atrasos y cumplimiento de planes de acción', allowed: true },
        { text: 'Descargar reportes y ayuda memoria PDF de tu unidad', allowed: true },
        { text: 'Registrar o modificar avances y riesgos', allowed: false },
      ],
      dir: [
        { text: 'Ver toda la cartera, alertas y reportes ejecutivos', allowed: true },
        { text: 'Registrar compromisos y decisiones directivas', allowed: true },
        { text: 'Registrar riesgos operativos o modificar parámetros', allowed: false },
      ],
      lec: [
        { text: 'Consultar proyectos, riesgos y alertas de tu alcance', allowed: true },
        { text: 'Registrar información o descargar reportes', allowed: false },
      ],
    };
    const base = [...(map[k] || map['reg'])];
    if (this.auth.isAdmin()) {
      base.push({
        text: 'Administrar usuarios, permisos y bitácora de auditoría',
        allowed: true,
      });
    }
    return base;
  });

  readonly quickScreens = computed(() => {
    const items = [
      { route: '/seguimiento/dashboard', title: 'Inicio', desc: 'Indicadores clave, mapa territorial, cartera por unidad y matriz de riesgos' },
      { route: '/seguimiento/cartera', title: 'Proyectos', desc: 'Búsqueda, filtros combinados y ficha 360°' },
      { route: '/seguimiento/riesgos', title: 'Riesgos', desc: 'Matriz 5×5, planes de acción y validación' },
      { route: '/seguimiento/alertas', title: 'Alertas', desc: 'Avisos de hitos, cortes de registro y cartas fianza' },
      { route: '/seguimiento/reportes', title: 'Reportes', desc: 'Ayuda memoria PDF, Excel y verificación de códigos' },
    ];
    if (this.auth.isAdmin()) {
      items.push({
        route: '/seguimiento/admin',
        title: 'Administración',
        desc: 'Usuarios, perfiles, permisos temporales y auditoría',
      });
    }
    return items;
  });

  onEscape(): void {
    if (this.layout.guiaOpen()) {
      this.layout.closeGuia();
    }
  }

  goToScreen(route: string): void {
    this.layout.closeGuia();
    this.router.navigate([route]);
  }
}
