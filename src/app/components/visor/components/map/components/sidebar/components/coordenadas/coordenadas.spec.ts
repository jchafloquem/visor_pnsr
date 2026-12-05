import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { fromLonLat } from 'ol/proj';
import proj4 from 'proj4';
import { vi } from 'vitest';

import { UbicacionCoordenadas } from './coordenadas';

describe('UbicacionCoordenadas', () => {
  let component: UbicacionCoordenadas;
  let fixture: ComponentFixture<UbicacionCoordenadas>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UbicacionCoordenadas],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(UbicacionCoordenadas);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('allows valid geographic coordinates outside the former district coverage', () => {
    component.latitud = -15;
    component.longitud = -70;
    const navigate = vi.spyOn(component, 'irACoordenada');

    component.buscarPorCoordGeograficas();

    expect(navigate).toHaveBeenCalledOnce();
    expect(component.errorMensaje).toBeNull();
  });

  it.each([
    { zone: 17 as const, lon: -80, lat: -5 },
    { zone: 18 as const, lon: -75, lat: -12 },
    { zone: 19 as const, lon: -70, lat: -15 },
  ])('locates UTM coordinates in zone $zone South', ({ zone, lon, lat }) => {
    const [east, north] = proj4('EPSG:4326', `EPSG:${32700 + zone}`, [lon, lat]);
    component.coordSystem = 'UTM';
    component.utmZone = zone;
    component.este = east;
    component.norte = north;
    const navigate = vi.spyOn(component, 'irACoordenada');

    component.validarCoordenada();

    expect(navigate).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(fromLonLat([lon, lat]));
    expect(component.errorMensaje).toBeNull();
  });

  it('reports an error when UTM coordinates are outside Peru', () => {
    const [east, north] = proj4('EPSG:4326', 'EPSG:32717', [-85, -5]);
    component.coordSystem = 'UTM';
    component.utmZone = 17;
    component.este = east;
    component.norte = north;
    const navigate = vi.spyOn(component, 'irACoordenada');

    component.validarCoordenada();

    expect(navigate).not.toHaveBeenCalled();
    expect(component.errorMensaje).toContain('zona UTM 17S');
  });
});
