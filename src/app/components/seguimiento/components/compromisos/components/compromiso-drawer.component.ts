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
import { SspArchivoService } from '../../../core/api/ssp-archivo.service';
import { SspAuthService } from '../../../core/auth/auth.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { IconComponent } from '../../shared/icons/icon.component';
import { ProjectPickerComponent } from '../../shared/ui/project-picker/project-picker.component';
import { SspDomainStore } from '../../cartera/data-access/ssp-domain.store';
import { formatDateShort } from '../../cartera/domain/project-projection.rules';
import { CompromisoSsp, EstadoCompromiso, TipoCompromiso } from '../../cartera/models/ssp.models';

@Component({
  selector: 'app-compromiso-drawer',
  standalone: true,
  imports: [IconComponent, ProjectPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col flex-auto min-h-0 overflow-hidden' },
  templateUrl: './compromiso-drawer.component.html',
  styleUrl: './compromiso-drawer.component.css',
})
export class CompromisoDrawerComponent {
  readonly store = inject(SspDomainStore);
  readonly auth = inject(SspAuthService);
  readonly layout = inject(LayoutStore);
  private readonly archivoService = inject(SspArchivoService);

  readonly compId = input<string | undefined>(undefined);
  readonly initialCui = input<string | undefined>(undefined);

  readonly draft = signal<CompromisoSsp | null>(null);
  readonly evidenceArchivoId = signal<number | null>(null);
  readonly submitted = signal<boolean>(false);
  readonly saving = signal<boolean>(false);
  readonly previousDrawer = this.layout.previousDrawer;
  readonly estadosList: readonly EstadoCompromiso[] = ['Pendiente', 'En curso', 'Cumplido'];
  readonly tiposList: readonly TipoCompromiso[] = ['Compromiso', 'Contingencia'];

  constructor() {
    effect(() => {
      const id = this.compId();
      const cuiArg = this.initialCui();
      const me = untracked(() => this.auth.currentUser());
      this.submitted.set(false);
      this.evidenceArchivoId.set(null);

      if (id) {
        const found = untracked(() => this.store.compromisos().find((c) => c.id === id));
        if (found) {
          const cloned = JSON.parse(JSON.stringify(found)) as CompromisoSsp;
          cloned.tipo = cloned.tipo === 'Contingencia' ? 'Contingencia' : 'Compromiso';
          this.draft.set(cloned);
          return;
        }
      }

      const defaultCui = cuiArg || untracked(() => this.store.proyectos()[0]?.cui || '');
      this.draft.set({
        id: '',
        tipo: 'Compromiso',
        cui: defaultCui,
        prob: '',
        dec: '',
        resp: '',
        f: '',
        est: 'Pendiente',
        ev: '',
        por: me.id,
        fr: untracked(() => this.auth.fechaCorte()),
      });
    });
  }

  readonly authorUser = computed(() => {
    const c = this.draft();
    return this.auth.getUserById(c?.por);
  });

  readonly authorInitials = computed(() => {
    return this.auth.getInitials(this.authorUser().nombre);
  });

  readonly readOnly = computed(() => {
    const c = this.draft();
    if (!c) return true;
    const p = this.store.getProject(c.cui);
    if (!p) return true;
    const me = this.auth.currentUser();
    if (me.rol === 'lec' || me.rol === 'jefe') return true;
    return me.rol === 'reg' && !this.auth.canEditUnit(p.uo);
  });

  formatDate(iso: string | undefined | null): string {
    return formatDateShort(iso);
  }

  updateFieldFromEvent<K extends keyof CompromisoSsp>(key: K, event: Event): void {
    const val = (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
    this.updateField(key, val as CompromisoSsp[K]);
  }

  updateField<K extends keyof CompromisoSsp>(key: K, value: CompromisoSsp[K]): void {
    this.draft.update((curr) => (curr ? { ...curr, [key]: value } : curr));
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

    const entidadId = Number(this.draft()?.cui);
    if (!entidadId || Number.isNaN(entidadId)) {
      inputEl.value = '';
      this.layout.showToast('Selecciona un proyecto válido antes de adjuntar evidencia', 'warning');
      return;
    }

    this.archivoService
      .upload(file, 'COMPROMISO', entidadId, 'ACTA')
      .subscribe((meta) => {
        if (!meta) {
          this.layout.showToast('No se pudo subir la evidencia al servidor', 'error');
          return;
        }
        this.evidenceArchivoId.set(meta.id);
        this.draft.update((curr) =>
          curr ? { ...curr, ev: file.name, est: 'Cumplido' } : curr
        );
        this.layout.showToast('Evidencia adjuntada: compromiso cumplido', 'success');
      });
  }

  saveCompromiso(): void {
    const c = this.draft();
    if (!c || this.saving()) return;
    this.submitted.set(true);
    if (!c.cui) {
      this.layout.showToast('Selecciona un proyecto válido', 'warning');
      return;
    }
    if (!c.prob.trim() || !c.dec.trim() || !c.resp.trim() || !c.f) {
      this.layout.showToast('Completa problema, decisión, responsable y fecha', 'warning');
      return;
    }
    this.saving.set(true);
    this.store
      .saveCompromiso(c, this.evidenceArchivoId())
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe((saved) => {
        if (!saved) {
          this.layout.showToast('No se pudo guardar el compromiso en el servidor', 'error');
          return;
        }
        this.layout.completeCurrentDrawer();
        this.layout.showToast(`Compromiso ${saved.codigo || saved.id} guardado`, 'success');
      });
  }

  openProjectDrawer(cui: string): void {
    const p = this.store.getProject(cui);
    this.layout.openDrawer({
      kind: 'proj',
      key: cui,
      cui,
      tab: 'res',
      label: `Volver a ${p ? p.nombre : cui}`,
    });
  }

  goBack(): void {
    this.layout.goBackDrawer();
  }

  close(): void {
    this.layout.closeDrawer();
  }
}
