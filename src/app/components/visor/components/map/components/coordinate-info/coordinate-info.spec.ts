import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal, type WritableSignal } from '@angular/core';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';
import Map from 'ol/Map';
import View from 'ol/View';
import { fromLonLat } from 'ol/proj';

import { CoordinateInfo } from './coordinate-info';
import { MapService } from '@app/services/map.service';
import { PnsrCoordinateService } from '@app/services/pnsr-coordinate.service';

describe('CoordinateInfo', () => {
  let component: CoordinateInfo;
  let fixture: ComponentFixture<CoordinateInfo>;
  let map: Map;
  let mapSignal: WritableSignal<Map | undefined>;

  beforeAll(() => {
    (globalThis as any).ResizeObserver = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  });

  beforeEach(async () => {
    mapSignal = signal<Map | undefined>(undefined);
    await TestBed.configureTestingModule({
      imports: [CoordinateInfo],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: MapService, useValue: { map: mapSignal } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CoordinateInfo);
    component = fixture.componentInstance;
    fixture.detectChanges();

    map = new Map({ view: new View({ center: [0, 0], zoom: 5 }) });
    mapSignal.set(map);
    fixture.detectChanges();
  });

  afterEach(() => {
    map?.dispose();
    TestBed.resetTestingModule();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it.each([
    { lon: -80, lat: -5, zone: '17 M', zoneNumber: 17 },
    { lon: -75, lat: -12, zone: '18 L', zoneNumber: 18 },
    { lon: -70, lat: -15, zone: '19 L', zoneNumber: 19 },
  ])('updates displayed UTM values for map positions in zone $zone', async ({ lon, lat, zone, zoneNumber }) => {
    const coordinateService = TestBed.inject(PnsrCoordinateService);
    const expected = coordinateService.convertGeographicToUtm(lon, lat, zoneNumber, 'S');
    const formatUtm = (value: number): string =>
      new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);

    map.dispatchEvent({
      type: 'pointermove',
      coordinate: fromLonLat([lon, lat]),
    } as any);

    await fixture.whenStable();

    expect(component.zona()).toBe(zone);
    expect(component.este()).toBeCloseTo(expected!.east, 2);
    expect(component.norte()).toBeCloseTo(expected!.north, 2);
    expect(component.lon()).toBeCloseTo(lon, 6);
    expect(component.lat()).toBeCloseTo(lat, 6);
    expect(fixture.nativeElement.textContent).toContain(lat.toFixed(5));
    expect(fixture.nativeElement.textContent).toContain(lon.toFixed(5));
    expect(fixture.nativeElement.textContent).toContain(zone);
    expect(fixture.nativeElement.textContent).toContain(`${formatUtm(expected!.east)} m`);
    expect(fixture.nativeElement.textContent).toContain(`${formatUtm(expected!.north)} m`);
  });

  it('hides and restores coordinate groups with the toggle', () => {
    component.toggleCoordinates();
    fixture.detectChanges();

    expect(component.isCollapsed()).toBe(true);
    expect(fixture.nativeElement.querySelector('.geo-coords__group--gcs')).toBeNull();

    component.toggleCoordinates();
    fixture.detectChanges();

    expect(component.isCollapsed()).toBe(false);
    expect(fixture.nativeElement.querySelector('.geo-coords__group--gcs')).not.toBeNull();
  });

  it('copies the current geographic coordinates', async () => {
    const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    try {
      await component.copyCoordinates();

      expect(writeText).toHaveBeenCalledWith('-12.04594, -77.03056');
      expect(component.copyStatus()).toBe('Coordenadas copiadas.');
    } finally {
      if (clipboardDescriptor) {
        Object.defineProperty(navigator, 'clipboard', clipboardDescriptor);
      } else {
        Reflect.deleteProperty(navigator, 'clipboard');
      }
    }
  });
});
