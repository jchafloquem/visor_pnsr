import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { LayoutStore } from '../layout/layout.store';
import { StorageService } from '../storage/storage.service';
import { sscpiHttpInterceptor } from './sscpi-http.interceptor';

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

describe('sscpiHttpInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let storage: StorageService;
  let layout: LayoutStore;

  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([sscpiHttpInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    storage = TestBed.inject(StorageService);
    layout = TestBed.inject(LayoutStore);
  });

  afterEach(() => {
    httpMock.verify();
    vi.unstubAllGlobals();
  });

  it('attaches Bearer, X-Correlation-Id, Idempotency-Key (POST) and If-Match (PUT with version)', () => {
    storage.set('access_token', 'jwt-initial');

    http.post('/api/v1/proyectos/9100101/seguimiento', { avance: 55 }).subscribe();
    const postReq = httpMock.expectOne('/api/v1/proyectos/9100101/seguimiento');
    expect(postReq.request.headers.get('Authorization')).toBe('Bearer jwt-initial');
    expect(postReq.request.headers.get('X-Correlation-Id')).toBeTruthy();
    expect(postReq.request.headers.get('Idempotency-Key')).toBeTruthy();
    postReq.flush({});

    http.put('/api/v1/riesgos/15', { version: 7 }).subscribe();
    const putReq = httpMock.expectOne('/api/v1/riesgos/15');
    expect(putReq.request.headers.get('Authorization')).toBe('Bearer jwt-initial');
    expect(putReq.request.headers.get('If-Match')).toBe('7');
    putReq.flush({});
  });

  it('translates RFC 9457 ProblemDetails errors into user toast notifications', () => {
    storage.set('access_token', 'jwt-initial');
    const toastSpy = vi.spyOn(layout, 'showToast');

    let caught = false;
    http.get('/api/v1/proyectos/9100101').subscribe({
      error: () => {
        caught = true;
      },
    });

    const req = httpMock.expectOne('/api/v1/proyectos/9100101');
    req.flush(
      {
        title: 'Conflicto de concurrencia',
        detail: 'El registro cambió mientras lo editabas.',
        status: 409,
      },
      { status: 409, statusText: 'Conflict' }
    );

    expect(caught).toBe(true);
    expect(toastSpy).toHaveBeenCalledWith('El registro cambió mientras lo editabas.');
  });

  it('refreshes expired access token on 401 and retries original request transparently', () => {
    storage.set('access_token', 'expired-token');
    storage.set('refresh_token', 'valid-refresh');
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    let result: unknown = null;
    http.get('/api/v1/alertas').subscribe((res) => {
      result = res;
    });

    const firstReq = httpMock.expectOne('/api/v1/alertas');
    expect(firstReq.request.headers.get('Authorization')).toBe('Bearer expired-token');
    firstReq.flush({ detail: 'Token expired' }, { status: 401, statusText: 'Unauthorized' });

    const apiBase = environment.sscpiApiUrl || '/api/v1';
    const refreshReq = httpMock.expectOne(`${apiBase}/auth/refresh`);
    expect(refreshReq.request.method).toBe('POST');
    expect(refreshReq.request.body).toEqual({ refreshToken: 'valid-refresh' });
    refreshReq.flush({
      accessToken: 'fresh-token',
      refreshToken: 'fresh-refresh',
    });

    const retryReq = httpMock.expectOne('/api/v1/alertas');
    expect(retryReq.request.headers.get('Authorization')).toBe('Bearer fresh-token');
    retryReq.flush({ total: 2 });

    expect(result).toEqual({ total: 2 });
    expect(storage.get<string | null>('access_token', null)).toBe('fresh-token');
    expect(storage.get<string | null>('refresh_token', null)).toBe('fresh-refresh');
    expect(navSpy).not.toHaveBeenCalled();
  });
});
