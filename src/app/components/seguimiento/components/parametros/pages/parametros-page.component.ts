import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogosStore } from '../../../core/api/catalogos.store';
import { LoteCargaApiDto } from '../../../core/api/sscpi-api.models';
import {
  formatDayHour,
  formatDayLong,
  SspV12FeaturesService,
} from '../../../core/api/ssp-v12-features.service';
import { SspV25FeaturesService } from '../../../core/api/ssp-v25-features.service';
import { SspAuthService } from '../../../core/auth/auth.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { ProjectPickerComponent } from '../../shared/ui/project-picker/project-picker.component';
import { RiskMatrixComponent } from '../../shared/ui/risk-matrix.component';
import { HttpProyectosRepository } from '../../cartera/data-access/http-proyectos.repository';
import { SspDomainStore } from '../../cartera/data-access/ssp-domain.store';
import {
  ImpactoLabel,
  ProbabilidadLabel,
  UNIDADES_OPERATIVAS,
  UnidadOperativa,
} from '../../cartera/models/ssp.models';
import {
  IMPACTO_LABELS,
  isActiveRisk,
  PROBABILIDAD_LABELS,
} from '../../riesgos/domain/risk.rules';

@Component({
  selector: 'app-parametros-page',
  standalone: true,
  imports: [RouterLink, ProjectPickerComponent, RiskMatrixComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4.5 w-full min-w-0' },
  templateUrl: './parametros-page.component.html',
  styleUrl: './parametros-page.component.css',
})
export class ParametrosPageComponent {
  readonly store = inject(SspDomainStore);
  readonly auth = inject(SspAuthService);
  readonly layout = inject(LayoutStore);
  readonly v12 = inject(SspV12FeaturesService);
  readonly v25 = inject(SspV25FeaturesService);

  readonly diasSemanaOptions = [
    { value: 1, label: 'lunes' },
    { value: 2, label: 'martes' },
    { value: 3, label: 'miércoles' },
    { value: 4, label: 'jueves' },
    { value: 5, label: 'viernes' },
  ];
  readonly menDaysOptions = [1, 2, 3, 4, 5];

  readonly upcomingCalendarRows = computed(() => {
    const corte = this.auth.fechaCorte() || new Date().toISOString().slice(0, 10);
    const addDays = (iso: string, n: number) => {
      const d = new Date(`${iso}T12:00:00`);
      d.setDate(d.getDate() + n);
      return d.toISOString().slice(0, 10);
    };
    const weekly = [-7, 0, 7, 14].map((offset) => {
      const w = this.v12.computeWeeklyWindow(addDays(corte, offset));
      return {
        label: `Semanal · corte del ${w.c.split('-').reverse().join('/')}`,
        abre: formatDayHour(w.ab, w.abH),
        cierra: formatDayHour(w.ve, w.veH),
        st: w.st,
      };
    });
    const m1 = this.v12.menWin();
    const m2 = this.v12.computeMonthlyWindow(this.v12.nextYearMonth(m1.ym));
    const monthly = [m1, m2].map((m) => ({
      label: `Proyección de ${m.mesY}`,
      abre: formatDayLong(m.ab),
      cierra: formatDayHour(m.dl, m.dlH),
      st: m.st,
    }));
    return [...weekly, ...monthly];
  });

  onUpdateAtrPct(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (Number.isNaN(val) || val < 50 || val > 100) {
      this.layout.showToast('El umbral debe estar entre 50 % y 100 %', 'warning');
      return;
    }
    this.store.updateParametros((pr) => ({ ...pr, atrPct: val })).subscribe((ok) => {
      this.layout.showToast(
        ok ? `Umbral de obra atrasada actualizado a ${val} %` : 'No se pudo guardar el parámetro en el servidor',
        ok ? 'success' : 'error',
      );
    });
  }

  onUpdateDfPct(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (Number.isNaN(val) || val < 1 || val > 50) {
      this.layout.showToast('El umbral de desfase debe estar entre 1 y 50 puntos.', 'warning');
      return;
    }
    this.store.updateParametros((pr) => ({ ...pr, dfPct: val })).subscribe((ok) => {
      this.layout.showToast(
        ok
          ? `Umbral de desfase físico vs. financiero actualizado a ${val} pts.`
          : 'No se pudo guardar el parámetro en el servidor',
        ok ? 'success' : 'error',
      );
    });
  }

  onUpdateCalField(key: 'semA' | 'semAH' | 'semV' | 'semVH' | 'menN' | 'menH', event: Event): void {
    const el = event.target as HTMLInputElement | HTMLSelectElement;
    const isNum = key === 'semA' || key === 'semV' || key === 'menN';
    const val = isNum ? Number(el.value) : el.value;
    if (!isNum && !val) return;
    if (isNum && Number.isNaN(val)) return;
    if ((key === 'semA' || key === 'semV') && (Number(val) < 1 || Number(val) > 7)) return;
    if (key === 'menN' && (Number(val) < 1 || Number(val) > 15)) return;

    this.v12.updateCalendario({ [key]: val }, `${key}: ${val}`).subscribe((ok) => {
      this.layout.showToast(
        ok
          ? 'Calendario actualizado: rige para los cortes que aún no cierran'
          : 'No se pudo guardar el calendario de cortes en el servidor',
        ok ? 'success' : 'error',
      );
    });
  }

  onRelojChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    if (val) {
      this.v12.setReloj(val);
      this.layout.showToast(`Fecha del corte: ${this.v12.relojLabel()}`);
    }
  }

  resetReloj(val: string): void {
    this.v12.setReloj(val);
    this.layout.showToast(`Fecha del corte: ${this.v12.relojLabel()}`);
  }

  getCalBadge(st: string): { label: string; cls: string } {
    if (st === 'venc') return { label: 'CERRADO · SOLO LECTURA', cls: 'bg-surface-subtle text-ink-muted' };
    if (st === 'hoy') return { label: 'CIERRA HOY', cls: 'bg-risk-high-bg text-risk-high-text' };
    if (st === 'pronto') return { label: 'ABIERTO', cls: 'bg-risk-mid-bg text-risk-mid-text' };
    if (st === 'prox') return { label: 'PRÓXIMO', cls: 'bg-azul-soft text-azul-institucional-dark' };
    return { label: 'ABIERTO', cls: 'bg-risk-low-bg text-risk-low-text' };
  }
  readonly catalogos = inject(CatalogosStore);
  private readonly httpRepo = inject(HttpProyectosRepository, { optional: true });

  readonly lotesSincronizacion = signal<LoteCargaApiDto[]>([]);
  readonly syncingFuente = signal<string | null>(null);
  readonly mefCsvFile = signal<File | null>(null);

  readonly sspUltimaActualizacionLabel = computed<string>(() =>
    this.formatPeruDateTime(this.auth.sspUltimaActualizacion()) || 'Sin sincronización registrada',
  );

  readonly sspProximaActualizacionLabel = computed<string>(() =>
    this.formatPeruDateTime(this.auth.sspProximaActualizacion()) || '06:00 a. m. / 01:20 p. m.',
  );

  private formatPeruDateTime(iso: string | null | undefined): string {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('es-PE', {
        timeZone: 'America/Lima',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(date);
    } catch {
      return iso.slice(0, 16).replace('T', ' ');
    }
  }

  constructor() {
    effect(() => {
      if (this.auth.hasBackendSession() && this.auth.hasPermission('parametros.ver')) {
        this.refreshLotes();
      }
    });
  }

  refreshLotes(): void {
    this.httpRepo?.fetchLotesSincronizacion().subscribe((lotes) => {
      if (lotes) this.lotesSincronizacion.set(lotes);
    });
  }

  onMefCsvSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0] ?? null;
    if (!file) {
      this.mefCsvFile.set(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.csv') || file.size <= 0 || file.size > 25 * 1024 * 1024) {
      inputEl.value = '';
      this.mefCsvFile.set(null);
      this.layout.showToast('Selecciona un archivo .csv válido (máximo 25 MB)', 'warning');
      return;
    }
    this.mefCsvFile.set(file);
  }

  triggerSync(fuente: 'SSP' | 'SSI_MEF' | 'INVIERTE_PE' | 'SEACE_OECE'): void {
    if (!this.httpRepo || this.syncingFuente()) return;
    this.syncingFuente.set(fuente);
    const csv = fuente === 'SSI_MEF' ? this.mefCsvFile() : null;
    this.httpRepo.ejecutarSincronizacionFuente(fuente, csv).subscribe((lote) => {
      this.syncingFuente.set(null);
      if (lote) {
        this.mefCsvFile.set(null);
        this.refreshLotes();
        this.store.hydrateFromBackend();
        if (fuente === 'SSP') {
          this.auth.loadMe().subscribe();
        }
        this.layout.showToast(
          `Sincronización ${fuente} completada: ${lote.registrosAplicados}/${lote.registrosLeidos} registros aplicados`
        );
      } else {
        this.layout.showToast(`No se pudo completar la sincronización ${fuente}`);
      }
    });
  }

  readonly params = this.store.parametros;
  readonly unidadesDinamicas = computed<readonly UnidadOperativa[]>(() => {
    const allowed = new Set<string>(UNIDADES_OPERATIVAS);
    const dynamic = this.catalogos
      .unidadesOrganicas()
      .map((u) => u.codigo.toUpperCase())
      .filter((code): code is UnidadOperativa => allowed.has(code));
    return dynamic.length > 0 ? dynamic : UNIDADES_OPERATIVAS;
  });

  get unidades(): readonly UnidadOperativa[] {
    return this.unidadesDinamicas();
  }
  readonly probabilidadLabels = PROBABILIDAD_LABELS;
  readonly impactoLabels = IMPACTO_LABELS;
  readonly diasOptions = [5, 15, 30];

  readonly selectedExcCui = signal<string>('');
  readonly newCategory = signal<string>('');

  readonly activeRisks = computed(() =>
    this.store.riesgos().filter((r) => isActiveRisk(r))
  );

  readonly exceptionRows = computed(() => {
    const exc = this.params().exc;
    const byCui = this.store.projectByCui();
    return Object.keys(exc).map((cui) => ({
      cui,
      corto: byCui[cui]?.nombre || byCui[cui]?.corto || cui,
      hito: exc[cui].hito,
      accion: exc[cui].accion,
    }));
  });

  readonly availableExceptionProjects = computed(() => {
    const exc = this.params().exc;
    return this.store.proyectos().filter((p) => !exc[p.cui]);
  });

  readonly effectiveExcCui = computed(() => {
    const avail = this.availableExceptionProjects();
    const cur = this.selectedExcCui();
    if (avail.some((p) => p.cui === cur)) return cur;
    return avail[0]?.cui || '';
  });

  onUpdateProb(pLab: ProbabilidadLabel, event: Event): void {
    const val = parseFloat((event.target as HTMLInputElement).value);
    if (isNaN(val) || val <= 0 || val > 1) {
      this.layout.showToast('El peso de probabilidad debe estar entre 0.01 y 1.00', 'warning');
      return;
    }
    this.store
      .updateParametros((pr) => ({
        ...pr,
        P: { ...pr.P, [pLab]: val },
      }))
      .subscribe((ok) => {
        this.layout.showToast(
          ok ? 'Listo: todo el sistema se recalculó' : 'No se pudo guardar en el servidor',
          ok ? 'success' : 'error',
        );
      });
  }

  onUpdateImp(iLab: ImpactoLabel, event: Event): void {
    const val = parseFloat((event.target as HTMLInputElement).value);
    if (isNaN(val) || val <= 0 || val > 1) {
      this.layout.showToast('El peso de impacto debe estar entre 0.01 y 1.00', 'warning');
      return;
    }
    this.store
      .updateParametros((pr) => ({
        ...pr,
        I: { ...pr.I, [iLab]: val },
      }))
      .subscribe((ok) => {
        this.layout.showToast(
          ok ? 'Listo: todo el sistema se recalculó' : 'No se pudo guardar en el servidor',
          ok ? 'success' : 'error',
        );
      });
  }

  onUpdateCutoff(key: 'cBaja' | 'cAlta', event: Event): void {
    const val = parseFloat((event.target as HTMLInputElement).value);
    if (isNaN(val) || val <= 0 || val >= 1) {
      this.layout.showToast('El umbral de corte debe ser mayor a 0 y menor a 1', 'warning');
      return;
    }
    const curr = this.params();
    if (key === 'cBaja' && val >= curr.cAlta) {
      this.layout.showToast('El corte Baja debe ser menor al corte Alta', 'warning');
      return;
    }
    if (key === 'cAlta' && val <= curr.cBaja) {
      this.layout.showToast('El corte Alta debe ser mayor al corte Baja', 'warning');
      return;
    }
    this.store
      .updateParametros((pr) => ({
        ...pr,
        [key]: val,
      }))
      .subscribe((ok) => {
        this.layout.showToast(
          ok ? 'Listo: todo el sistema se recalculó' : 'No se pudo guardar en el servidor',
          ok ? 'success' : 'error',
        );
      });
  }

  onUpdateUoDias(u: UnidadOperativa, kind: 'hito' | 'accion', event: Event): void {
    const days = Number((event.target as HTMLSelectElement).value);
    if (Number.isNaN(days)) return;
    this.store
      .updateParametros((pr) => ({
        ...pr,
        dias: {
          ...pr.dias,
          [u]: { ...(pr.dias[u] ?? { hito: 5, accion: 5 }), [kind]: days },
        },
      }))
      .subscribe((ok) => {
        if (!ok) this.layout.showToast('No se pudo actualizar los días en el servidor', 'error');
      });
  }

  onUpdateExcDias(cui: string, kind: 'hito' | 'accion', event: Event): void {
    const days = Number((event.target as HTMLSelectElement).value);
    if (Number.isNaN(days)) return;
    this.store
      .updateParametros((pr) => ({
        ...pr,
        exc: {
          ...pr.exc,
          [cui]: { ...pr.exc[cui], [kind]: days },
        },
      }))
      .subscribe((ok) => {
        if (!ok) this.layout.showToast('No se pudo actualizar la excepción en el servidor', 'error');
      });
  }

  onExcCuiChange(event: Event): void {
    this.selectedExcCui.set((event.target as HTMLSelectElement).value);
  }

  onNewCategoryInput(event: Event): void {
    this.newCategory.set((event.target as HTMLInputElement).value);
  }

  addException(): void {
    const cui = this.effectiveExcCui();
    if (!cui) return;
    this.store
      .updateParametros((pr) => ({
        ...pr,
        exc: { ...pr.exc, [cui]: { hito: 5, accion: 5 } },
      }))
      .subscribe((ok) => {
        if (!ok) this.layout.showToast('No se pudo agregar la excepción en el servidor', 'error');
      });
  }

  removeException(cui: string): void {
    this.store
      .updateParametros((pr) => {
        const nextExc = { ...pr.exc };
        delete nextExc[cui];
        return { ...pr, exc: nextExc };
      })
      .subscribe((ok) => {
        if (!ok) this.layout.showToast('No se pudo quitar la excepción en el servidor', 'error');
      });
  }

  addCategory(): void {
    const val = this.newCategory().trim();
    if (!val || this.params().cats.includes(val)) return;
    this.store
      .updateParametros((pr) => ({
        ...pr,
        cats: [...pr.cats, val],
      }))
      .subscribe((ok) => {
        if (!ok) {
          this.layout.showToast('No se pudo guardar la categoría en el servidor', 'error');
          return;
        }
        this.newCategory.set('');
      });
  }

  resetOece(): void {
    this.store.resetParametrosOece().subscribe((ok) => {
      this.layout.showToast(
        ok ? 'Valores OECE restablecidos' : 'No se pudieron restablecer los valores en el servidor',
        ok ? 'success' : 'error',
      );
    });
  }
}
