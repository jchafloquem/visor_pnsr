import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { SspAuthService } from '../../core/auth/auth.service';
import { LayoutStore, NavMode } from '../../core/layout/layout.store';
import { IconComponent } from '../shared/icons/icon.component';
import { IconName } from '../shared/icons/icon-registry';

export interface NavItemConfig {
  path: string;
  label: string;
  icon: IconName;
  iconColorClass?: string;
  badgeType?: 'seg' | 'alertas';
  uppOnly?: boolean;
}

export interface NavSectionConfig {
  title: string;
  items: readonly NavItemConfig[];
}

const FALLBACK_DEMO_SECTIONS: readonly NavSectionConfig[] = [
  {
    title: 'SEGUIMIENTO',
    items: [
      { path: '/seguimiento/dashboard', label: 'Inicio', icon: 'home' },
      { path: '/seguimiento/cartera', label: 'Proyectos', icon: 'drop' },
      {
        path: '/seguimiento/avance-semanal',
        label: 'Registro semanal',
        icon: 'check-square',
        badgeType: 'seg',
      },
      {
        path: '/seguimiento/priorizados',
        label: 'Cartera priorizada',
        icon: 'star',
        iconColorClass: 'text-risk-mid-text',
      },
    ],
  },
  {
    title: 'GESTIÓN',
    items: [
      { path: '/seguimiento/riesgos', label: 'Riesgos', icon: 'alert-triangle' },
      {
        path: '/seguimiento/alertas',
        label: 'Alertas',
        icon: 'bell',
        badgeType: 'alertas',
      },
      {
        path: '/seguimiento/compromisos',
        label: 'Compromisos',
        icon: 'clipboard-check',
      },
    ],
  },
  {
    title: 'INFORMACIÓN',
    items: [
      { path: '/seguimiento/reportes', label: 'Reportes', icon: 'file-text' },
      {
        path: '/seguimiento/parametros',
        label: 'Parámetros',
        icon: 'sliders',
        uppOnly: true,
      },
    ],
  },
];

@Component({
  selector: 'app-ssp-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
})
export class SspSidebarComponent {
  readonly auth = inject(SspAuthService);
  readonly layout = inject(LayoutStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly pendingSegCount = input<number>(0);
  readonly criticalAlertsCount = input<number>(0);

  readonly isHovered = signal<boolean>(false);
  readonly isDesktop = signal<boolean>(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 768px)').matches
      : true,
  );

  constructor() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(min-width: 768px)');
      const onChange = (e: MediaQueryListEvent) => {
        this.isDesktop.set(e.matches);
        if (e.matches && this.layout.navMode() !== 'oculto') {
          this.layout.setNavPeek(false);
        }
      };
      mq.addEventListener?.('change', onChange);
      this.destroyRef.onDestroy(() => mq.removeEventListener?.('change', onChange));
    }
  }

  readonly isExpandedOverlay = computed<boolean>(() => {
    if (!this.isDesktop()) return this.layout.navPeek();
    const mode = this.layout.navMode();
    if (mode === 'iconos') {
      return this.isHovered() || this.layout.activePopover() === 'navMode';
    }
    if (mode === 'oculto') return this.layout.navPeek();
    return false;
  });

  readonly isCompactIcons = computed<boolean>(
    () =>
      this.isDesktop() &&
      this.layout.navMode() === 'iconos' &&
      !this.isHovered() &&
      this.layout.activePopover() !== 'navMode',
  );

  readonly navModes: readonly {
    value: NavMode;
    title: string;
    description: string;
    icon: IconName;
  }[] = [
    {
      value: 'fijo',
      title: 'Fijo',
      description: 'Siempre visible con nombres',
      icon: 'sidebar-fixed',
    },
    {
      value: 'iconos',
      title: 'Solo íconos',
      description: 'Se abre al pasar el mouse',
      icon: 'sidebar-icons',
    },
    {
      value: 'oculto',
      title: 'Oculto',
      description: 'Aparece al pasar el mouse por el borde izquierdo o con el botón de menú',
      icon: 'sidebar-hidden',
    },
  ];

  /**
   * Menú dinámico alimentado desde GET /api/v1/auth/me (Sección 8.2).
   * Agrupa los ítems ordenados por `seccion`; usa respaldo solo en modo demo local sin JWT.
   */
  readonly sections = computed<readonly NavSectionConfig[]>(() => {
    const apiMenus = this.auth.menu();
    if (!apiMenus || apiMenus.length === 0) {
      return FALLBACK_DEMO_SECTIONS;
    }

    const grouped = new Map<string, NavItemConfig[]>();
    const sorted = [...apiMenus].sort((a, b) => a.orden - b.orden);
    for (const item of sorted) {
      const list = grouped.get(item.seccion) ?? [];
      list.push({
        path: item.ruta,
        label: item.etiqueta,
        icon: item.icono as IconName,
        iconColorClass: item.claseIcono ?? undefined,
        badgeType: item.tipoBadge ?? undefined,
      });
      grouped.set(item.seccion, list);
    }

    return Array.from(grouped.entries()).map(([title, items]) => ({ title, items }));
  });

  setMode(mode: NavMode): void {
    this.layout.setNavMode(mode);
    this.auth.syncNavPreference(mode);
    const messages: Record<NavMode, string> = {
      fijo: 'Menú fijo',
      iconos: 'Menú solo con íconos: se abre al pasar el mouse',
      oculto: 'Menú oculto: pasa el mouse por el borde izquierdo o usa el botón de menú',
    };
    this.layout.showToast(messages[mode]);
  }

  onMouseLeave(): void {
    if (this.layout.activePopover() === 'navMode') {
      return;
    }
    this.isHovered.set(false);
    if (this.isDesktop() && this.layout.navMode() === 'oculto' && this.layout.navPeek()) {
      this.layout.setNavPeek(false);
    }
  }

  onFocusOut(event: FocusEvent): void {
    const current = event.currentTarget as HTMLElement | null;
    const next = event.relatedTarget as Node | null;
    if (current && next && current.contains(next)) {
      return;
    }
    if (this.layout.activePopover() !== 'navMode') {
      this.isHovered.set(false);
    }
  }
}
