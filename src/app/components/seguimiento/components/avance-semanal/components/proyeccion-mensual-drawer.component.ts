import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { finalize } from 'rxjs';
import {
  formatDayHour,
  formatDayLong,
  SspV12FeaturesService,
} from '../../../core/api/ssp-v12-features.service';
import { SspAuthService } from '../../../core/auth/auth.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { SspDomainStore } from '../../cartera/data-access/ssp-domain.store';
import { formatDateShort, formatSoles } from '../../cartera/domain/project-projection.rules';
import { ProyeccionMensualSemana } from '../../cartera/models/ssp.models';
import { IconComponent } from '../../shared/icons/icon.component';

@Component({
  selector: 'app-proyeccion-mensual-drawer',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col flex-auto min-h-0 overflow-hidden' },
  templateUrl: './proyeccion-mensual-drawer.component.html',
  styleUrl: './proyeccion-mensual-drawer.component.css',
})
export class ProyeccionMensualDrawerComponent {
  readonly store = inject(SspDomainStore);
  readonly auth = inject(SspAuthService);
  readonly layout = inject(LayoutStore);
  readonly v12 = inject(SspV12FeaturesService);

  readonly cui = input.required<string>();

  readonly fis = signal<string>('');
  readonly dev = signal<number>(0);
  readonly semanas = signal<ProyeccionMensualSemana[]>([]);
  readonly submitted = signal<boolean>(false);
  readonly saving = signal<boolean>(false);

  readonly project = computed(() => this.store.getProject(this.cui()));
  readonly menWin = this.v12.menWin;
  readonly menAbierto = this.v12.menAbierto;
  readonly previousDrawer = this.layout.previousDrawer;

  readonly existing = computed(() =>
    this.v12.getProyeccionMensual(this.cui(), this.menWin().ym),
  );

  readonly readOnly = computed(() => {
    const p = this.project();
    if (!p) return true;
    return !this.auth.canEditUnit(p.uo) || !this.menAbierto();
  });

  readonly deadlineLabel = computed(() => {
    const m = this.menWin();
    return formatDayHour(m.dl, m.dlH);
  });

  private lastLoadedCui: string | null = null;

  constructor() {
    effect(() => {
      const p = this.project();
      if (!p) return;
      if (this.auth.hasBackendSession() && this.lastLoadedCui !== p.cui) {
        this.lastLoadedCui = p.cui;
        untracked(() => this.v12.loadProyeccionesMensuales(p.cui));
      }
      const m = this.menWin();
      const prev = this.v12.getProyeccionMensual(p.cui, m.ym);
      const cortes = this.v12.cortesDelMes(m.ym);
      const base = p.fis;
      const rit = p.ritmo || 0;

      this.submitted.set(false);
      this.fis.set(
        prev && prev.fis != null
          ? String(prev.fis)
          : base != null
            ? String(Math.min(100, Number((base + rit * 4.3).toFixed(1))))
            : '',
      );
      this.dev.set(prev ? prev.dev : Math.round(p.devMes || 0));
      this.semanas.set(
        cortes.map((c, idx) =>
          prev?.sem[idx]
            ? { ...prev.sem[idx] }
            : {
                c,
                fis: base != null ? Math.min(100, Number((base + rit * (idx + 1)).toFixed(1))) : null,
                h: '',
              },
        ),
      );
    });
  }

  formatSoles(n: number): string {
    return formatSoles(n);
  }

  formatDate(iso: string): string {
    return formatDateShort(iso);
  }

  formatDayLong(iso: string): string {
    return formatDayLong(iso);
  }

  onFisInput(event: Event): void {
    this.fis.set((event.target as HTMLInputElement).value);
  }

  onDevInput(event: Event): void {
    this.dev.set(Number((event.target as HTMLInputElement).value) || 0);
  }

  onSemanaFisInput(idx: number, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.semanas.update((list) =>
      list.map((s, i) => (i === idx ? { ...s, fis: raw === '' ? null : Number(raw) } : s)),
    );
  }

  onSemanaHitoInput(idx: number, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.semanas.update((list) => list.map((s, i) => (i === idx ? { ...s, h: val } : s)));
  }

  save(): void {
    const p = this.project();
    if (!p || this.saving()) return;
    this.submitted.set(true);
    if (!this.menAbierto()) {
      this.layout.showToast(`La proyección de ${this.menWin().mesY} está cerrada`, 'warning');
      return;
    }
    const rawFis = this.fis().trim();
    const numFis = rawFis === '' ? null : Number(rawFis);
    if (p.fis != null && (numFis === null || Number.isNaN(numFis))) {
      this.layout.showToast('Indica el avance físico esperado al cierre del mes', 'warning');
      return;
    }
    if (numFis !== null && (numFis < 0 || numFis > 100)) {
      this.layout.showToast('El avance físico proyectado debe estar entre 0 y 100 %', 'warning');
      return;
    }
    if (Number.isNaN(this.dev()) || this.dev() < 0) {
      this.layout.showToast('El devengado proyectado no puede ser negativo', 'warning');
      return;
    }
    if (this.semanas().some((s) => s.fis !== null && (Number.isNaN(s.fis) || s.fis < 0 || s.fis > 100))) {
      this.layout.showToast('El avance semanal proyectado debe estar entre 0 y 100 %', 'warning');
      return;
    }
    if (!this.semanas().some((s) => s.h.trim().length > 0)) {
      this.layout.showToast('Indica al menos un hito o actividad clave', 'warning');
      return;
    }

    this.saving.set(true);
    this.v12
      .saveProyeccionMensual(
        p.cui,
        this.menWin().ym,
        {
          fis: numFis,
          dev: this.dev(),
          sem: this.semanas(),
          u: this.auth.currentUser().id,
          f: this.v12.todayIso(),
        },
        p.corto,
      )
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe((ok) => {
        if (!ok) {
          this.layout.showToast('No se pudo guardar la proyección mensual en el servidor', 'error');
          return;
        }
        this.layout.completeCurrentDrawer();
        this.layout.showToast(
          `Proyección de ${p.corto} guardada por ${this.auth.currentUser().nombre}`,
          'success',
        );
      });
  }

  goBack(): void {
    this.layout.goBackDrawer();
  }

  close(): void {
    this.layout.closeDrawer();
  }
}
