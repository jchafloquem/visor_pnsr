import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IconComponent } from '../../icons/icon.component';

export type SspModalSize = 'sm' | 'md' | 'lg' | 'xl';

@Component({
  selector: 'app-ssp-modal',
  standalone: true,
  imports: [CdkTrapFocus, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './ssp-modal.component.html',
})
export class SspModalComponent {
  readonly open = input<boolean>(false);
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  readonly size = input<SspModalSize>('lg');
  readonly closeOnBackdrop = input<boolean>(true);
  readonly closed = output<void>();

  readonly widthClass = computed<string>(() => {
    switch (this.size()) {
      case 'sm':
        return 'max-w-md';
      case 'md':
        return 'max-w-xl';
      case 'xl':
        return 'max-w-5xl';
      default:
        return 'max-w-3xl';
    }
  });

  onEscape(): void {
    if (this.open()) {
      this.closed.emit();
    }
  }

  onBackdropClick(): void {
    if (this.closeOnBackdrop()) {
      this.closed.emit();
    }
  }
}
