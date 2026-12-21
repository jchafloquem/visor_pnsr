import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { SspV12FeaturesService } from '../../../core/api/ssp-v12-features.service';
import { SspAuthService } from '../../../core/auth/auth.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { IconComponent } from '../../shared/icons/icon.component';
import { SspModalComponent } from '../../shared/ui/modal/ssp-modal.component';
import { SspDomainStore } from '../../cartera/data-access/ssp-domain.store';
import {
  computeProyeccion,
  formatDateShort,
  formatMillions,
} from '../../cartera/domain/project-projection.rules';
import { PriorizadoTipo, ProyectoSsp, UNIDADES_OPERATIVAS } from '../../cartera/models/ssp.models';

@Component({
  selector: 'app-priorizados-page',
  standalone: true,
  imports: [RouterLink, IconComponent, SspModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-col gap-4.5 w-full min-w-0',
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './priorizados-page.component.html',
  styleUrl: './priorizados-page.component.css',
})
export class PriorizadosPageComponent {
  readonly store = inject(SspDomainStore);
  readonly auth = inject(SspAuthService);
  readonly layout = inject(LayoutStore);
  readonly v12 = inject(SspV12FeaturesService);

  readonly unidades = UNIDADES_OPERATIVAS;

  get anioFiscal(): string {
    return (this.auth.fechaCorte() || '').slice(0, 4) || String(new Date().getFullYear());
  }

  private defaultFechaMeta(): string {
    return `${this.anioFiscal}-12-31`;
  }

  onEscape(): void {
    if (this.multiOpen()) {
      this.closeMultiModal();
    }
  }
  readonly metasList = [
    'Culminar la obra',
    'Aprobar el expediente técnico',
    'Aprobar la ficha técnica',
    'Convocar el saldo de obra (destrabe)',
    'Iniciar la obra',
  ];

  // Modal de inclusión múltiple (v12)
  readonly multiOpen = signal<boolean>(false);
  readonly multiQuery = signal<string>('');
  readonly multiUo = signal<string>('');
  readonly multiSelected = signal<string[]>([]);
  readonly multiTipo = signal<PriorizadoTipo>('Compromiso');
  readonly multiMeta = signal<string>('Culminar la obra');
  readonly multiFm = signal<string>(this.defaultFechaMeta());
  readonly multiSust = signal<string>('');
  readonly multiMot = signal<string>('');
  readonly savingMulti = signal<boolean>(false);

  readonly multiCandidates = computed(() => {
    const q = this.multiQuery().trim().toLowerCase();
    const uo = this.multiUo();
    return this.store
      .proyectos()
      .filter((p) => !p.pri && (!uo || p.uo === uo))
      .filter((p) => !q || `${p.cui} ${p.nombre} ${p.corto} ${p.dist} ${p.dep}`.toLowerCase().includes(q))
      .slice(0, 80);
  });

  openMultiModal(): void {
    this.multiQuery.set('');
    this.multiUo.set('');
    this.multiSelected.set([]);
    this.multiTipo.set('Compromiso');
    this.multiMeta.set('Culminar la obra');
    this.multiFm.set(this.defaultFechaMeta());
    this.multiSust.set('');
    this.multiMot.set('');
    this.multiOpen.set(true);
  }

  closeMultiModal(): void {
    this.multiOpen.set(false);
  }

  toggleMultiCui(cui: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.multiSelected.update((list) =>
      checked ? (list.includes(cui) ? list : [...list, cui]) : list.filter((c) => c !== cui),
    );
  }

  onMultiInput(sig: { set(v: string): void }, event: Event): void {
    sig.set((event.target as HTMLInputElement | HTMLSelectElement).value);
  }

  onMultiTipoChange(event: Event): void {
    this.multiTipo.set((event.target as HTMLSelectElement).value as PriorizadoTipo);
  }

  saveMultiPriorizados(): void {
    if (this.savingMulti()) return;
    const cuis = this.multiSelected();
    if (!cuis.length) {
      this.layout.showToast('Marca al menos un proyecto', 'warning');
      return;
    }
    if (!this.multiSust().trim()) {
      this.layout.showToast('Indica el sustento', 'warning');
      return;
    }
    if (!this.multiMot().trim()) {
      this.layout.showToast('Escribe el motivo', 'warning');
      return;
    }

    const reqs = cuis.map((cui) =>
      this.store.savePriorizado({
        modo: 'nuevo',
        cui,
        tipo: this.multiTipo(),
        meta: this.multiMeta(),
        fm: this.multiFm(),
        sust: this.multiSust().trim(),
        mot: this.multiMot().trim(),
      })
    );

    this.savingMulti.set(true);
    forkJoin(reqs)
      .pipe(finalize(() => this.savingMulti.set(false)))
      .subscribe((results) => {
        const savedCount = results.filter(Boolean).length;
        if (savedCount === 0) {
          this.layout.showToast('No se pudieron incluir los proyectos en el servidor', 'error');
          return;
        }
        this.v12.recordAudit(
          'Priorización',
          `Inclusión múltiple en compromisos ${this.anioFiscal}`,
          `${savedCount} proyecto(s) incluidos como ${this.multiTipo()}`,
          { mot: this.multiMot().trim() },
        );
        this.closeMultiModal();
        if (savedCount < cuis.length) {
          this.layout.showToast(
            `Se incluyeron ${savedCount} de ${cuis.length} proyecto(s)`,
            'warning',
          );
          return;
        }
        this.layout.showToast(
          `${savedCount} proyecto(s) incluidos en compromisos ${this.anioFiscal}`,
          'success',
        );
      });
  }

  private checkLlega(p: ProyectoSsp): { llega: boolean | null; fecha: string | null } {
    if (!p.priX || p.priX.meta !== 'Culminar la obra' || p.fis == null || p.ritmo == null) {
      return { llega: null, fecha: null };
    }
    if (!p.ritmo) return { llega: false, fecha: null };
    const o = computeProyeccion(p, this.auth.fechaCorte());
    return {
      llega: o.fecha ? o.fecha <= p.priX.fm : null,
      fecha: o.fecha,
    };
  }

  readonly prioritizedRows = computed(() => {
    return this.store
      .proyectos()
      .filter((p) => !!p.pri && !!p.priX)
      .slice()
      .sort((a, b) => (a.pri > b.pri ? 1 : -1))
      .map((p) => {
        const res = this.checkLlega(p);
        return {
          p,
          priX: p.priX!,
          llega: res.llega,
          projFecha: res.fecha,
        };
      });
  });

  readonly nonPrioritizedProjects = computed(() =>
    this.store.proyectos().filter((p) => !p.pri)
  );

  readonly kpis = computed(() => {
    const rows = this.prioritizedRows();
    const cm = rows.filter((r) => r.p.pri === 'Compromiso');
    const ct = rows.filter((r) => r.p.pri === 'Contingencia');
    const pim = cm.reduce((a, r) => a + r.p.pim, 0);
    const dev = cm.reduce((a, r) => a + r.p.dev, 0);
    const noLlegan = rows.filter((r) => r.llega === false).length;
    return {
      compromisosCount: cm.length,
      contingenciasCount: ct.length,
      pim,
      dev,
      execPct: pim ? ((dev / pim) * 100).toFixed(1) : '0.0',
      noLleganCount: noLlegan,
    };
  });

  readonly sortedHistory = computed(() => {
    const byCui = this.store.projectByCui();
    return this.store
      .priorizadosHist()
      .slice()
      .sort((a, b) => (a.f < b.f ? 1 : -1))
      .map((h) => ({
        h,
        projectCorto: byCui[h.cui]?.nombre || byCui[h.cui]?.corto || h.cui,
        dotClass:
          h.acc === 'Inclusión'
            ? 'before:bg-verde-eficiencia'
            : h.acc === 'Retiro'
              ? 'before:bg-rojo-nacional'
              : 'before:bg-risk-mid',
      }));
  });

  formatDate(iso: string | undefined | null): string {
    return formatDateShort(iso);
  }

  formatMillions(amount: number): string {
    return formatMillions(amount);
  }

  openProject(cui: string): void {
    const p = this.store.getProject(cui);
    this.layout.openDrawer({
      kind: 'proj',
      key: cui,
      cui,
      tab: 'res',
      label: `Volver a ${p ? p.corto : cui}`,
    });
  }

  openPriorizadoDrawer(cui: string | undefined, modo: 'nuevo' | 'edit' | 'out'): void {
    this.layout.openDrawer({
      kind: 'pri',
      key: `${cui || ''}-${modo}`,
      cui,
      modo,
      label: 'Volver a la priorización',
    });
  }
}
