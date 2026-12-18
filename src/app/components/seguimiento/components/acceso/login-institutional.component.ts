import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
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

@Component({
  selector: 'app-auth-login-institutional',
  standalone: true,
  imports: [ReactiveFormsModule, IconComponent, SspAlertBannerComponent],
  templateUrl: './login-institutional.component.html',
  styleUrl: './login-institutional.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLoginInstitutionalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly sspAuth = inject(SspAuthService);
  private readonly layoutStore = inject(LayoutStore);

  constructor() {
    if (this.sspAuth.isLoggedIn()) {
      this.navigateAfterAuth();
    }
  }

  readonly mostrarClave = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly loginForm = this.fb.nonNullable.group({
    correo: ['', [Validators.required, Validators.email]],
    clave: ['', [Validators.required, Validators.minLength(4)]],
  });

  toggleClave(): void {
    this.mostrarClave.update((v) => !v);
  }

  enviar(): void {
    if (this.loading()) return;
    this.error.set(null);
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      this.error.set('Ingrese un correo institucional válido y su contraseña.');
      return;
    }

    const { correo, clave } = this.loginForm.getRawValue();
    this.loading.set(true);

    this.sspAuth.loginWithCredentials(correo, clave).subscribe({
      next: () => {
        this.loading.set(false);
        const me = this.sspAuth.currentUser();
        this.completeLogin(me.nombre, me.rol);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const detail =
          err instanceof HttpErrorResponse && err.error?.detail
            ? String(err.error.detail)
            : err instanceof HttpErrorResponse && err.status === 0
              ? 'No se pudo conectar con el servicio de autenticación SSCPI.'
              : 'Credenciales inválidas o error de autenticación.';
        this.error.set(detail);
      },
    });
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
