import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { BOOTSTRAP_ICON_MAP, IconName } from './icon-registry';

@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex items-center justify-center shrink-0 leading-none',
  },
  templateUrl: './icon.component.html',
  styleUrl: './icon.component.css',
})
export class IconComponent {
  readonly name = input.required<IconName>();
  readonly size = input<number>(20);
  readonly ariaLabel = input<string>('');

  readonly iconClass = computed<string>(
    () => `bi ${BOOTSTRAP_ICON_MAP[this.name()] ?? BOOTSTRAP_ICON_MAP.home}`,
  );
}
