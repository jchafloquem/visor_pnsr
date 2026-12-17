import { Injectable, signal } from '@angular/core';

export type SspDialogTone = 'primary' | 'danger';

export interface SspConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: SspDialogTone;
}

export interface SspPromptOptions extends SspConfirmOptions {
  placeholder?: string;
  initialValue?: string;
  required?: boolean;
}

export interface ActiveSspDialogState {
  mode: 'confirm' | 'prompt';
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone: SspDialogTone;
  placeholder: string;
  required: boolean;
  value: string;
  resolve: (result: string | boolean | null) => void;
}

/**
 * Servicio centralizado de diálogos flotantes (confirmación y solicitud de motivo)
 * para reemplazar window.confirm / window.prompt con un diseño institucional uniforme.
 */
@Injectable({ providedIn: 'root' })
export class SspDialogService {
  readonly activeDialog = signal<ActiveSspDialogState | null>(null);

  confirm(options: SspConfirmOptions): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      this.activeDialog.set({
        mode: 'confirm',
        title: options.title,
        message: options.message,
        confirmLabel: options.confirmLabel ?? 'Confirmar',
        cancelLabel: options.cancelLabel ?? 'Cancelar',
        tone: options.tone ?? 'primary',
        placeholder: '',
        required: false,
        value: '',
        resolve: (res) => resolve(res === true),
      });
    });
  }

  prompt(options: SspPromptOptions): Promise<string | null> {
    return new Promise<string | null>((resolve) => {
      this.activeDialog.set({
        mode: 'prompt',
        title: options.title,
        message: options.message,
        confirmLabel: options.confirmLabel ?? 'Aceptar',
        cancelLabel: options.cancelLabel ?? 'Cancelar',
        tone: options.tone ?? 'primary',
        placeholder: options.placeholder ?? 'Ingresa el motivo o sustento...',
        required: options.required ?? true,
        value: options.initialValue ?? '',
        resolve: (res) => resolve(typeof res === 'string' ? res : null),
      });
    });
  }

  updateValue(value: string): void {
    this.activeDialog.update((d) => (d ? { ...d, value } : null));
  }

  submit(): void {
    const d = this.activeDialog();
    if (!d) return;
    if (d.mode === 'prompt') {
      const trimmed = d.value.trim();
      if (d.required && !trimmed) return;
      this.activeDialog.set(null);
      d.resolve(trimmed);
    } else {
      this.activeDialog.set(null);
      d.resolve(true);
    }
  }

  cancel(): void {
    const d = this.activeDialog();
    if (!d) return;
    this.activeDialog.set(null);
    d.resolve(d.mode === 'confirm' ? false : null);
  }
}
