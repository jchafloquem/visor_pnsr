import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IconComponent } from '../../icons/icon.component';
import { IconName } from '../../icons/icon-registry';

export type SspAlertTone = 'info' | 'success' | 'warning' | 'danger';

@Component({
  selector: 'app-ssp-alert-banner',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      role="alert"
      class="rounded-xl border px-4 py-3 flex items-center justify-between gap-3 flex-wrap text-xs"
      [class]="containerClass()"
    >
      <div class="flex items-start gap-2.5 min-w-0 flex-1">
        <app-icon [name]="iconName()" [size]="16" class="mt-0.5 shrink-0" />
        <div class="min-w-0 flex-1">
          @if (title()) {
            <strong class="mr-1">{{ title() }}</strong>
          }
          <ng-content />
        </div>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <ng-content select="[alert-actions]" />
        @if (dismissible()) {
          <button
            type="button"
            (click)="dismissed.emit()"
            aria-label="Cerrar aviso"
            class="btn-primario btn-texto btn-icono"
          >
            <app-icon name="close" [size]="14" />
          </button>
        }
      </div>
    </div>
  `,
})
export class SspAlertBannerComponent {
  readonly tone = input<SspAlertTone>('info');
  readonly title = input<string>('');
  readonly dismissible = input<boolean>(false);
  readonly dismissed = output<void>();

  readonly iconName = computed<IconName>(() => {
    switch (this.tone()) {
      case 'danger':
        return 'alert-triangle';
      case 'warning':
        return 'bell';
      case 'success':
        return 'check-circle';
      default:
        return 'compass';
    }
  });

  readonly containerClass = computed<string>(() => {
    switch (this.tone()) {
      case 'danger':
        return 'bg-risk-high-bg border-risk-high/35 text-risk-high-text';
      case 'warning':
        return 'bg-risk-mid-bg/70 border-risk-mid/40 text-risk-mid-text';
      case 'success':
        return 'bg-risk-low-bg border-risk-low/35 text-risk-low-text';
      default:
        return 'bg-azul-soft border-azul-institucional/25 text-azul-institucional-dark';
    }
  });
}
