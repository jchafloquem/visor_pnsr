import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconComponent } from '../../icons/icon.component';

const INTERNAL_OR_SSP_SOURCES = new Set([
  '',
  'SSP',
  'SSP_MVCS',
  'SSP_TIPO_8',
  'SIGEPIR',
  'SSCPI',
  'LOCAL',
  'PNSR_CAPTURA',
]);

const SOURCE_LABELS: Record<string, string> = {
  SSI_MEF: 'SSI · MEF (Invierte.pe)',
  SIAF_OGEI: 'SIAF · Vistas OGEI',
  SIGA_OGEI: 'SIGA · Vistas OGEI',
  INVIERTE_PE: 'Invierte.pe · F12-B',
  SEACE_OECE: 'SEACE · OECE',
  INFOBRAS: 'INFOBRAS · Contraloría',
  INVIERTE_PARALIZA_LEY31589: 'Invierte.pe · Ley 31589',
};

/**
 * Indicador compacto (ícono + tooltip al pasar el cursor o enfocar) de procedencia externa.
 * Regla de negocio: SOLO se muestra cuando la data NO proviene de SIGEPIR ni de SSP-MVCS.
 */
@Component({
  selector: 'app-external-source-badge',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isExternal()) {
      <span
        tabindex="0"
        role="img"
        [attr.aria-label]="tooltipText()"
        [title]="tooltipText()"
        class="group relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-azul-institucional/30 bg-azul-soft/80 text-azul-institucional-dark cursor-help align-middle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-azul-institucional"
      >
        <app-icon name="external-link" [size]="11" />
        <span
          role="tooltip"
          class="pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100 transition-opacity duration-150 absolute top-full right-0 mt-1.5 z-50 w-max max-w-60 rounded-lg bg-gris-estructura px-2.5 py-1.5 text-[11px] font-medium leading-snug text-white shadow-lg"
        >
          <span class="block font-bold">Fuente: {{ displayLabel() }}</span>
          @if (formattedDate()) {
            <span class="block text-white/80">Actualizado: {{ formattedDate() }}</span>
          }
        </span>
      </span>
    }
  `,
})
export class ExternalSourceBadgeComponent {
  readonly source = input<string | null | undefined>(null);
  readonly updatedAt = input<string | null | undefined>(null);

  readonly normalizedCode = computed(() => (this.source() ?? '').trim().toUpperCase());

  readonly isExternal = computed(() => {
    const code = this.normalizedCode();
    return code.length > 0 && !INTERNAL_OR_SSP_SOURCES.has(code);
  });

  readonly displayLabel = computed(() => {
    const code = this.normalizedCode();
    return SOURCE_LABELS[code] ?? code.replace(/_/g, ' ');
  });

  readonly formattedDate = computed(() => {
    const raw = (this.updatedAt() ?? '').trim();
    if (!raw) return '';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : raw;
  });

  readonly tooltipText = computed(() => {
    const date = this.formattedDate();
    return date
      ? `Fuente externa: ${this.displayLabel()} · Actualizado: ${date}`
      : `Fuente externa: ${this.displayLabel()}`;
  });
}
