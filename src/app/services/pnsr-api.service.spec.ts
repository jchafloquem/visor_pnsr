import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PnsrApiService } from './pnsr-api.service';
import { PnsrAuthService } from './pnsr-auth.service';

describe('PnsrApiService', () => {
  let service: PnsrApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: PnsrAuthService,
          useValue: {
            ensureToken: async () => 'test-token',
            isUnauthorized: () => false,
            login: async () => undefined,
          },
        },
      ],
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

  it('muestra el detalle devuelto por el proxy en errores HTTP', async () => {
    const request = service.getMonitoreo().catch(() => undefined);
    await Promise.resolve();
    const pending = http.expectOne(() => true);
    expect(pending.request.url).toContain('/api/pnsr/pnsr/monitoreo');

    pending.flush(
      { success: false, data: [], errors: ['Configure PNSR_USUARIO y PNSR_CLAVE.'] },
      { status: 502, statusText: 'Bad Gateway' },
    );
    await request;

    expect(service.error()).toBe('Configure PNSR_USUARIO y PNSR_CLAVE.');
  });

  it('carga en páginas de 500 y conserva los registros de la última página parcial', async () => {
    const result = service.getMonitoreo();
    await Promise.resolve();

    const firstPage = http.expectOne((request) =>
      request.urlWithParams.includes('/pnsr/monitoreo?')
      && request.urlWithParams.includes('pageNumber=1')
      && request.urlWithParams.includes('pageSize=500'));
    firstPage.flush({
      success: true,
      data: Array.from({ length: 500 }, (_, index) => ({ idProyecto: index + 1 })),
    });

    await Promise.resolve();
    await Promise.resolve();

    const lastPage = http.expectOne((request) =>
      request.urlWithParams.includes('/pnsr/monitoreo?')
      && request.urlWithParams.includes('pageNumber=2')
      && request.urlWithParams.includes('pageSize=500'));
    lastPage.flush({ success: true, data: [{ idProyecto: 501 }] });

    expect(await result).toHaveLength(501);
  });
});
