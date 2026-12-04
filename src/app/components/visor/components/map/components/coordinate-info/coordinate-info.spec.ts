import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal, type WritableSignal } from '@angular/core';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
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
    { lon: -80, lat: -5, zone: '17S', zoneNumber: 17 },
    { lon: -75, lat: -12, zone: '18S', zoneNumber: 18 },
    { lon: -70, lat: -15, zone: '19S', zoneNumber: 19 },
  ])('updates displayed UTM values for map positions in zone $zone', async ({ lon, lat, zone, zoneNumber }) => {
    const coordinateService = TestBed.inject(PnsrCoordinateService);
    const expected = coordinateService.convertGeographicToUtm(lon, lat, zoneNumber, 'S');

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
    expect(fixture.nativeElement.textContent).toContain(lat.toFixed(4));
    expect(fixture.nativeElement.textContent).toContain(lon.toFixed(4));
    expect(fixture.nativeElement.textContent).toContain(zone);
    expect(fixture.nativeElement.textContent).toContain(expected!.east.toFixed(4));
    expect(fixture.nativeElement.textContent).toContain(expected!.north.toFixed(4));
  });
});
