import { TestBed } from '@angular/core/testing';
import Map from 'ol/Map';
import View from 'ol/View';
import VectorLayer from 'ol/layer/Vector';
import { expect, vi } from 'vitest';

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
        { provide: PnsrApiService, useValue: { getMonitoreo: async () => [] } },
        { provide: PnsrCoordinateService, useValue: { convert: () => null } },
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

  it('conserva el estado cargado aunque no haya proyectos válidos y lo reinicia al limpiar', async () => {
    expect(service.hasLoaded()).toBe(false);

    await service.load();

    expect(service.hasLoaded()).toBe(true);

    service.setFilters({ depa: 'Cusco' });
    service.clear();

    expect(service.hasLoaded()).toBe(false);
    expect(service.filters()).toEqual({
      depa: '',
      prov: '',
      dist: '',
      anio: '',
      nomProyecto: '',
      search: '',
    });
  });

  it('filtra proyectos por código SNIP para mostrarlos en los resultados de búsqueda', () => {
    service.projects.set([
      {
        project: { idProyecto: 1, nomProyecto: 'Agua rural', codSnip: '12345' },
        lon: -75,
        lat: -12,
        corrected: false,
      },
      {
        project: { idProyecto: 2, nomProyecto: 'Saneamiento', codSnip: '67890' },
        lon: -74,
        lat: -13,
        corrected: false,
      },
    ]);

    service.setFilters({ search: '12345' });

    expect(service.filteredProjects().map(({ project }) => project.idProyecto)).toEqual([1]);
    expect(service.visibleCount()).toBe(1);

    service.setFilters({ search: '', nomProyecto: 'agua' });

    expect(service.filteredProjects().map(({ project }) => project.idProyecto)).toEqual([1]);
    expect(service.visibleCount()).toBe(1);
    service.clear();
  });

  it('centra el mapa y conserva el nivel de zoom al ubicar un proyecto', () => {
    const activeMap = map!;
    service.init(activeMap);
    const animate = vi.spyOn(activeMap.getView(), 'animate');
    const zoomBefore = activeMap.getView().getZoom();

    service.locateProject({
      project: { idProyecto: 1, nomProyecto: 'Agua rural' },
      lon: -75,
      lat: -12,
      corrected: false,
    });

    expect(animate).toHaveBeenCalledWith(expect.objectContaining({ duration: 500 }));
    expect(animate.mock.calls[0][0]).not.toHaveProperty('zoom');
    expect(activeMap.getView().getZoom()).toBe(zoomBefore);
    expect(activeMap.getOverlays().item(0).getPosition()).toBeDefined();

    service.closePopup();

    expect(activeMap.getOverlays().item(0).getPosition()).toBeUndefined();
  });
});
