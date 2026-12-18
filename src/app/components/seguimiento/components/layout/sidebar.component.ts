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
import { SspV25FeaturesService } from '../../core/api/ssp-v25-features.service';
import { LayoutStore, NavMode } from '../../core/layout/layout.store';
import { IconComponent } from '../shared/icons/icon.component';
import { IconName } from '../shared/icons/icon-registry';

export interface NavItemConfig {
  path: string;
  label: string;
  icon: IconName;
  iconColorClass?: string;
  badgeType?: 'seg' | 'alertas' | 'validar' | 'equipo';
  uppOnly?: boolean;
}

export interface NavSectionConfig {
  title: string;
  items: readonly NavItemConfig[];
}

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
  readonly v25 = inject(SspV25FeaturesService);
  readonly layout = inject(LayoutStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly pendingSegCount = input<number>(0);
  readonly criticalAlertsCount = input<number>(0);
  readonly pendingValidarCount = input<number>(0);
  readonly pendingEquipoCount = input<number>(0);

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
   * Menú dinámico alimentado desde GET /api/v1/auth/me adaptado a reglas y terminología v25 (`navProf`).
   */
  readonly sections = computed<readonly NavSectionConfig[]>(() => {
    const apiMenus = this.auth.menu();
    const isReg = this.auth.isRegistrador();
    const isCoord = this.auth.isCoord();
    const isLec = this.auth.isLector();

    const seenPaths = new Set<string>();
    const grouped = new Map<string, NavItemConfig[]>();

    if (apiMenus && apiMenus.length > 0) {
      const sorted = [...apiMenus].sort((a, b) => a.orden - b.orden);
      for (const item of sorted) {
        let ruta = item.ruta;
        let label = item.etiqueta;
        if (ruta.includes('priorizados')) {
          ruta = '/seguimiento/vmcs';
          label = 'Compromisos ante el VMCS';
        } else if (isReg && ruta.includes('cartera')) {
          label = 'Proyectos de mi unidad';
        } else if (isReg && ruta.includes('avance-semanal')) {
          label = isCoord ? 'Registro semanal (unidad)' : 'Registro semanal';
        } else if (isReg && ruta.includes('riesgos')) {
          label = isCoord ? 'Riesgos de mi unidad' : 'Mis riesgos';
        } else if (isReg && ruta.includes('alertas')) {
          label = isCoord ? 'Alertas de mi unidad' : 'Mis alertas';
        } else if (isReg && ruta.includes('compromisos')) {
          label = isCoord ? 'Compromisos de mi unidad' : 'Mis compromisos';
        } else if (ruta.endsWith('/equipo')) {
          label = isCoord || this.auth.isJefe() ? 'Mi equipo' : 'Equipos y asignación';
        }

        const normalizedPath = ruta.replace(/\/+$/, '');
        if (seenPaths.has(normalizedPath)) {
          continue;
        }
        seenPaths.add(normalizedPath);

        const inferredBadge: NavItemConfig['badgeType'] =
          item.tipoBadge ??
          (normalizedPath.endsWith('/validar')
            ? 'validar'
            : normalizedPath.endsWith('/equipo')
              ? 'equipo'
              : undefined);

        const mapped: NavItemConfig = {
          path: normalizedPath,
          label,
          icon: item.icono as IconName,
          iconColorClass: item.claseIcono ?? undefined,
          badgeType: inferredBadge ?? undefined,
        };
        const list = grouped.get(item.seccion) ?? [];
        list.push(mapped);
        grouped.set(item.seccion, list);
      }
    }

    const hasPath = (suffix: string): boolean =>
      Array.from(seenPaths).some((p) => p.endsWith(suffix));

    // Respaldo solo si el backend aún no ejecutó 09_Seeds_RBAC_Menus_v25.sql
    const segTitle = grouped.has('SEGUIMIENTO')
      ? 'SEGUIMIENTO'
      : Array.from(grouped.keys())[0] ?? 'SEGUIMIENTO';
    const gestTitle = grouped.has('GESTIÓN') ? 'GESTIÓN' : segTitle;

    if (
      (this.auth.hasPermission('seguimiento.validar') ||
        (isReg && (this.pendingValidarCount() > 0 || isCoord || this.auth.currentUser().valida))) &&
      !hasPath('/validar')
    ) {
      const list = grouped.get(segTitle) ?? [];
      list.push({
        path: '/seguimiento/validar',
        label: 'Por validar',
        icon: 'shield-check',
        badgeType: 'validar',
      });
      seenPaths.add('/seguimiento/validar');
      grouped.set(segTitle, list);
    }

    if ((this.auth.hasPermission('equipo.ver') || this.auth.canSeeEquipo()) && !hasPath('/equipo')) {
      const list = grouped.get(gestTitle) ?? [];
      list.push({
        path: '/seguimiento/equipo',
        label: isCoord || this.auth.isJefe() ? 'Mi equipo' : 'Equipos y asignación',
        icon: 'people',
        badgeType: 'equipo',
      });
      seenPaths.add('/seguimiento/equipo');
      grouped.set(gestTitle, list);
    }

    if (
      (this.auth.hasPermission('destrabe.ver') || (!isLec && this.auth.canAccessDestrabe())) &&
      !hasPath('/destrabe')
    ) {
      const list = grouped.get(gestTitle) ?? [];
      list.push({
        path: '/seguimiento/destrabe',
        label: 'Obras paralizadas',
        icon: 'pause-circle',
      });
      seenPaths.add('/seguimiento/destrabe');
      grouped.set(gestTitle, list);
    }

    return Array.from(grouped.entries()).map(([title, items]) => ({ title, items }));
  });

  readonly hasAdminInSections = computed<boolean>(() =>
    this.sections().some((s) => s.items.some((i) => i.path.includes('/admin'))),
  );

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
