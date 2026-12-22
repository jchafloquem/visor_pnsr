import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { LayoutStore } from '../../../../core/layout/layout.store';
import { ProyectoSsp } from '../../../cartera/models/ssp.models';
import { IconComponent } from '../../icons/icon.component';

let nextPickerId = 0;
const MAX_VISIBLE_OPTIONS = 40;

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

@Component({
  selector: 'app-project-picker',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block relative w-full',
    '(document:click)': 'onDocumentClick($event)',
  },
  templateUrl: './project-picker.component.html',
  styleUrl: './project-picker.component.css',
})
export class ProjectPickerComponent {
  private readonly layout = inject(LayoutStore);
  private readonly hostEl = inject(ElementRef) as ElementRef<HTMLElement>;

  readonly projects = input.required<readonly ProyectoSsp[]>();
  readonly selectedCui = input.required<string>();
  readonly disabled = input<boolean>(false);
  readonly ariaLabel = input<string>('Seleccionar proyecto');
  readonly cuiChange = output<string>();

  readonly listboxId = `ssp-proj-pick-${++nextPickerId}`;
  readonly open = signal<boolean>(false);
  readonly query = signal<string>('');
  readonly activeIndex = signal<number>(-1);

  readonly selectedProject = computed<ProyectoSsp | null>(() => {
    const cui = this.selectedCui();
    return this.projects().find((p) => p.cui === cui) ?? null;
  });

  readonly displayValue = computed<string>(() => {
    const match = this.selectedProject();
    return match ? `${match.cui} · ${match.nombre || match.corto}` : this.selectedCui();
  });

  readonly inputValue = computed<string>(() =>
    this.open() ? this.query() : this.displayValue()
  );

  readonly matchedProjects = computed<readonly ProyectoSsp[]>(() => {
    const q = normalizeText(this.query().trim());
    const all = this.projects();
    if (!q) return all;
    return all.filter((p) => {
      const hay = normalizeText(
        `${p.cui} ${p.nombre || ''} ${p.corto || ''} ${p.dist || ''} ${p.prov || ''} ${p.dep || ''}`
      );
      return hay.includes(q);
    });
  });

  readonly visibleOptions = computed<readonly ProyectoSsp[]>(() =>
    this.matchedProjects().slice(0, MAX_VISIBLE_OPTIONS)
  );

  openDropdown(): void {
    if (this.disabled()) return;
    if (!this.open()) {
      this.query.set('');
      this.activeIndex.set(0);
      this.open.set(true);
    }
  }

  toggleDropdown(): void {
    if (this.disabled()) return;
    if (this.open()) {
      this.closeDropdown();
    } else {
      this.openDropdown();
    }
  }

  closeDropdown(): void {
    this.open.set(false);
    this.query.set('');
    this.activeIndex.set(-1);
  }

  onInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.query.set(val);
    this.activeIndex.set(0);
    if (!this.open()) {
      this.open.set(true);
    }
  }

  onClearQuery(event: MouseEvent): void {
    event.stopPropagation();
    this.query.set('');
    this.activeIndex.set(0);
    this.open.set(true);
  }

  selectProject(p: ProyectoSsp): void {
    this.closeDropdown();
    if (p.cui !== this.selectedCui()) {
      this.cuiChange.emit(p.cui);
    }
  }

  onValueChange(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const raw = inputEl.value.trim();
    if (!raw) {
      inputEl.value = this.displayValue();
      return;
    }
    const cuiMatch = raw.match(/\d{7}/)?.[0];
    const found = cuiMatch ? this.projects().find((p) => p.cui === cuiMatch) : undefined;

    if (!found) {
      this.layout.showToast('Elige un proyecto de la lista: escribe el CUI o el nombre');
      inputEl.value = this.displayValue();
      return;
    }

    inputEl.value = `${found.cui} · ${found.nombre || found.corto}`;
    this.closeDropdown();
    if (found.cui !== this.selectedCui()) {
      this.cuiChange.emit(found.cui);
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.disabled()) return;
    const opts = this.visibleOptions();

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!this.open()) {
        this.openDropdown();
        return;
      }
      if (opts.length > 0) {
        const next = (this.activeIndex() + 1) % opts.length;
        this.activeIndex.set(next);
        this.scrollOptionIntoView(opts[next].cui);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.open()) {
        this.openDropdown();
        return;
      }
      if (opts.length > 0) {
        const next = (this.activeIndex() - 1 + opts.length) % opts.length;
        this.activeIndex.set(next);
        this.scrollOptionIntoView(opts[next].cui);
      }
    } else if (event.key === 'Enter' && this.open()) {
      event.preventDefault();
      const idx = this.activeIndex();
      const target = idx >= 0 && idx < opts.length ? opts[idx] : opts[0];
      if (target) {
        this.selectProject(target);
      }
    } else if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      event.stopPropagation();
      this.closeDropdown();
    }
  }

  onDocumentClick(event: MouseEvent): void {
    if (!this.open()) return;
    const target = event.target as Node | null;
    if (target && !this.hostEl.nativeElement.contains(target)) {
      this.closeDropdown();
    }
  }

  formatLocation(p: ProyectoSsp): string {
    return [p.dist, p.prov, p.dep].filter(Boolean).join(', ');
  }

  private scrollOptionIntoView(cui: string): void {
    const optEl = this.hostEl.nativeElement.querySelector<HTMLElement>(
      `#${this.listboxId}-opt-${cui}`
    );
    optEl?.scrollIntoView({ block: 'nearest' });
  }
}
