import { TestBed } from '@angular/core/testing';
import { PnsrCoordinateService } from './pnsr-coordinate.service';

describe('PnsrCoordinateService', () => {
  let service: PnsrCoordinateService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PnsrCoordinateService);
  });

  it('convierte el proyecto 26603 de UTM zona 18 a WGS84', () => {
    const result = service.convert({
      idProyecto: 26603,
      dCoordenada1: 638141,
      dCoordenada2: 8505245,
      vCuadrante: 18,
      vTipoUbicacion: 'UTM',
    });

    expect(result).not.toBeNull();
    expect(result!.lon).toBeCloseTo(-73.7235190891, 6);
    expect(result!.lat).toBeCloseTo(-13.5177714015, 6);
  });

  it('corrige coordenadas UTM invertidas si el orden original cae fuera del Perú', () => {
    const result = service.convert({
      idProyecto: 'invertido',
      dCoordenada1: 8505245,
      dCoordenada2: 638141,
      vCuadrante: 18,
      vTipoUbicacion: 'UTM',
    });

    expect(result).not.toBeNull();
    expect(result!.corrected).toBe(true);
  });
});
