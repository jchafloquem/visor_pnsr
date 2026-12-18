import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SspDialogService } from '../../../../core/layout/ssp-dialog.service';
import { IconComponent } from '../../icons/icon.component';

@Component({
  selector: 'app-ssp-confirm-dialog',
  standalone: true,
  imports: [CdkTrapFocus, FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './ssp-confirm-dialog.component.html',
})
export class SspConfirmDialogComponent {
  readonly dialog = inject(SspDialogService);

  onEscape(): void {
    if (this.dialog.activeDialog()) {
      this.dialog.cancel();
    }
  }
}
