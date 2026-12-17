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
import { finalize, of, switchMap } from 'rxjs';
import { SspArchivoService } from '../../../core/api/ssp-archivo.service';
import { formatDayHour, SspV12FeaturesService } from '../../../core/api/ssp-v12-features.service';
import { SspV25FeaturesService } from '../../../core/api/ssp-v25-features.service';
import { SspAuthService } from '../../../core/auth/auth.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { SspDialogService } from '../../../core/layout/ssp-dialog.service';
import { IconComponent } from '../../shared/icons/icon.component';
import { SspDomainStore } from '../../cartera/data-access/ssp-domain.store';
import {
  diffDays,
  formatDateShort,
} from '../../cartera/domain/project-projection.rules';

@Component({
  selector: 'app-seguimiento-drawer',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col flex-auto min-h-0 overflow-hidden' },
  templateUrl: './seguimiento-drawer.component.html',
  styleUrl: './seguimiento-drawer.component.css',
})
export class SeguimientoDrawerComponent {
  readonly store = inject(SspDomainStore);
  readonly auth = inject(SspAuthService);
  readonly layout = inject(LayoutStore);
  readonly v12 = inject(SspV12FeaturesService);
  readonly v25 = inject(SspV25FeaturesService);
  private readonly dialog = inject(SspDialogService);
  private readonly archivoService = inject(SspArchivoService);

  readonly segValInfo = computed(() => this.v25.segValidaciones()[this.cui()] ?? null);
  readonly canValidateThis = computed(() => {
    const p = this.project();
    return p ? this.v25.canValProject(p) : false;
  });

  async validarAvanceDrawer(estado: 'validado' | 'observado'): Promise<void> {
    let obs = '';
    if (estado === 'observado') {
      const input = await this.dialog.prompt({
        title: 'Observar avance semanal',
        message: 'Indica qué debe corregir o sustentar el registrador para validar este avance.',
        placeholder: 'Describe el motivo de la observación...',
        confirmLabel: 'Enviar observación',
        tone: 'danger',
      });
      if (!input) return;
      obs = input;
    }
    this.v25.validateWeeklyProgress(this.cui(), estado, obs);
    this.layout.showToast(
      estado === 'validado' ? 'Avance semanal validado.' : 'Avance semanal observado.',
    );
  }

  readonly cui = input.required<string>();
  get corte(): string {
    return this.auth.fechaCorte();
  }
  readonly previousDrawer = this.layout.previousDrawer;

  readonly fisValue = signal<number>(0);
  readonly detValue = signal<string>('');
  readonly checkedHitos = signal<Record<string, boolean>>({});
  readonly reviewedRisks = signal<boolean>(false);
  readonly evidenceFile = signal<string>('');
  readonly evidenceArchivoId = signal<number | null>(null);
  readonly cfDraft = signal<Record<string, string>>({});
  readonly saving = signal<boolean>(false);

  readonly project = computed(() => this.store.getProject(this.cui()));
  readonly segAbierto = this.v12.segAbierto;
  readonly semWin = this.v12.semWin;

  readonly cartasFianza = computed(() => {
    const p = this.project();
    return p ? this.v12.getCartasFianza(p) : [];
  });

  readonly deadlineLabel = computed(() => {
    const w = this.semWin();
    return formatDayHour(w.ve, w.veH);
  });

  readonly readOnly = computed(() => {
    const p = this.project();
    return p ? !this.auth.canEditUnit(p.uo) || !this.segAbierto() : true;
  });

  readonly pendingHitos = computed(() => {
    const p = this.project();
    if (!p) return [];
    return p.hitos
      .filter((h) => h.est !== 'Cumplido' && !h.real)
      .map((h) => ({
        ...h,
        daysLeft: diffDays(h.f, this.corte),
      }));
  });

  readonly activeRisks = computed(() => this.store.getProjectActiveRisks(this.cui()));

  readonly activeRisksSummary = computed(() => {
    return this.activeRisks()
      .map((r) => `${r.id} (${this.store.getRiskLevel(r).toLowerCase()})`)
      .join(', ');
  });

  constructor() {
    effect(() => {
      const cui = this.cui();
      if (cui && this.auth.hasBackendSession()) {
        untracked(() => this.v12.loadCartasFianza(cui));
      }
      const p = untracked(() => this.store.getProject(cui));
      if (!p) return;
      const existingSeg = untracked(() => this.store.seguimientos()[p.cui]);
      this.fisValue.set(p.fis ?? 0);
      this.detValue.set(existingSeg?.det || '');
      this.checkedHitos.set({});
      this.reviewedRisks.set(false);
      this.evidenceFile.set('');
      this.evidenceArchivoId.set(null);
      this.cfDraft.set({});
    });
  }

  onCfDateChange(cfId: string, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    if (!val) return;
    this.cfDraft.update((prev) => ({ ...prev, [cfId]: val }));
  }

  formatDate(iso: string | undefined | null): string {
    return formatDateShort(iso);
  }

  onFisInput(event: Event): void {
    const val = +(event.target as HTMLInputElement).value;
    this.fisValue.set(val);
  }

  onDetInput(event: Event): void {
    this.detValue.set((event.target as HTMLTextAreaElement).value);
  }

  toggleHito(hitoId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.checkedHitos.update((prev) => ({ ...prev, [hitoId]: checked }));
  }

  onReviewToggle(event: Event): void {
    this.reviewedRisks.set((event.target as HTMLInputElement).checked);
  }

  onFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;

    const validationError = this.archivoService.validateFile(file);
    if (validationError) {
      inputEl.value = '';
      this.layout.showToast(validationError, 'warning');
      return;
    }

    const numericCui = Number(this.cui());
    if (!numericCui || Number.isNaN(numericCui)) {
      inputEl.value = '';
      this.layout.showToast('CUI inválido para adjuntar evidencia', 'warning');
      return;
    }

    this.evidenceFile.set(file.name);
    this.archivoService
      .upload(file, 'SEGUIMIENTO_SEMANAL', numericCui, 'INFORME_SEMANAL')
      .subscribe((meta) => {
        if (!meta) {
          this.evidenceFile.set('');
          this.layout.showToast('No se pudo subir la evidencia al servidor', 'error');
          return;
        }
        this.evidenceArchivoId.set(meta.id);
        this.layout.showToast('Evidencia adjuntada', 'success');
      });
  }

  openNewRisk(): void {
    const p = this.project();
    if (!p) return;
    this.layout.openDrawer({
      kind: 'risk',
      key: 'n-' + p.cui,
      cui: p.cui,
      label: 'Volver al nuevo riesgo',
    });
  }

  saveSeguimiento(): void {
    const p = this.project();
    if (!p || this.saving()) return;
    if (!this.segAbierto()) {
      this.layout.showToast('El registro de este corte está cerrado: ya no se puede modificar', 'warning');
      return;
    }
    if (!this.detValue().trim()) {
      this.layout.showToast('Escribe qué pasó esta semana', 'warning');
      return;
    }
    if (p.fis != null && (Number.isNaN(this.fisValue()) || this.fisValue() < 0 || this.fisValue() > 100)) {
      this.layout.showToast('El avance físico debe estar entre 0 y 100 %', 'warning');
      return;
    }

    this.saving.set(true);
    this.v12
      .updateCartasFianza(p.cui, this.cfDraft(), p.corto)
      .pipe(
        switchMap((cfOk) =>
          cfOk
            ? this.store.saveSeguimiento({
                cui: p.cui,
                fis: p.fis != null ? this.fisValue() : null,
                det: this.detValue().trim(),
                completedHitoIds: this.checkedHitos(),
                reviewedRisks: this.reviewedRisks(),
                ev: this.evidenceFile(),
                archivoEvidenciaId: this.evidenceArchivoId(),
              })
            : of(null)
        ),
        finalize(() => this.saving.set(false))
      )
      .subscribe((saved) => {
        if (!saved) {
          this.layout.showToast('No se pudo guardar el registro semanal en el servidor', 'error');
          return;
        }
        this.layout.completeCurrentDrawer();
        this.layout.showToast(
          `Registro de ${p.corto} guardado por ${this.auth.currentUser().nombre}`,
          'success'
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
