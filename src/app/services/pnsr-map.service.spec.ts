import { TestBed } from '@angular/core/testing';
import Map from 'ol/Map';
import View from 'ol/View';
import VectorLayer from 'ol/layer/Vector';

import { ZINDEX_PROYECTOS_MONITOREO } from '../interfaces/mapas.config';
import { PnsrApiService } from './pnsr-api.service';
import { PnsrCoordinateService } from './pnsr-coordinate.service';
import { PnsrMapService } from './pnsr-map.service';

describe('PnsrMapService', () => {
  let service: PnsrMapService;
  let map: Map | undefined;

  beforeAll(() => {
    (globalThis as any).ResizeObserver = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        PnsrMapService,
        { provide: PnsrApiService, useValue: {} },
        { provide: PnsrCoordinateService, useValue: {} },
      ],
    });
    service = TestBed.inject(PnsrMapService);
    map = new Map({ view: new View({ center: [0, 0], zoom: 5 }) });
  });

  afterEach(() => {
    map?.dispose();
    TestBed.resetTestingModule();
  });

  it('mantiene los proyectos del API sobre las demás capas del mapa', () => {
    const activeMap = map!;
    const naturalRegionsLayer = new VectorLayer({ zIndex: 41 });
    activeMap.addLayer(naturalRegionsLayer);

    service.init(activeMap);

    const projectsLayer = activeMap.getLayers().getArray().find(
      (layer): layer is VectorLayer => layer instanceof VectorLayer && layer !== naturalRegionsLayer
    );
    expect(projectsLayer?.getZIndex()).toBe(ZINDEX_PROYECTOS_MONITOREO);
    expect(projectsLayer?.getZIndex()).toBeGreaterThan(naturalRegionsLayer.getZIndex() ?? 0);
  });
});
