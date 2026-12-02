import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PnsrAuthService } from './pnsr-auth.service';

describe('PnsrAuthService', () => {
  let service: PnsrAuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PnsrAuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('solicita autenticación al proxy sin enviar credenciales desde el cliente', async () => {
    const login = service.login('test-user', 'test-password');
    await Promise.resolve();

    const request = http.expectOne('/api/pnsr/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ usuario: 'test-user', clave: 'test-password' });
    request.flush({
      success: true,
      data: { token: 'token-ssp', expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString() },
    });
    await login;

    expect(service.token()).toBe('token-ssp');
    expect(await service.ensureToken()).toBe('token-ssp');
  });

  it('reautentica antes del vencimiento para que el proxy use sus credenciales', async () => {
    const firstLogin = service.login('test-user', 'test-password');
    await Promise.resolve();
    http.expectOne('/api/pnsr/auth/login').flush({
      success: true,
      data: { token: 'token-inicial', expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString() },
    });
    await firstLogin;

    service.expiresAt.set(new Date(Date.now() + 30_000).toISOString());
    const refresh = service.ensureToken();
    await Promise.resolve();
    const refreshRequest = http.expectOne('/api/pnsr/auth/login');
    expect(refreshRequest.request.body).toEqual({ usuario: 'test-user', clave: 'test-password' });
    refreshRequest.flush({
      success: true,
      data: { token: 'token-renovado', expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString() },
    });

    expect(await refresh).toBe('token-renovado');
  });

  it('explica cómo diagnosticar un HTTP 502 sin respuesta JSON del proxy', async () => {
    const login = service.login('test-user', 'test-password').catch(() => undefined);
    await Promise.resolve();

    http.expectOne('/api/pnsr/auth/login').flush('<html>Bad Gateway</html>', {
      status: 502,
      statusText: 'Bad Gateway',
    });
    await login;

    expect(service.error()).toContain('HTTP 502:');
    expect(service.error()).toContain('PNSR_API_BASE_URL');
    expect(service.error()).toContain('npm run start:pnsr-proxy');
  });

  it('limpia token y credenciales en memoria al cerrar sesión', async () => {
    const login = service.login('test-user', 'test-password');
    await Promise.resolve();
    http.expectOne('/api/pnsr/auth/login').flush({
      success: true,
      data: { token: 'token-ssp', expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString() },
    });
    await login;

    service.logout();

    expect(service.token()).toBeNull();
    await expect(service.ensureToken()).rejects.toThrow('Ingrese su usuario y contraseña SSP');
  });
});
