import { TestBed } from '@angular/core/testing';
import proj4 from 'proj4';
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

  it('interpreta Grados Dec. como coordenadas geográficas sin consultar el cuadrante', () => {
    const result = service.convert({
      idProyecto: 32030,
      dCoordenada1: -8.2028,
      dCoordenada2: -78.4227,
      vTipoUbicacion: 'Grados Dec.',
      vCuadrante: 0,
    });

    expect(result).toEqual(expect.objectContaining({
      lon: -78.4227,
      lat: -8.2028,
      corrected: true,
    }));
  });

  it('calcula el centroide conjunto de polígonos distritales en coordenadas geográficas', () => {
    const firstDistrict = [[
      [-75.1, -12.1],
      [-75.1, -12.0],
      [-75.0, -12.0],
      [-75.0, -12.1],
      [-75.1, -12.1],
    ]];
    const secondDistrict = [[
      [-75.0, -12.1],
      [-75.0, -12.0],
      [-74.9, -12.0],
      [-74.9, -12.1],
      [-75.0, -12.1],
    ]];

    expect(service.centroidFromRings([...firstDistrict, ...secondDistrict])).toEqual({
      lon: expect.closeTo(-75, 3),
      lat: expect.closeTo(-12.05, 3),
    });
  });

  it.each([
    { zone: 17 as const, lon: -80, lat: -5 },
    { zone: 18 as const, lon: -75, lat: -12 },
    { zone: 19 as const, lon: -70, lat: -15 },
  ])('convierte coordenadas UTM de la zona $zone Sur', ({ zone, lon, lat }) => {
    const [east, north] = proj4('EPSG:4326', `EPSG:${32700 + zone}`, [lon, lat]);

    expect(service.convertUtmToGeographic(east, north, zone)).toEqual(
      expect.objectContaining({
        lon: expect.closeTo(lon, 6),
        lat: expect.closeTo(lat, 6),
      })
    );
  });

  it.each([
    { zone: 17, lon: -80, lat: -5 },
    { zone: 18, lon: -75, lat: -12 },
    { zone: 19, lon: -70, lat: -15 },
  ])('converts geographic coordinates to UTM zone $zone', ({ zone, lon, lat }) => {
    const utm = service.convertGeographicToUtm(lon, lat, zone, 'S');

    expect(utm).not.toBeNull();
    expect(service.convertUtmToGeographic(utm!.east, utm!.north, zone as 17 | 18 | 19))
      .toEqual(expect.objectContaining({
        lon: expect.closeTo(lon, 6),
        lat: expect.closeTo(lat, 6),
      }));
  });

  it('returns no UTM coordinates outside the valid latitude range', () => {
    expect(service.convertGeographicToUtm(-77, -85, 18, 'S')).toBeNull();
  });

  it('rechaza coordenadas que quedan fuera del territorio peruano', () => {
    const [east, north] = proj4('EPSG:4326', 'EPSG:32717', [-85, -5]);

    expect(service.convertUtmToGeographic(east, north, 17)).toBeNull();
  });
});
