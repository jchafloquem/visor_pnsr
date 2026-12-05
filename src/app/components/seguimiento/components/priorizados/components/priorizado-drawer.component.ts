import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { finalize } from 'rxjs';
import { CatalogosStore } from '../../../core/api/catalogos.store';
import { SspArchivoService } from '../../../core/api/ssp-archivo.service';
import { SspAuthService } from '../../../core/auth/auth.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { IconComponent } from '../../shared/icons/icon.component';
import { ProjectPickerComponent } from '../../shared/ui/project-picker/project-picker.component';
import { SspDomainStore } from '../../cartera/data-access/ssp-domain.store';
import { PriorizadoTipo } from '../../cartera/models/ssp.models';

@Component({
  selector: 'app-priorizado-drawer',
  standalone: true,
  imports: [IconComponent, ProjectPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col flex-auto min-h-0 overflow-hidden' },
  templateUrl: './priorizado-drawer.component.html',
  styleUrl: './priorizado-drawer.component.css',
})
export class PriorizadoDrawerComponent {
  readonly store = inject(SspDomainStore);
  readonly auth = inject(SspAuthService);
  readonly layout = inject(LayoutStore);
  private readonly archivoService = inject(SspArchivoService);
  private readonly catalogos = inject(CatalogosStore);

  readonly initialCui = input<string | undefined>(undefined);
  readonly modo = input<'nuevo' | 'edit' | 'out'>('nuevo');

  readonly selectedCui = signal<string>('');
  readonly tipo = signal<PriorizadoTipo>('Compromiso');
  readonly meta = signal<string>('Culminar la obra');
  readonly fm = signal<string>(this.defaultFechaMeta());
  readonly sust = signal<string>('');
  readonly mot = signal<string>('');
  readonly ev = signal<string>('');
  readonly archivoSustentoId = signal<number | null>(null);
  readonly submitted = signal<boolean>(false);
  readonly saving = signal<boolean>(false);

  private defaultFechaMeta(): string {
    const anio = (this.auth.fechaCorte() || '').slice(0, 4) || String(new Date().getFullYear());
    return `${anio}-12-31`;
  }

  readonly previousDrawer = this.layout.previousDrawer;
  get metasList(): readonly string[] {
    return this.catalogos.metasPriorizadas();
  }

  readonly nonPrioritizedProjects = computed(() =>
    this.store.proyectos().filter((p) => !p.pri)
  );

  readonly title = computed(() => {
    const m = this.modo();
    if (m === 'nuevo') return 'Incluir en la cartera priorizada';
    if (m === 'edit') return 'Cambiar la priorización';
    return 'Retirar de la cartera priorizada';
  });

  readonly projectCorto = computed(() => {
    const p = this.store.getProject(this.selectedCui());
    return p ? p.corto : this.selectedCui();
  });

  constructor() {
    effect(() => {
      const cuiArg = this.initialCui();
      const nonPri = this.nonPrioritizedProjects();
      const targetCui =
        cuiArg || (nonPri.length ? nonPri[0].cui : this.store.proyectos()[0]?.cui || '');
      const existing = this.store.priorizados()[targetCui];

      this.selectedCui.set(targetCui);
      this.tipo.set(existing ? existing.tipo : 'Compromiso');
      this.meta.set(existing ? existing.meta : 'Culminar la obra');
      this.fm.set(existing ? existing.fm : this.defaultFechaMeta());
      this.sust.set(existing ? existing.sust : '');
      this.mot.set('');
      this.ev.set('');
      this.archivoSustentoId.set(null);
      this.submitted.set(false);
    });
  }

  onTipoChange(event: Event): void {
    this.tipo.set((event.target as HTMLSelectElement).value as PriorizadoTipo);
  }

  onMetaChange(event: Event): void {
    this.meta.set((event.target as HTMLSelectElement).value);
  }

  onFmChange(event: Event): void {
    this.fm.set((event.target as HTMLInputElement).value);
  }

  onSustInput(event: Event): void {
    this.sust.set((event.target as HTMLInputElement).value);
  }

  onMotInput(event: Event): void {
    this.mot.set((event.target as HTMLTextAreaElement).value);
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

    const entidadId = Number(this.selectedCui());
    if (!entidadId || Number.isNaN(entidadId)) {
      inputEl.value = '';
      this.layout.showToast('Selecciona un proyecto válido antes de adjuntar sustento', 'warning');
      return;
    }

    this.ev.set(file.name);
    this.archivoService
      .upload(file, 'PRIORIZACION', entidadId, 'SUSTENTO_PRIORIZACION')
      .subscribe((meta) => {
        if (!meta) {
          this.ev.set('');
          this.layout.showToast('No se pudo subir el sustento al servidor', 'error');
          return;
        }
        this.archivoSustentoId.set(meta.id);
        this.layout.showToast('Sustento adjuntado', 'success');
      });
  }

  savePriorizado(): void {
    if (this.saving()) return;
    const m = this.modo();
    this.submitted.set(true);
    if (!this.selectedCui()) {
      this.layout.showToast('Selecciona un proyecto válido', 'warning');
      return;
    }
    if (m !== 'nuevo' && !this.mot().trim()) {
      this.layout.showToast('Escribe el motivo del cambio', 'warning');
      return;
    }
    if (m !== 'out' && !this.sust().trim() && !this.ev()) {
      this.layout.showToast('Indica el sustento o adjunta el documento', 'warning');
      return;
    }

    this.saving.set(true);
    this.store
      .savePriorizado({
        modo: m,
        cui: this.selectedCui(),
        tipo: this.tipo(),
        meta: this.meta(),
        fm: this.fm(),
        sust: this.sust().trim() || this.ev(),
        mot: this.mot().trim(),
        archivoSustentoId: this.archivoSustentoId(),
      })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe((ok) => {
        if (!ok) {
          this.layout.showToast('No se pudo actualizar la cartera priorizada en el servidor', 'error');
          return;
        }
        this.layout.completeCurrentDrawer();
        this.layout.showToast(
          `Cartera priorizada actualizada por ${this.auth.currentUser().nombre}`,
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
