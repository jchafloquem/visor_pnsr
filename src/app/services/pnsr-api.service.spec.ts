import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PnsrApiService } from './pnsr-api.service';

describe('PnsrApiService', () => {
  let service: PnsrApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PnsrApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('muestra el detalle del proxy en errores HTTP', async () => {
    const result = service.getMonitoreo().catch(() => undefined);
    await Promise.resolve();

    const request = http.expectOne('/api/pnsr/pnsr/monitoreo?tipo=1');
    request.flush(
      { success: false, data: [], errors: ['API no disponible.'] },
      { status: 502, statusText: 'Bad Gateway' },
    );
    await result;

    expect(service.error()).toBe('API no disponible.');
  });

  it('carga todos los proyectos sin autenticación ni paginación en una sola petición', async () => {
    const result = service.getMonitoreo();
    await Promise.resolve();

    const request = http.expectOne('/api/pnsr/pnsr/monitoreo?tipo=1');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({
      success: true,
      data: Array.from({ length: 501 }, (_, index) => ({ idProyecto: index + 1 })),
    });

    expect(await result).toHaveLength(501);
  });
});
