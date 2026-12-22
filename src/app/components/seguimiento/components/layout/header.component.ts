import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SspV12FeaturesService } from '../../core/api/ssp-v12-features.service';
import { SspAuthService } from '../../core/auth/auth.service';
import { INSTITUTIONAL_CONFIG } from '../../core/config/institutional.constants';
import { LayoutStore } from '../../core/layout/layout.store';
import { IconComponent } from '../shared/icons/icon.component';
import { IconName } from '../shared/icons/icon-registry';

export interface GlobalSearchItem {
  kind: 'proj' | 'risk' | 'comp';
  id: string;
  title: string;
  subtitle: string;
  icon: IconName;
}

export interface BellAlertItem {
  id: string;
  cui: string;
  riskId?: string;
  severity: 'Crítica' | 'Alta' | 'Media';
  title: string;
  subtitle: string;
}

@Component({
  selector: 'app-ssp-header',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block sticky top-0 z-30',
    '(document:click)': 'onDocumentClick($event)',
  },
  templateUrl: './header.component.html',
  styleUrl: './header.component.css',
})
export class SspHeaderComponent {
  readonly auth = inject(SspAuthService);
  readonly layout = inject(LayoutStore);
  readonly v12 = inject(SspV12FeaturesService);
  private readonly router = inject(Router);
  readonly config = INSTITUTIONAL_CONFIG;

  readonly headerGreeting = computed<string>(() => {
    const u = this.auth.currentUser();
    if (u.rol === 'dir') return 'Bienvenido, Director';
    const first = (u.nombre || 'Usuario').trim().split(/\s+/)[0];
    return `Hola, ${first}`;
  });

  readonly corteFormatted = computed<string>(() => {
    const raw = this.auth.fechaCorte();
    if (!raw || raw.length < 10) return raw || '—';
    const [y, m, d] = raw.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  });

  readonly sspUpdatedShort = computed<string>(() => {
    const iso = this.auth.sspUltimaActualizacion();
    if (!iso) return '';
    return this.formatPeruDateTime(iso, false);
  });

  readonly fuentesEstado = this.auth.fuentesEstado;

  readonly worstSourceStatus = computed<'AL_DIA' | 'AMBAR' | 'ROJO'>(() => {
    const list = this.fuentesEstado();
    if (list.some((f) => f.estado === 'ROJO')) return 'ROJO';
    if (list.some((f) => f.estado === 'AMBAR')) return 'AMBAR';
    return 'AL_DIA';
  });

  formatSourceDate(iso: string | null | undefined): string {
    if (!iso) return 'Sin registros';
    return this.formatPeruDateTime(iso, true) || iso.slice(0, 10);
  }

  readonly sspChipTooltip = computed<string>(() => {
    const ult = this.auth.sspUltimaActualizacion();
    const prox = this.auth.sspProximaActualizacion();
    const ultTxt = ult ? this.formatPeruDateTime(ult, true) : 'sin sincronización registrada';
    const proxTxt = prox ? this.formatPeruDateTime(prox, true) : '06:00 a. m. / 01:20 p. m.';
    const extra = this.auth.hasPermission('parametros.ver')
      ? ' · Clic para ver cortes y sincronización'
      : '';
    return `Última actualización SSP: ${ultTxt} · Próxima ventana: ${proxTxt} (horario automático 06:00 a. m. y 01:20 p. m., hora Perú)${extra}`;
  });

  private formatPeruDateTime(iso: string, includeYear: boolean): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('es-PE', {
        timeZone: 'America/Lima',
        day: '2-digit',
        month: '2-digit',
        ...(includeYear ? { year: 'numeric' } : {}),
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(date);
    } catch {
      return iso.slice(0, 16).replace('T', ' ');
    }
  }

  onRelojClick(): void {
    if (this.auth.hasPermission('parametros.ver')) {
      this.router.navigate(['/seguimiento/parametros']);
    } else {
      this.layout.showToast('Calendario de cortes administrado por UPP');
    }
  }

  readonly searchCorpus = input<GlobalSearchItem[]>([]);
  readonly topAlerts = input<BellAlertItem[]>([]);
  readonly criticalAlertsCount = input<number>(0);

  readonly selectSearchItem = output<GlobalSearchItem>();
  readonly selectAlertItem = output<BellAlertItem>();
  readonly refreshData = output<void>();

  readonly query = signal<string>('');
  readonly activeIndex = signal<number>(-1);
  readonly searchDismissed = signal<boolean>(false);

  readonly filteredResults = computed<GlobalSearchItem[]>(() => {
    const q = this.query().trim().toLowerCase();
    if (q.length < 2) return [];
    return this.searchCorpus()
      .filter((item) =>
        `${item.id} ${item.title} ${item.subtitle}`.toLowerCase().includes(q),
      )
      .slice(0, 12);
  });

  readonly searchOpen = computed<boolean>(
    () => !this.searchDismissed() && this.query().trim().length >= 2,
  );

  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (this.searchOpen() && (!target || !target.closest('[data-search-root]'))) {
      this.searchDismissed.set(true);
      this.activeIndex.set(-1);
    }
  }

  onQueryInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.query.set(val);
    this.searchDismissed.set(false);
    this.activeIndex.set(-1);
  }

  onSearchKeydown(event: KeyboardEvent): void {
    if (!this.searchOpen()) return;
    const list = this.filteredResults();

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeIndex.update((i) => (list.length ? (i + 1) % list.length : -1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeIndex.update((i) =>
        list.length ? (i <= 0 ? list.length - 1 : i - 1) : -1,
      );
    } else if (event.key === 'Enter') {
      const idx = this.activeIndex();
      if (idx >= 0 && idx < list.length) {
        event.preventDefault();
        this.selectResult(list[idx]);
      }
    } else if (event.key === 'Escape') {
      this.query.set('');
      this.activeIndex.set(-1);
    }
  }

  selectResult(item: GlobalSearchItem): void {
    this.query.set('');
    this.activeIndex.set(-1);
    this.selectSearchItem.emit(item);
  }

  onAlertClick(alert: BellAlertItem): void {
    this.layout.closePopovers();
    this.selectAlertItem.emit(alert);
  }

  onRefreshData(): void {
    this.layout.closePopovers();
    this.refreshData.emit();
  }

  onLogout(): void {
    this.layout.closePopovers();
    this.auth.logout();
    this.router.navigate(['/seguimiento/acceso']);
  }
}
