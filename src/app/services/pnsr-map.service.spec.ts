import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import Feature from 'ol/Feature';
import Map from 'ol/Map';
import View from 'ol/View';
import { fromLonLat, getPointResolution } from 'ol/proj';
import VectorLayer from 'ol/layer/Vector';
import Circle from 'ol/style/Circle';
import { of } from 'rxjs';
import { expect, vi } from 'vitest';

import { ARCGIS_REST_SERVICES } from '../config/cartographic-services.config';
import { PERU_ADMINISTRATIVE_LAYER_IDS } from '../interfaces/controlCapasConfig';
import { ArcGISRestService } from './arcgis-rest.service';
import {
  PROJECT_SELECTION_SCALE,
  SCALE_LINE_DPI,
  ZINDEX_PROYECTOS_MONITOREO,
} from '../interfaces/mapas.config';
import { PnsrApiService } from './pnsr-api.service';
import { PnsrCoordinateService } from './pnsr-coordinate.service';
import { PnsrMapService } from './pnsr-map.service';

describe('PnsrMapService', () => {
  let service: PnsrMapService;
  let map: Map | undefined;
  let apiMock: { getMonitoreo: ReturnType<typeof vi.fn> };
  let coordinateMock: {
    convert: ReturnType<typeof vi.fn>;
    hasCoordinatePair: ReturnType<typeof vi.fn>;
    centroidFromRings: ReturnType<typeof vi.fn>;
  };
  let arcgisMock: { queryFeatures: ReturnType<typeof vi.fn> };
  let httpMock: { get: ReturnType<typeof vi.fn> };

  beforeAll(() => {
    (globalThis as any).ResizeObserver = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  });

  beforeEach(() => {
    apiMock = { getMonitoreo: vi.fn().mockResolvedValue([]) };
    coordinateMock = {
      convert: vi.fn(() => null),
      hasCoordinatePair: vi.fn(() => false),
      centroidFromRings: vi.fn(() => ({ lon: -74.8, lat: -10.7 })),
    };
    arcgisMock = { queryFeatures: vi.fn(() => of({ features: [] })) };
    httpMock = { get: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        PnsrMapService,
        { provide: HttpClient, useValue: httpMock },
        { provide: PnsrApiService, useValue: apiMock },
        { provide: PnsrCoordinateService, useValue: coordinateMock },
        { provide: ArcGISRestService, useValue: arcgisMock },
      ],
    });
    service = TestBed.inject(PnsrMapService);
    map = new Map({ view: new View({ center: [0, 0], zoom: 5 }) });
  });

  afterEach(() => {
    service.clear();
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

  it('usa el colorHex de riesgo del API para cada marcador de proyecto', () => {
    const activeMap = map!;
    service.init(activeMap);

    const projectsLayer = activeMap.getLayers().getArray().find(
      (layer): layer is VectorLayer => layer instanceof VectorLayer
        && layer.getZIndex() === ZINDEX_PROYECTOS_MONITOREO
    );
    const markerStyle = projectsLayer?.getStyleFunction()?.(
      new Feature({
        features: [new Feature({
          project: {
            project: { idProyecto: 1, riesgo: { colorHex: '#7F8FA6' } },
            lon: -75,
            lat: -12,
            corrected: false,
          },
        })],
      }),
      1,
    );
    const styles = Array.isArray(markerStyle) ? markerStyle : markerStyle ? [markerStyle] : [];
    const images = styles.map(style => style.getImage());

    expect(images).toHaveLength(3);
    expect(images[0]).toBeInstanceOf(Circle);
    expect(images[0] instanceof Circle ? images[0].getRadius() : undefined).toBe(12);
    expect(images[0] instanceof Circle ? images[0].getStroke()?.getColor() : undefined)
      .toBe('rgba(11, 106, 194, 0.8)');
    expect(images[1]).toBeInstanceOf(Circle);
    expect(images[2]).toBeInstanceOf(Circle);
    expect(images[2] instanceof Circle ? images[2].getFill()?.getColor() : undefined)
      .toBe('#7F8FA6');
  });

  it('anima los anillos de señal mientras haya proyectos y los detiene al limpiar', async () => {
    const callbacks: FrameRequestCallback[] = [];
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
      callbacks.push(callback);
      return callbacks.length;
    });
    const cancelFrame = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});
    coordinateMock.convert.mockImplementation((project) => ({
      project,
      lon: -75,
      lat: -12,
      corrected: false,
    }));
    apiMock.getMonitoreo.mockResolvedValue([
      { idProyecto: 1, riesgo: { colorHex: '#7F8FA6' } },
    ]);

    try {
      const activeMap = map!;
      service.init(activeMap);
      await service.load();

      const projectsLayer = activeMap.getLayers().getArray().find(
        (layer): layer is VectorLayer => layer instanceof VectorLayer
          && layer.getZIndex() === ZINDEX_PROYECTOS_MONITOREO
      );
      const markerStyle = projectsLayer?.getStyleFunction()?.(
        new Feature({
          features: [new Feature({ project: service.projects()[0] })],
        }),
        1,
      );
      const styles = Array.isArray(markerStyle) ? markerStyle : markerStyle ? [markerStyle] : [];
      const pulseImage = styles[0]?.getImage();
      expect(pulseImage).toBeInstanceOf(Circle);
      expect(callbacks).toHaveLength(1);

      if (pulseImage instanceof Circle) {
        const startingRadius = pulseImage.getRadius();
        callbacks[0](performance.now() + 900);
        expect(pulseImage.getRadius()).toBeGreaterThan(startingRadius);
        expect(pulseImage.getStroke()?.getColor()).not.toBe('rgba(11, 106, 194, 0.8)');
      }

      service.clear();
      expect(cancelFrame).toHaveBeenCalled();
    } finally {
      service.clear();
      vi.restoreAllMocks();
    }
  });

  it('agrupa la leyenda de proyectos por nivel de riesgo y color', () => {
    service.projects.set([
      {
        project: {
          idProyecto: 1,
          riesgo: { nivelRiesgo: 'SIN_RIESGO', colorHex: '#7F8FA6' },
        },
        lon: -75,
        lat: -12,
        corrected: false,
      },
      {
        project: {
          idProyecto: 2,
          riesgo: { nivelRiesgo: 'BAJA', colorHex: '#2E9B62' },
        },
        lon: -74,
        lat: -13,
        corrected: false,
      },
      {
        project: {
          idProyecto: 3,
          riesgo: { nivelRiesgo: 'SIN_RIESGO', colorHex: '#7F8FA6' },
        },
        lon: -73,
        lat: -14,
        corrected: false,
      },
    ]);

    expect(service.projectLegendEntries()).toEqual([
      { key: 'pnsr-risk:SIN_RIESGO:#7F8FA6', label: 'Proyectos PNSR · Sin riesgo', color: '#7F8FA6', count: 2 },
      { key: 'pnsr-risk:BAJA:#2E9B62', label: 'Proyectos PNSR · Baja', color: '#2E9B62', count: 1 },
    ]);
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
      nivelRiesgo: '',
      search: '',
    });
  });

  it('mantiene activo el indicador mientras consulta los proyectos', async () => {
    let finishRequest: ((projects: []) => void) | undefined;
    apiMock.getMonitoreo.mockReturnValue(new Promise<[]>((resolve) => {
      finishRequest = resolve;
    }));

    const loading = service.load();

    expect(service.loading()).toBe(true);
    expect(service.loadingMessage()).toBe('Consultando proyectos PNSR…');

    finishRequest?.([]);
    await loading;

    expect(service.loading()).toBe(false);
    expect(service.loadingMessage()).toBe('');
  });

  it('ubica los proyectos sin coordenadas en el centroide de su distrito', async () => {
    const project = {
      idProyecto: 49240,
      depa: 'JUNIN',
      prov: 'CHANCHAMAYO',
      dist: 'PICHANAQUI,SAN RAMON',
      ubigeo: '1203030001,1203050001',
    };
    const firstDistrictRings = [[[-74.9, -10.8], [-74.8, -10.8], [-74.8, -10.7], [-74.9, -10.7], [-74.9, -10.8]]];
    const secondDistrictRings = [[[-74.8, -10.8], [-74.7, -10.8], [-74.7, -10.7], [-74.8, -10.7], [-74.8, -10.8]]];
    apiMock.getMonitoreo.mockResolvedValue([project]);
    httpMock.get
      .mockReturnValueOnce(of({
        features: [{
          properties: { ubigeo: '120303', nombdist: 'PICHANAQUI' },
          geometry: { type: 'Polygon', coordinates: firstDistrictRings },
        }],
      }))
      .mockReturnValueOnce(of({
        features: [{
          properties: { ubigeo: '120305', nombdist: 'SAN RAMON' },
          geometry: { type: 'Polygon', coordinates: secondDistrictRings },
        }],
      }));
    arcgisMock.queryFeatures.mockReturnValue(of({
      features: [{
        attributes: { id_dist: '120303', id_prov: '1203', nom_dist: 'PICHANAQUI' },
        geometry: { rings: firstDistrictRings },
      }, {
        attributes: { id_dist: '120305', id_prov: '1203', nom_dist: 'SAN RAMON' },
        geometry: { rings: secondDistrictRings },
      }],
    }));

    await service.load();

    expect(service.projects()).toEqual([expect.objectContaining({
      project,
      lon: -74.8,
      lat: -10.7,
      locationSource: 'district-centroid',
    })]);
    expect(service.estimatedCount()).toBe(1);
    expect(service.invalidCount()).toBe(0);
    expect(arcgisMock.queryFeatures).toHaveBeenCalledWith(
      ARCGIS_REST_SERVICES.peruAdministrativeLookupMapServer,
      PERU_ADMINISTRATIVE_LAYER_IDS.districts,
      expect.objectContaining({ outSR: 4326, returnGeometry: true }),
    );
    expect(coordinateMock.centroidFromRings).toHaveBeenCalledWith([
      ...firstDistrictRings,
      ...secondDistrictRings,
    ]);
  });

  it('resuelve por provincia y nombre un UBIGEO distrital que cambió', async () => {
    const project = {
      idProyecto: 49240,
      depa: 'AYACUCHO',
      prov: 'HUANTA',
      dist: 'PUTIS',
      ubigeo: '0504140000',
    };
    const rings = [[[-74.9, -10.8], [-74.8, -10.8], [-74.8, -10.7], [-74.9, -10.7], [-74.9, -10.8]]];
    apiMock.getMonitoreo.mockResolvedValue([project]);
    httpMock.get.mockReturnValueOnce(of({
      features: [{
        properties: { ubigeo: '050413', nombdist: 'PUTIS' },
        geometry: { type: 'Polygon', coordinates: rings },
      }],
    }));
    arcgisMock.queryFeatures
      .mockReturnValueOnce(of({ features: [] }))
      .mockReturnValueOnce(of({
        features: [{
          attributes: { id_dist: '050413', id_prov: '0504', nom_dist: 'PUTIS' },
          geometry: { rings },
        }],
      }));

    await service.load();

    expect(service.projects()[0]).toEqual(expect.objectContaining({
      project,
      locationSource: 'district-centroid',
    }));
    expect(arcgisMock.queryFeatures).toHaveBeenCalledTimes(2);
    expect(arcgisMock.queryFeatures.mock.calls[1][2].where).toContain(
      "id_prov = '0504' AND UPPER(nom_dist) = 'PUTIS'"
    );
  });

  it('filtra por Codigo Unificado y por nivel de riesgo', () => {
    service.projects.set([
      { project: { idProyecto: 1, nomProyecto: 'Agua rural', codigoUnificado: 2225972, riesgo: { nivelRiesgo: 'SIN_RIESGO' } }, lon: -75, lat: -12, corrected: false },
      { project: { idProyecto: 2, nomProyecto: 'Saneamiento', codigoUnificado: 2225973, riesgo: { nivelRiesgo: 'ALTO' } }, lon: -74, lat: -13, corrected: false },
      { project: { idProyecto: 3, nomProyecto: 'Agua rural', codigoUnificado: 2225974, ccpp: 'CUCHUPAMPA,MARCOS', riesgo: { nivelRiesgo: 'SIN_RIESGO' } }, lon: -73, lat: -14, corrected: false },
    ]);

    service.setFilters({ search: '2225972' });

    expect(service.filteredProjects().map(({ project }) => project.idProyecto)).toEqual([1]);
    expect(service.visibleCount()).toBe(1);

    service.setFilters({ search: 'cuchu' });

    expect(service.filteredProjects().map(({ project }) => project.idProyecto)).toEqual([3]);

    service.setFilters({ search: 'CUCHUPAMPA,MARCOS' });

    expect(service.filteredProjects().map(({ project }) => project.idProyecto)).toEqual([3]);

    service.setFilters({ search: '', nivelRiesgo: 'sin_riesgo' });

    expect(service.filteredProjects().map(({ project }) => project.idProyecto)).toEqual([1, 3]);
    expect(service.visibleCount()).toBe(2);
    service.clear();
  });

  it('centra el mapa y alcanza una escala 1:1000 al ubicar un proyecto', () => {
    const activeMap = map!;
    service.init(activeMap);
    const centerOn = vi.spyOn(activeMap.getView(), 'centerOn');

    service.locateProject({
      project: { idProyecto: 1, nomProyecto: 'Agua rural' },
      lon: -75,
      lat: -12,
      corrected: false,
    });

    expect(centerOn).toHaveBeenCalledWith(
      fromLonLat([-75, -12]),
      expect.any(Array),
      [400, 500],
    );
    const scale = getPointResolution(
      activeMap.getView().getProjection(),
      activeMap.getView().getResolution()!,
      activeMap.getView().getCenter()!,
      'm',
    ) * (1000 / 25.4) * SCALE_LINE_DPI;
    expect(scale).toBeCloseTo(PROJECT_SELECTION_SCALE, 2);
    expect(activeMap.getOverlays().item(0).getPosition()).toBeDefined();

    service.closePopup();

    expect(activeMap.getOverlays().item(0).getPosition()).toBeUndefined();
  });

  it('cierra el popup al alejar el mapa, pero lo mantiene al acercarse', () => {
    const activeMap = map!;
    service.init(activeMap);
    service.locateProject({
      project: { idProyecto: 1, nomProyecto: 'Agua rural' },
      lon: -75,
      lat: -12,
      corrected: false,
    });

    const overlay = activeMap.getOverlays().item(0);
    const resolution = activeMap.getView().getResolution()!;
    activeMap.getView().setResolution(resolution * 0.9);
    activeMap.dispatchEvent('moveend');
    expect(overlay.getPosition()).toBeDefined();

    activeMap.getView().setResolution(resolution * 1.2);
    activeMap.dispatchEvent('moveend');
    expect(overlay.getPosition()).toBeUndefined();
  });

  it('permite minimizar y restaurar la información del proyecto', () => {
    service.init(map!);
    service.locateProject({
      project: {
        idProyecto: 1,
        nomProyecto: 'Agua rural',
        codigoUnificado: 2150534,
        subprograma: 'Saneamiento rural',
        riesgo: { nivelRiesgo: 'ALTO', colorHex: '#D43A32' },
        depa: 'Lima',
        prov: 'Huaral',
        dist: 'Aucallama',
        ccpp: 'La Laguna',
      },
      lon: -75,
      lat: -12,
      corrected: false,
    });

    const popup = map!.getOverlays().item(0).getElement()!;
    expect(map!.getOverlays().item(0).getPositioning()).toBe('center-center');
    expect(map!.getOverlays().item(0).getOffset()).toEqual([0, 0]);
    expect(popup.textContent).toContain('Codigo Unificado 2150534');
    expect(popup.textContent).toContain('Nombre del proyecto');
    expect(popup.textContent).toContain('Agua rural');
    expect(popup.textContent).toContain('Subprograma');
    expect(popup.textContent).toContain('Saneamiento rural');
    expect(popup.textContent!.indexOf('Subprograma')).toBeLessThan(popup.textContent!.indexOf('Nivel de Riesgo'));
    expect(popup.textContent).toContain('Nivel de Riesgo');
    expect(popup.textContent).toContain('ALTO');
    expect(popup.querySelector('.pnsr-popup-card')?.getAttribute('style')).toContain('--pnsr-accent: #D43A32');
    expect(popup.querySelector('.pnsr-popup-risk-dot')?.getAttribute('style')).toContain('--risk-color: #D43A32');
    expect(popup.textContent).toContain('Ubicación');
    expect(popup.textContent).toContain('Lima / Huaral / Aucallama');
    expect(popup.textContent).toContain('Centro Poblado');
    expect(popup.textContent).toContain('La Laguna');
    expect(popup.textContent).toContain('2150534');
    const carteraLink = popup.querySelector<HTMLAnchorElement>('a.pnsr-popup-cartera')!;
    expect(carteraLink.getAttribute('href')).toBe('http://192.168.74.12/seguimiento/cartera?cui=2150534');
    expect(carteraLink.getAttribute('target')).toBe('_blank');
    const minimizeButton = popup.querySelector<HTMLButtonElement>('.pnsr-popup-minimize')!;
    const card = popup.querySelector('.pnsr-popup-card')!;

    minimizeButton.click();
    expect(card.classList.contains('is-minimized')).toBe(true);
    expect(minimizeButton.getAttribute('aria-expanded')).toBe('false');
    expect(minimizeButton.getAttribute('aria-label')).toBe('Mostrar información');

    minimizeButton.click();
    expect(card.classList.contains('is-minimized')).toBe(false);
    expect(minimizeButton.getAttribute('aria-expanded')).toBe('true');
    expect(minimizeButton.getAttribute('aria-label')).toBe('Minimizar información');
  });

});
