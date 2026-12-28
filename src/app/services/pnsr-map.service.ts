import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, NgZone, computed, inject, signal } from '@angular/core';
import { extend, getWidth } from 'ol/extent';
import type { FeatureLike } from 'ol/Feature';
import EsriJSON from 'ol/format/EsriJSON';
import { getPointResolution } from 'ol/proj';
import MultiPolygon from 'ol/geom/MultiPolygon';
import Polygon from 'ol/geom/Polygon';
import { firstValueFrom } from 'rxjs';
import * as OpenLayers from '@app/modules/openlayers.module';
import { ARCGIS_REST_SERVICES, GEOSERVER_WMS_SERVICES } from '../config/cartographic-services.config';
import { PERU_ADMINISTRATIVE_LAYER_IDS } from '../interfaces/controlCapasConfig';
import { ArcGISRestService, type ArcGISFeatureSet } from './arcgis-rest.service';
import { PnsrApiService } from './pnsr-api.service';
import { PnsrCoordinateService } from './pnsr-coordinate.service';
import type { PnsrPositionedProject, PnsrProject } from './pnsr.models';
import {
  PROJECT_SELECTION_SCALE,
  SCALE_LINE_DPI,
  ZINDEX_PROYECTOS_MONITOREO,
} from '../interfaces/mapas.config';

type DistrictAttributes = Record<string, unknown> & {
  id_dist?: string | number;
  id_prov?: string | number;
  nom_dist?: string;
};

type DistrictFeature = NonNullable<ArcGISFeatureSet<DistrictAttributes>['features']>[number];

type DistrictAlias = {
  provinceCode: string;
  name: string;
};

type WmsDistrictFeature = {
  properties?: {
    ubigeo?: string | number;
    nombdist?: string;
  };
  geometry?:
    | { type: 'Polygon'; coordinates: number[][][] }
    | { type: 'MultiPolygon'; coordinates: number[][][][] };
};

type WmsDistrictFeatureCollection = {
  features?: WmsDistrictFeature[];
};

export interface PnsrFilters {
  depa: string;
  prov: string;
  dist: string;
  anio: string;
  nivelRiesgo: string;
  search: string;
}

const PROJECT_SIGNAL_DURATION = 1800;
const PROJECT_SIGNAL_FRAME_INTERVAL = 50;
const CARTERA_BASE_URL = 'http://192.168.74.12/seguimiento/cartera';
const POPUP_TAIL_HEIGHT = 8;
const PROJECT_MARKER_RADIUS = 12;
const FALLBACK_POPUP_HEIGHT = 360;
const POPUP_ZOOM_OUT_TOLERANCE = 1.01;

@Injectable({ providedIn: 'root' })
export class PnsrMapService {
  private readonly http = inject(HttpClient);
  private readonly zone = inject(NgZone);
  private readonly api = inject(PnsrApiService);
  private readonly coordinate = inject(PnsrCoordinateService);
  private readonly arcgis = inject(ArcGISRestService);
  private readonly esriJson = new EsriJSON();
  private readonly districtWmsRings = new Map<string, number[][][]>();
  private map: OpenLayers.OlMap | null = null;
  private vectorSource = new OpenLayers.VectorSource();
  private clusterSource: OpenLayers.Cluster | null = null;
  private readonly projectStylesByColor = new Map<string, OpenLayers.Style[]>();
  private readonly projectSignalStroke = new OpenLayers.Stroke({
    color: 'rgba(11, 106, 194, 0.8)',
    width: 2,
  });
  private readonly projectSignalCircle = new OpenLayers.Circle({
    radius: 12,
    stroke: this.projectSignalStroke,
  });
  private readonly projectSignalStyle = new OpenLayers.Style({ image: this.projectSignalCircle });
  private projectLayer: OpenLayers.VectorLayer | null = null;
  private projectSignalFrame: number | undefined;
  private projectSignalStartedAt = 0;
  private projectSignalLastRender = 0;
  private popup: OpenLayers.Overlay | null = null;
  private popupElement: HTMLDivElement | null = null;
  private popupProjectCoordinate: number[] | null = null;
  private popupResolution: number | null = null;
  private readonly featuresByProject = new Map<PnsrPositionedProject, OpenLayers.Feature>();
  private filterUpdateTimer: ReturnType<typeof setTimeout> | null = null;

  readonly projects = signal<PnsrPositionedProject[]>([]);
  readonly hasLoaded = signal(false);
  readonly loading = signal(false);
  readonly loadingMessage = signal('');
  readonly invalidCount = signal(0);
  readonly estimatedCount = signal(0);
  readonly geocodingError = signal<string | null>(null);
  readonly filters = signal<PnsrFilters>({
    depa: '',
    prov: '',
    dist: '',
    anio: '',
    nivelRiesgo: '',
    search: '',
  });
  readonly filteredProjects = computed(() => {
    const filters = this.filters();
    const search = filters.search.trim().toLowerCase();
    const depa = filters.depa.toLowerCase();
    const prov = filters.prov.toLowerCase();
    const dist = filters.dist.toLowerCase();
    const nivelRiesgo = filters.nivelRiesgo.trim().toLocaleLowerCase('es');
    return this.projects().filter(({ project }) => {
      const matchesDepa = !depa || String(project.depa ?? '').toLowerCase() === depa;
      const matchesProv = !prov || String(project.prov ?? '').toLowerCase() === prov;
      const matchesDist = !dist || String(project.dist ?? '').toLowerCase() === dist;
      const matchesAnio = !filters.anio || String(project.anio ?? '') === filters.anio;
      const matchesRiskLevel = !nivelRiesgo
        || String(project.riesgo?.nivelRiesgo ?? '').trim().toLocaleLowerCase('es') === nivelRiesgo;
      const haystack = `${project.nomProyecto ?? ''} ${project.codigoUnificado ?? ''} ${project.ccpp ?? ''}`.toLowerCase();
      return matchesDepa && matchesProv && matchesDist && matchesAnio && matchesRiskLevel
        && (!search || haystack.includes(search));
    });
  });
  readonly visibleCount = computed(() => this.filteredProjects().length);
  readonly projectLegendEntries = computed(() => {
    const entries = new Map<string, { key: string; label: string; color: string; count: number }>();
    for (const { project } of this.filteredProjects()) {
      const riskLevel = project.riesgo?.nivelRiesgo?.trim() || 'SIN_CLASIFICAR';
      const normalizedLevel = riskLevel.toLocaleUpperCase('es');
      const labelLevel = normalizedLevel
        .replaceAll('_', ' ')
        .toLocaleLowerCase('es');
      const label = labelLevel.charAt(0).toLocaleUpperCase('es') + labelLevel.slice(1);
      const color = this.getProjectColor(project);
      const key = `pnsr-risk:${normalizedLevel}:${color}`;
      const entry = entries.get(key);
      if (entry) {
        entry.count++;
      } else {
        entries.set(key, { key, label: `Proyectos PNSR · ${label}`, color, count: 1 });
      }
    }
    return Array.from(entries.values());
  });

  getProjectColor(project: PnsrProject): string {
    const colorHex = project.riesgo?.colorHex;
    if (typeof colorHex === 'string' && /^#[\da-f]{6}$/i.test(colorHex)) return colorHex;

    const ambit = String(project.ambito ?? '').toLowerCase();
    return ambit.includes('urb') ? '#f59e0b' : ambit.includes('rural') ? '#22a06b' : '#48ade5';
  }

  init(map: OpenLayers.OlMap): void {
    this.map = map;
    this.clusterSource = new OpenLayers.Cluster({
      distance: 40,
      source: this.vectorSource,
    });
    const layer = new OpenLayers.VectorLayer({
      source: this.clusterSource,
      zIndex: ZINDEX_PROYECTOS_MONITOREO,
      style: (feature) => this.clusterStyle(feature),
    });
    this.projectLayer = layer;
    map.addLayer(layer);

    this.popupElement = document.createElement('div');
    this.popupElement.className = 'pnsr-popup';
    this.popup = new OpenLayers.Overlay({
      element: this.popupElement,
      positioning: 'center-center',
      stopEvent: true,
      offset: [0, 0],
    });
    map.addOverlay(this.popup);

    map.on('moveend', () => this.closePopupWhenZoomingOut());
    map.on('singleclick', (event) => {
      if (!this.map) return;
      const hit = this.map.forEachFeatureAtPixel(event.pixel, (feature) => feature);
      if (!hit) {
        this.closePopup();
        return;
      }
      const clustered = hit.get('features') as OpenLayers.Feature[] | undefined;
      if (!clustered || clustered.length === 1) {
        const positioned = clustered?.[0]?.get('project') as PnsrPositionedProject | undefined;
        if (positioned) this.locateProject(positioned);
      } else if (clustered.length > 1) {
        const extent = clustered.reduce((current, feature) => {
          const geometry = feature.getGeometry();
          return geometry ? extend(current, geometry.getExtent()) : current;
        }, [Infinity, Infinity, -Infinity, -Infinity]);
        this.map.getView().fit(extent, { duration: 500, padding: [80, 80, 80, 80], maxZoom: 14 });
      }
    });
  }

  async load(): Promise<void> {
    if (this.loading()) return;

    this.loading.set(true);
    this.loadingMessage.set('Consultando proyectos PNSR…');
    try {
      const raw = await this.api.getMonitoreo(1);
      this.cancelScheduledFilterApplication();
      this.geocodingError.set(null);
      this.estimatedCount.set(0);

      const projectsWithoutCoordinates = raw.filter((project) =>
        !this.coordinate.convert(project) && !this.coordinate.hasCoordinatePair(project)
      );
      let districtCentroids = new Map<PnsrProject, { lon: number; lat: number }>();
      if (projectsWithoutCoordinates.length) {
        this.loadingMessage.set(
          `Consultando centroides distritales para ${projectsWithoutCoordinates.length} proyectos…`
        );
        try {
          const resolution = await this.resolveDistrictCentroids(projectsWithoutCoordinates);
          districtCentroids = resolution.centroids;
          if (resolution.unavailableDistrictCount > 0) {
            this.geocodingError.set(
              `${resolution.unavailableDistrictCount} polígonos distritales no se pudieron consultar o validar en el WMS.`
            );
          }
        } catch (error) {
          const details = error instanceof Error ? ` ${error.message}` : '';
          this.geocodingError.set(`No se pudieron resolver los polígonos distritales.${details}`);
        }
      }

      this.loadingMessage.set('Actualizando mapa…');
      const positioned: PnsrPositionedProject[] = [];
      let invalid = 0;
      let estimated = 0;
      for (const project of raw) {
        const converted = this.coordinate.convert(project);
        if (converted) {
          positioned.push(converted);
          continue;
        }

        const centroid = districtCentroids.get(project);
        if (centroid) {
          positioned.push({
            project,
            ...centroid,
            corrected: false,
            locationSource: 'district-centroid',
          });
          estimated++;
        } else {
          invalid++;
        }
      }
      this.projects.set(positioned);
      this.invalidCount.set(invalid);
      this.estimatedCount.set(estimated);
      if (invalid > 0 && projectsWithoutCoordinates.length && !this.geocodingError()) {
        this.geocodingError.set(
          `${invalid} registros no pudieron asociarse a un polígono distrital y permanecen sin ubicar.`
        );
      }
      this.featuresByProject.clear();
      this.applyFilters();
      this.hasLoaded.set(true);
    } finally {
      this.loading.set(false);
      this.loadingMessage.set('');
    }
  }

  setFilters(next: Partial<PnsrFilters>): void {
    this.filters.update((filters) => ({ ...filters, ...next }));
    this.scheduleFilterApplication();
  }

  closePopup(): void {
    this.popup?.setPosition(undefined);
    this.popupProjectCoordinate = null;
    this.popupResolution = null;
  }

  locateProject(positioned: PnsrPositionedProject): void {
    if (!this.map) return;

    this.cancelScheduledFilterApplication();
    this.applyFilters(false);
    const coordinate = OpenLayers.fromLonLat([positioned.lon, positioned.lat]);
    const view = this.map.getView();
    const groundResolution = PROJECT_SELECTION_SCALE / ((1000 / 25.4) * SCALE_LINE_DPI);
    const projectionResolutionPerUnit = getPointResolution(
      view.getProjection(),
      1,
      coordinate,
      'm',
    );
    const resolution = groundResolution / projectionResolutionPerUnit;
    view.setResolution(resolution);
    this.popupResolution = view.getResolution() ?? resolution;
    this.popupProjectCoordinate = coordinate;
    this.openPopup(positioned, view.getCenter() ?? coordinate);
    this.positionPopupForProject();
  }

  private closePopupWhenZoomingOut(): void {
    if (!this.popup || this.popupResolution === null) return;
    const currentResolution = this.map?.getView().getResolution();
    if (currentResolution && currentResolution > this.popupResolution * POPUP_ZOOM_OUT_TOLERANCE) {
      this.closePopup();
    }
  }

  clear(): void {
    this.cancelScheduledFilterApplication();
    this.vectorSource.clear();
    this.stopProjectSignalAnimation();
    this.featuresByProject.clear();
    this.projects.set([]);
    this.hasLoaded.set(false);
    this.invalidCount.set(0);
    this.estimatedCount.set(0);
    this.geocodingError.set(null);
    this.filters.set({ depa: '', prov: '', dist: '', anio: '', nivelRiesgo: '', search: '' });
    this.closePopup();
  }

  private scheduleFilterApplication(): void {
    this.cancelScheduledFilterApplication();
    this.filterUpdateTimer = setTimeout(() => {
      this.filterUpdateTimer = null;
      this.applyFilters();
    }, 250);
  }

  private cancelScheduledFilterApplication(): void {
    if (this.filterUpdateTimer === null) return;
    clearTimeout(this.filterUpdateTimer);
    this.filterUpdateTimer = null;
  }

  private applyFilters(fitMap = true): void {
    const filtered = this.filteredProjects();

    this.vectorSource.clear();
    if (filtered.length) this.vectorSource.addFeatures(filtered.map((project) => this.getFeature(project)));
    if (filtered.length) this.startProjectSignalAnimation();
    else this.stopProjectSignalAnimation();
    if (fitMap && filtered.length > 0 && this.map) {
      const extent = this.vectorSource.getExtent();
      if (extent && !OpenLayers.isEmpty(extent) && extent.every(Number.isFinite) && getWidth(extent) > 0) {
        this.map.getView().fit(extent, { duration: 500, padding: [80, 80, 80, 80], maxZoom: 12 });
      }
    }
  }

  private getFeature(positioned: PnsrPositionedProject): OpenLayers.Feature {
    let feature = this.featuresByProject.get(positioned);
    if (!feature) {
      feature = new OpenLayers.Feature({
        geometry: new OpenLayers.Point(OpenLayers.fromLonLat([positioned.lon, positioned.lat])),
        project: positioned,
      });
      this.featuresByProject.set(positioned, feature);
    }
    return feature;
  }

  private openPopup(positioned: PnsrPositionedProject, coordinate: number[]): void {
    if (!this.popupElement || !this.popup) return;
    const p = positioned.project;
    const name = this.escape(String(p.nomProyecto ?? 'Proyecto sin nombre'));
    const codigoUnificado = String(p.codigoUnificado ?? '').trim();
    const riskLevel = String(p.riesgo?.nivelRiesgo ?? 'No disponible');
    const riskColor = this.getProjectColor(p);
    const carteraUrl = codigoUnificado
      ? `${CARTERA_BASE_URL}?cui=${encodeURIComponent(codigoUnificado)}`
      : '';
    const carteraAction = carteraUrl
      ? `<div class="pnsr-popup-actions"><a class="pnsr-popup-cartera" href="${this.escape(carteraUrl)}" target="_blank" rel="noopener noreferrer">Ver en Seguimiento</a></div>`
      : '';
    const locationSource = positioned.locationSource === 'district-centroid'
      ? '<dt>Georreferenciación</dt><dd>Centroide distrital (referencial)</dd>'
      : '';
    this.popupElement.style.setProperty('--pnsr-accent', riskColor);
    this.popupElement.innerHTML = `
      <div class="pnsr-popup-card" style="--pnsr-accent: ${riskColor}">
        <button type="button" class="pnsr-popup-close" aria-label="Cerrar">×</button>
        <button type="button" class="pnsr-popup-minimize" aria-label="Minimizar información" aria-expanded="true">−</button>
        <strong>Codigo Unificado ${this.escape(codigoUnificado || 'No disponible')}</strong>
        <dl>
          <dt>Nombre del proyecto</dt><dd>${name}</dd>
          <dt>Subprograma</dt><dd>${this.escape(String(p.subprograma ?? 'No disponible'))}</dd>
          <dt>Nivel de Riesgo</dt><dd><span class="pnsr-popup-risk"><span class="pnsr-popup-risk-dot" style="--risk-color: ${riskColor}"></span>${this.escape(riskLevel)}</span></dd>
          <dt>Unidad ejecutora</dt><dd>${this.escape(String(p.unidadEjecutora ?? 'No disponible'))}</dd>
          <dt>Ubicación</dt><dd>${this.escape([p.depa, p.prov, p.dist].filter(Boolean).join(' / ') || 'No disponible')}</dd>
          <dt>Centro Poblado</dt><dd>${this.escape(String(p.ccpp ?? 'No disponible'))}</dd>
          <dt>Año</dt><dd>${this.escape(String(p.anio ?? 'No disponible'))}</dd>
          <dt>Población SNIP</dt><dd>${this.escape(String(p.poblacionSnip ?? 'No disponible'))}</dd>
          <dt>Tipo / ámbito</dt><dd>${this.escape([p.tipoProyecto, p.ambito].filter(Boolean).join(' / ') || 'No disponible')}</dd>
          ${locationSource}
        </dl>
        ${carteraAction}
      </div>`;
    this.popupElement.querySelector('.pnsr-popup-close')?.addEventListener('click', () => this.closePopup(), { once: true });
    const minimizeButton = this.popupElement.querySelector<HTMLButtonElement>('.pnsr-popup-minimize');
    minimizeButton?.addEventListener('click', () => {
      const minimized = this.popupElement?.querySelector('.pnsr-popup-card')?.classList.toggle('is-minimized') ?? false;
      minimizeButton.setAttribute('aria-expanded', String(!minimized));
      minimizeButton.setAttribute('aria-label', minimized ? 'Mostrar información' : 'Minimizar información');
      minimizeButton.textContent = minimized ? '+' : '−';
      this.positionPopupForProject();
    });
    this.popup.setPosition(coordinate);
  }

  private positionPopupForProject(): void {
    if (!this.map || !this.popup || !this.popupProjectCoordinate) return;
    const measuredSize = this.map.getSize();
    const mapSize: [number, number] = measuredSize
      && measuredSize[0] > 0
      && measuredSize[1] > 0
      ? [measuredSize[0], measuredSize[1]]
      : [800, 600];
    const screenCenter: [number, number] = [mapSize[0] / 2, mapSize[1] / 2];
    const cardHeight = this.popupElement?.querySelector<HTMLElement>('.pnsr-popup-card')?.offsetHeight
      || Math.min(FALLBACK_POPUP_HEIGHT, mapSize[1] * 0.72);
    const projectPixelY = Math.min(
      mapSize[1] - PROJECT_MARKER_RADIUS,
      screenCenter[1] + cardHeight / 2 + POPUP_TAIL_HEIGHT + PROJECT_MARKER_RADIUS,
    );

    const view = this.map.getView();
    view.centerOn(this.popupProjectCoordinate, mapSize, [screenCenter[0], projectPixelY]);
    this.popup.setPosition(view.getCenter() ?? this.popupProjectCoordinate);
  }

  private clusterStyle(feature: FeatureLike): OpenLayers.Style | OpenLayers.Style[] {
    const clustered = feature.get('features') as OpenLayers.Feature[] | undefined;
    const count = clustered?.length ?? 1;
    if (count > 1) {
      return new OpenLayers.Style({
        image: new OpenLayers.Circle({
          radius: count < 10 ? 16 : count < 50 ? 20 : 24,
          fill: new OpenLayers.Fill({ color: '#48ade5' }),
          stroke: new OpenLayers.Stroke({ color: '#ffffff', width: 3 }),
        }),
        text: new OpenLayers.Text({
          text: String(count),
          fill: new OpenLayers.Fill({ color: '#ffffff' }),
          font: '700 12px sans-serif',
        }),
      });
    }
    const positioned = clustered?.[0]?.get('project') as PnsrPositionedProject | undefined;
    const color = positioned ? this.getProjectColor(positioned.project) : '#48ade5';
    let styles = this.projectStylesByColor.get(color);
    if (!styles) {
      styles = [
        this.projectSignalStyle,
        new OpenLayers.Style({
          image: new OpenLayers.Circle({
            radius: 12,
            fill: new OpenLayers.Fill({ color: 'rgba(11, 106, 194, 0.14)' }),
            stroke: new OpenLayers.Stroke({ color: 'rgba(11, 106, 194, 0.85)', width: 2 }),
          }),
        }),
        new OpenLayers.Style({
          image: new OpenLayers.Circle({
            radius: 7,
            fill: new OpenLayers.Fill({ color }),
            stroke: new OpenLayers.Stroke({ color: '#ffffff', width: 2 }),
          }),
        }),
      ];
      this.projectStylesByColor.set(color, styles);
    }
    return styles;
  }

  private startProjectSignalAnimation(): void {
    if (this.projectSignalFrame !== undefined || !this.projectLayer) return;

    this.projectSignalStartedAt = performance.now();
    this.projectSignalLastRender = 0;
    this.projectSignalCircle.setRadius(12);
    this.projectSignalStroke.setColor('rgba(11, 106, 194, 0.8)');
    this.zone.runOutsideAngular(() => {
      this.projectSignalFrame = requestAnimationFrame(this.animateProjectSignal);
    });
  }

  private readonly animateProjectSignal = (time: number): void => {
    if (!this.projectLayer || this.vectorSource.isEmpty()) {
      this.stopProjectSignalAnimation();
      return;
    }

    if (time - this.projectSignalLastRender >= PROJECT_SIGNAL_FRAME_INTERVAL) {
      const progress = ((time - this.projectSignalStartedAt) % PROJECT_SIGNAL_DURATION) / PROJECT_SIGNAL_DURATION;
      this.projectSignalCircle.setRadius(12 + progress * 18);
      this.projectSignalStroke.setColor(`rgba(11, 106, 194, ${0.8 * (1 - progress)})`);
      this.projectLayer.changed();
      this.projectSignalLastRender = time;
    }

    this.projectSignalFrame = requestAnimationFrame(this.animateProjectSignal);
  };

  private stopProjectSignalAnimation(): void {
    if (this.projectSignalFrame === undefined) return;
    cancelAnimationFrame(this.projectSignalFrame);
    this.projectSignalFrame = undefined;
  }

  private escape(value: string): string {
    return value.replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
    }[character] ?? character));
  }

  private async resolveDistrictCentroids(
    projects: PnsrProject[]
  ): Promise<{
    centroids: Map<PnsrProject, { lon: number; lat: number }>;
    unavailableDistrictCount: number;
  }> {
    const codesByProject = new Map(projects.map((project) => [
      project,
      this.getDistrictCodes(project.ubigeo),
    ]));
    const districtCodes = [...new Set([...codesByProject.values()].flat())];
    if (!districtCodes.length) {
      return { centroids: new Map(), unavailableDistrictCount: 0 };
    }

    const query = (where: string) => firstValueFrom(
      this.arcgis.queryFeatures<DistrictAttributes>(
        ARCGIS_REST_SERVICES.peruAdministrativeLookupMapServer,
        PERU_ADMINISTRATIVE_LAYER_IDS.districts,
        {
          where,
          outFields: ['id_dist', 'id_prov', 'nom_dist'],
          returnGeometry: true,
          outSR: 4326,
          resultRecordCount: 2000,
        }
      )
    );

    const directResponse = await query(
      `id_dist IN (${districtCodes.map((code) => this.sqlString(code)).join(',')})`
    );
    const featuresByCode = new Map<string, DistrictFeature>();
    const addFeature = (feature: DistrictFeature): void => {
      const code = String(feature.attributes.id_dist ?? '');
      if (code && this.getPolygonRings(feature)) featuresByCode.set(code, feature);
    };
    (directResponse.features ?? []).forEach(addFeature);

    const aliasesByCode = new Map<string, DistrictAlias | null>();
    for (const [project, codes] of codesByProject) {
      const names = this.getDistrictNames(project.dist);
      codes.forEach((code, index) => {
        if (featuresByCode.has(code)) return;
        const name = names.length === 1 ? names[0] : names.length === codes.length ? names[index] : null;
        if (!name) return;

        const alias = { provinceCode: code.slice(0, 4), name };
        const previous = aliasesByCode.get(code);
        if (previous && (
          previous.provinceCode !== alias.provinceCode
          || this.normalizeName(previous.name) !== this.normalizeName(alias.name)
        )) {
          aliasesByCode.set(code, null);
        } else if (!aliasesByCode.has(code)) {
          aliasesByCode.set(code, alias);
        }
      });
    }

    const aliases = [...aliasesByCode.entries()]
      .filter((entry): entry is [string, DistrictAlias] => entry[1] !== null && entry[1] !== undefined);
    if (aliases.length) {
      const where = aliases.map(([, alias]) =>
        `(id_prov = ${this.sqlString(alias.provinceCode)} AND UPPER(nom_dist) = ${this.sqlString(alias.name.toLocaleUpperCase('es'))})`
      ).join(' OR ');
      const aliasResponse = await query(where);
      const aliasFeatures = aliasResponse.features ?? [];
      for (const [code, alias] of aliases) {
        const matches = aliasFeatures.filter((feature) =>
          String(feature.attributes.id_prov ?? '') === alias.provinceCode
          && this.normalizeName(String(feature.attributes.nom_dist ?? '')) === this.normalizeName(alias.name)
          && this.getPolygonRings(feature)
        );
        if (matches.length === 1) featuresByCode.set(code, matches[0]);
      }
    }

    const districtsByCode = new Map<string, DistrictFeature>();
    for (const feature of featuresByCode.values()) {
      const code = String(feature.attributes.id_dist ?? '');
      if (code && this.getPolygonRings(feature)) districtsByCode.set(code, feature);
    }
    const pendingDistricts = [...districtsByCode.entries()]
      .filter(([code]) => !this.districtWmsRings.has(code));
    let nextDistrict = 0;
    const workers = Array.from({ length: Math.min(6, pendingDistricts.length) }, async () => {
      while (nextDistrict < pendingDistricts.length) {
        const [code, feature] = pendingDistricts[nextDistrict++];
        try {
          const rings = await this.getWmsDistrictRings(feature);
          if (rings) this.districtWmsRings.set(code, rings);
        } catch {
          continue;
        }
      }
    });
    await Promise.all(workers);

    const centroids = new Map<PnsrProject, { lon: number; lat: number }>();
    for (const [project, codes] of codesByProject) {
      if (!codes.length) continue;
      const districtCodesByProject = new Set<string>();
      for (const code of codes) {
        const feature = featuresByCode.get(code);
        if (!feature) break;
        districtCodesByProject.add(String(feature.attributes.id_dist ?? code));
      }
      if (!districtCodesByProject.size || [...codes].some((code) => !featuresByCode.has(code))) continue;

      const rings = [...districtCodesByProject]
        .flatMap((code) => this.districtWmsRings.get(code) ?? []);
      const centroid = this.coordinate.centroidFromRings(rings);
      if (centroid) centroids.set(project, centroid);
    }
    const unavailableDistrictCount = [...districtsByCode.keys()]
      .filter((code) => !this.districtWmsRings.has(code)).length;
    return { centroids, unavailableDistrictCount };
  }

  private async getWmsDistrictRings(feature: DistrictFeature): Promise<number[][][] | null> {
    const arcgisRings = this.getPolygonRings(feature);
    const arcgisGeometry = feature.geometry;
    if (!arcgisRings || !arcgisGeometry) return null;
    const geometry = this.esriJson.readGeometry(arcgisGeometry, {
      dataProjection: 'EPSG:4326',
      featureProjection: 'EPSG:4326',
    });
    const seed = geometry instanceof Polygon
      ? geometry.getInteriorPoint().getCoordinates()
      : geometry instanceof MultiPolygon
        ? geometry.getInteriorPoints().getCoordinates()[0]
        : null;
    if (!seed) return null;

    const [lon, lat] = seed;
    const delta = 0.005;
    const params = new HttpParams()
      .set('SERVICE', 'WMS')
      .set('VERSION', '1.1.1')
      .set('REQUEST', 'GetFeatureInfo')
      .set('LAYERS', GEOSERVER_WMS_SERVICES.geoperuDistricts.layerName)
      .set('QUERY_LAYERS', GEOSERVER_WMS_SERVICES.geoperuDistricts.layerName)
      .set('SRS', 'EPSG:4326')
      .set('BBOX', `${lon - delta},${lat - delta},${lon + delta},${lat + delta}`)
      .set('WIDTH', '256')
      .set('HEIGHT', '256')
      .set('X', '128')
      .set('Y', '128')
      .set('INFO_FORMAT', 'application/json')
      .set('FEATURE_COUNT', '1');
    const response = await firstValueFrom(this.http.get<WmsDistrictFeatureCollection>(
      GEOSERVER_WMS_SERVICES.geoperuDistricts.serviceUrl,
      { params }
    ));
    const districtCode = String(feature.attributes.id_dist ?? '');
    const provinceCode = String(feature.attributes.id_prov ?? '');
    const districtName = this.normalizeName(String(feature.attributes.nom_dist ?? ''));
    const matches = (response.features ?? []).filter((candidate) =>
      String(candidate.properties?.ubigeo ?? '').slice(0, 6) === districtCode
      && String(candidate.properties?.ubigeo ?? '').slice(0, 4) === provinceCode
      && this.normalizeName(String(candidate.properties?.nombdist ?? '')) === districtName
      && this.getGeoJsonRings(candidate.geometry)
    );
    return matches.length === 1 ? this.getGeoJsonRings(matches[0].geometry) : null;
  }

  private getGeoJsonRings(geometry: WmsDistrictFeature['geometry']): number[][][] | null {
    if (geometry?.type === 'Polygon') return geometry.coordinates;
    if (geometry?.type === 'MultiPolygon') return geometry.coordinates.flat();
    return null;
  }

  private getDistrictCodes(value: unknown): string[] {
    if (typeof value !== 'string' && typeof value !== 'number') return [];
    return [...new Set(String(value).split(/[,;|]/)
      .map((part) => part.replace(/\D/g, '').slice(0, 6))
      .filter((code) => /^\d{6}$/.test(code)))];
  }

  private getDistrictNames(value: unknown): string[] {
    if (typeof value !== 'string') return [];
    return value.split(',').map((name) => name.trim()).filter(Boolean);
  }

  private getPolygonRings(feature: DistrictFeature): number[][][] | null {
    const geometry = feature.geometry;
    if (!geometry || !('rings' in geometry) || !Array.isArray(geometry.rings) || !geometry.rings.length) {
      return null;
    }
    return geometry.rings;
  }

  private normalizeName(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleUpperCase('es');
  }

  private sqlString(value: string): string {
    return `'${value.replace(/'/g, "''")}'`;
  }
}
