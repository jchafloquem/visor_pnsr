import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { AuthLoginInstitutionalComponent } from './login-institutional.component';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
}

describe('AuthLoginInstitutionalComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    httpMock?.verify();
    vi.unstubAllGlobals();
  });

  it('validates invalid credentials and authenticates via POST /api/v1/auth/login', () => {
    TestBed.configureTestingModule({
      imports: [AuthLoginInstitutionalComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });

    httpMock = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(AuthLoginInstitutionalComponent);
    fixture.detectChanges();

    const apiBase = environment.sscpiApiUrl || '/api/v1';
    const capReq = httpMock.expectOne(`${apiBase}/auth/captcha`);
    expect(capReq.request.method).toBe('GET');
    capReq.flush({
      captchaId: 'cap-123',
      imageDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      expiresInSeconds: 180,
    });

    const comp = fixture.componentInstance;
    comp.enviar();
    expect(comp.error()).toContain('correo institucional válido');

    comp.loginForm.setValue({
      correo: 'cmendoza@vivienda.gob.pe',
      clave: 'PasswordSegura2026!',
      captchaCodigo: 'AB34K',
    });
    comp.enviar();

    const req = httpMock.expectOne(`${apiBase}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.captchaId).toBe('cap-123');
    expect(req.request.body.captchaCodigo).toBe('AB34K');
    req.flush({
      accessToken: 'jwt-test',
      refreshToken: 'ref-test',
      expiraEn: '2026-12-31T00:00:00Z',
      perfil: {
        usuario: {
          id: 1,
          correo: 'cmendoza@vivienda.gob.pe',
          nombre: 'Carla Mendoza',
          cargo: 'Coordinadora UPP',
          area: 'UPP',
          sub: 'Planeamiento',
          rol: 'upp',
          valida: true,
        },
        roles: ['UPP'],
        permisos: ['proyectos.ver'],
        alcanceUnidades: [],
        menu: [],
        fechaCorte: '2026-11-25',
      },
    });

    expect(comp.error()).toBeNull();
    expect(comp.sspAuth.isLoggedIn()).toBe(true);
    expect(comp.sspAuth.currentUser().nombre).toBe('Carla Mendoza');
    expect(navSpy).toHaveBeenCalledWith(['/seguimiento/dashboard']);
    expect(TestBed.inject(HttpClient)).toBeTruthy();
  });
});
