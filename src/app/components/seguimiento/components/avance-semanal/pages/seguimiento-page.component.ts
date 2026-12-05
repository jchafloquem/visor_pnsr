import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SspV12FeaturesService } from '../../../core/api/ssp-v12-features.service';
import { SspAuthService } from '../../../core/auth/auth.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { SspDomainStore } from '../../cartera/data-access/ssp-domain.store';
import {
  formatDateShort,
  isSegOk,
} from '../../cartera/domain/project-projection.rules';

@Component({
  selector: 'app-seguimiento-page',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4.5 w-full min-w-0' },
  templateUrl: './seguimiento-page.component.html',
  styleUrl: './seguimiento-page.component.css',
})
export class SeguimientoPageComponent {
  readonly store = inject(SspDomainStore);
  readonly auth = inject(SspAuthService);
  readonly layout = inject(LayoutStore);
  readonly v12 = inject(SspV12FeaturesService);

  get corte(): string {
    return this.auth.fechaCorte();
  }

  readonly pageSize = signal<number>(60);

  showMoreRows(): void {
    this.pageSize.update((n) => n + 60);
  }

  openProyeccionMensual(cui: string, event: Event): void {
    event.stopPropagation();
    this.layout.openDrawer({
      kind: 'men',
      key: 'men-' + cui,
      cui,
      label: 'Volver al registro semanal',
    });
  }

  readonly scopedProjects = computed(() => {
    const me = this.auth.currentUser();
    return this.store
      .proyectos()
      .filter((p) => (me.rol === 'reg' ? this.auth.isAssignedToMe(p.uo, p.asig) : true));
  });

  readonly completedCount = computed(() => {
    const segs = this.store.seguimientos();
    const corte = this.corte;
    return this.scopedProjects().filter((p) => isSegOk(p, segs, corte)).length;
  });

  readonly progressPct = computed(() => {
    const total = this.scopedProjects().length;
    return total ? (this.completedCount() / total) * 100 : 0;
  });

  readonly totalScopedRows = computed(() => this.scopedProjects().length);

  readonly displayedRows = computed(() => {
    const segs = this.store.seguimientos();
    const corte = this.corte;
    return this.scopedProjects()
      .map((p) => ({
        p,
        seg: segs[p.cui] || null,
        ok: isSegOk(p, segs, corte),
      }))
      .sort((a, b) => Number(a.ok) - Number(b.ok))
      .slice(0, this.pageSize());
  });

  formatDate(iso: string | undefined | null): string {
    return formatDateShort(iso);
  }

  openSeguimiento(cui: string): void {
    this.layout.openDrawer({
      kind: 'seg',
      key: cui,
      cui,
      label: 'Volver al registro semanal',
    });
  }
}
