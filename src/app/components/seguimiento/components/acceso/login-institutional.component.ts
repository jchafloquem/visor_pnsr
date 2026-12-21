import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { SspAuthService } from '../../core/auth/auth.service';
import { LayoutStore } from '../../core/layout/layout.store';
import { IconComponent } from '../shared/icons/icon.component';
import { SspAlertBannerComponent } from '../shared/ui/alert-banner/ssp-alert-banner.component';

type AuthViewMode = 'login' | 'recover-request' | 'recover-reset';

@Component({
  selector: 'app-auth-login-institutional',
  standalone: true,
  imports: [ReactiveFormsModule, IconComponent, SspAlertBannerComponent],
  templateUrl: './login-institutional.component.html',
  styleUrl: './login-institutional.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLoginInstitutionalComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly sspAuth = inject(SspAuthService);
  private readonly layoutStore = inject(LayoutStore);

  readonly mode = signal<AuthViewMode>('login');
  readonly mostrarClave = signal(false);
  readonly mostrarNuevaClave = signal(false);
  readonly loading = signal(false);
  readonly captchaLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly infoMsg = signal<string | null>(null);

  readonly captchaId = signal<string>('');
  readonly captchaImage = signal<string>('');

  readonly loginForm = this.fb.nonNullable.group({
    correo: ['', [Validators.required, Validators.email]],
    clave: ['', [Validators.required, Validators.minLength(4)]],
    captchaCodigo: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(5)]],
  });

  readonly recoverRequestForm = this.fb.nonNullable.group({
    correo: ['', [Validators.required, Validators.email]],
    captchaCodigo: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(5)]],
  });

  readonly recoverResetForm = this.fb.nonNullable.group({
    correo: ['', [Validators.required, Validators.email]],
    codigo: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    nuevaClave: ['', [Validators.required, Validators.minLength(10)]],
    confirmarClave: ['', [Validators.required, Validators.minLength(10)]],
  });

  constructor() {
    if (this.sspAuth.isLoggedIn()) {
      this.navigateAfterAuth();
    }
  }

  ngOnInit(): void {
    if (!this.sspAuth.isLoggedIn()) {
      this.refreshCaptcha();
    }
  }

  toggleClave(): void {
    this.mostrarClave.update((v) => !v);
  }

  toggleNuevaClave(): void {
    this.mostrarNuevaClave.update((v) => !v);
  }

  refreshCaptcha(): void {
    if (this.captchaLoading()) return;
    this.captchaLoading.set(true);
    this.loginForm.controls.captchaCodigo.setValue('');
    this.recoverRequestForm.controls.captchaCodigo.setValue('');

    this.sspAuth.getCaptcha().subscribe({
      next: (res) => {
        this.captchaId.set(res.captchaId);
        this.captchaImage.set(res.imageDataUrl);
        this.captchaLoading.set(false);
      },
      error: () => {
        this.captchaLoading.set(false);
        this.captchaId.set('');
        this.captchaImage.set('');
      },
    });
  }

  switchToRecover(): void {
    this.error.set(null);
    this.infoMsg.set(null);
    const currentEmail = this.loginForm.controls.correo.value.trim();
    if (currentEmail) {
      this.recoverRequestForm.controls.correo.setValue(currentEmail);
    }
    this.mode.set('recover-request');
    this.refreshCaptcha();
  }

  switchToLogin(prefillEmail?: string): void {
    this.error.set(null);
    if (prefillEmail) {
      this.loginForm.controls.correo.setValue(prefillEmail);
    }
    this.loginForm.controls.clave.setValue('');
    this.mode.set('login');
    this.refreshCaptcha();
  }

  enviar(): void {
    if (this.loading()) return;
    this.error.set(null);
    this.infoMsg.set(null);

    if (this.loginForm.controls.correo.invalid || this.loginForm.controls.clave.invalid) {
      this.loginForm.markAllAsTouched();
      this.error.set('Ingrese un correo institucional válido y su contraseña.');
      return;
    }

    const { correo, clave, captchaCodigo } = this.loginForm.getRawValue();
    if (!this.captchaId() || captchaCodigo.trim().length !== 5) {
      this.loginForm.controls.captchaCodigo.markAsTouched();
      this.error.set('Ingrese el código de verificación (CAPTCHA) de 5 caracteres.');
      return;
    }

    this.loading.set(true);
    this.sspAuth
      .loginWithCredentials(correo.trim(), clave, this.captchaId(), captchaCodigo.trim().toUpperCase())
      .subscribe({
        next: () => {
          this.loading.set(false);
          const me = this.sspAuth.currentUser();
          this.completeLogin(me.nombre, me.rol);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(this.extractError(err, 'Credenciales inválidas o código de verificación incorrecto.'));
          this.refreshCaptcha();
        },
      });
  }

  enviarRecuperacion(): void {
    if (this.loading()) return;
    this.error.set(null);
    this.infoMsg.set(null);

    if (this.recoverRequestForm.controls.correo.invalid) {
      this.recoverRequestForm.controls.correo.markAsTouched();
      this.error.set('Ingrese un correo institucional válido.');
      return;
    }

    const { correo, captchaCodigo } = this.recoverRequestForm.getRawValue();
    if (!this.captchaId() || captchaCodigo.trim().length !== 5) {
      this.recoverRequestForm.controls.captchaCodigo.markAsTouched();
      this.error.set('Ingrese el código de verificación (CAPTCHA) de 5 caracteres.');
      return;
    }

    this.loading.set(true);
    this.sspAuth
      .solicitarRecuperacionClave(correo.trim(), this.captchaId(), captchaCodigo.trim().toUpperCase())
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          this.recoverResetForm.reset({
            correo: correo.trim(),
            codigo: '',
            nuevaClave: '',
            confirmarClave: '',
          });
          this.infoMsg.set(res.mensaje);
          this.mode.set('recover-reset');
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(this.extractError(err, 'No se pudo procesar la solicitud de recuperación.'));
          this.refreshCaptcha();
        },
      });
  }

  enviarRestablecimiento(): void {
    if (this.loading()) return;
    this.error.set(null);

    const { correo, codigo, nuevaClave, confirmarClave } = this.recoverResetForm.getRawValue();
    if (!/^\d{6}$/.test(codigo.trim())) {
      this.recoverResetForm.controls.codigo.markAsTouched();
      this.error.set('Ingrese el código numérico de 6 dígitos enviado a su correo.');
      return;
    }

    const strongPwd =
      nuevaClave.length >= 10 &&
      /[A-Z]/.test(nuevaClave) &&
      /[a-z]/.test(nuevaClave) &&
      /\d/.test(nuevaClave) &&
      /[^A-Za-z0-9]/.test(nuevaClave);
    if (!strongPwd) {
      this.recoverResetForm.controls.nuevaClave.markAsTouched();
      this.error.set('La nueva contraseña debe tener mínimo 10 caracteres, mayúscula, minúscula, número y símbolo.');
      return;
    }

    if (nuevaClave !== confirmarClave) {
      this.recoverResetForm.controls.confirmarClave.markAsTouched();
      this.error.set('Las contraseñas no coinciden.');
      return;
    }

    this.loading.set(true);
    this.sspAuth.restablecerClave(correo.trim(), codigo.trim(), nuevaClave).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.layoutStore.showToast(res.mensaje, 'success');
        this.infoMsg.set(res.mensaje);
        this.switchToLogin(correo.trim());
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(this.extractError(err, 'No se pudo restablecer la contraseña. Verifica el código ingresado.'));
      },
    });
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      if (err.error?.detail) return String(err.error.detail);
      if (err.status === 0) return 'No se pudo conectar con el servicio de autenticación SIGEPIR.';
    }
    return fallback;
  }

  private completeLogin(nombre: string, rol: string): void {
    const saludo = rol === 'dir' ? 'Dirección Ejecutiva' : nombre;
    this.layoutStore.showToast(`Bienvenido(a), ${saludo}`);
    this.navigateAfterAuth();
  }

  private navigateAfterAuth(): void {
    const returnUrl = this.resolveSafeReturnUrl();
    if (returnUrl) {
      void this.router.navigateByUrl(returnUrl);
    } else {
      void this.router.navigate(['/seguimiento/dashboard']);
    }
  }

  private resolveSafeReturnUrl(): string | null {
    const raw = this.route.snapshot.queryParamMap.get('returnUrl')?.trim();
    if (
      raw &&
      raw.startsWith('/seguimiento/') &&
      !raw.startsWith('//') &&
      !raw.startsWith('/seguimiento/acceso')
    ) {
      return raw;
    }
    return null;
  }
}
