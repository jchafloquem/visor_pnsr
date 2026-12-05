import { Injectable, computed, inject, signal } from '@angular/core';
import { extend, getWidth } from 'ol/extent';
import type { FeatureLike } from 'ol/Feature';
import * as OpenLayers from '@app/modules/openlayers.module';
import { PnsrApiService } from './pnsr-api.service';
import { PnsrCoordinateService } from './pnsr-coordinate.service';
import type { PnsrPositionedProject, PnsrProject } from './pnsr.models';
import { ZINDEX_PROYECTOS_MONITOREO } from '../interfaces/mapas.config';

export interface PnsrFilters {
  depa: string;
  prov: string;
  dist: string;
  anio: string;
  nomProyecto: string;
  search: string;
}

@Injectable({ providedIn: 'root' })
export class PnsrMapService {
  private readonly api = inject(PnsrApiService);
  private readonly coordinate = inject(PnsrCoordinateService);
  private map: OpenLayers.OlMap | null = null;
  private vectorSource = new OpenLayers.VectorSource();
  private clusterSource: OpenLayers.Cluster | null = null;
  private popup: OpenLayers.Overlay | null = null;
  private popupElement: HTMLDivElement | null = null;
  private readonly featuresByProject = new Map<PnsrPositionedProject, OpenLayers.Feature>();
  private filterUpdateTimer: ReturnType<typeof setTimeout> | null = null;

  readonly projects = signal<PnsrPositionedProject[]>([]);
  readonly hasLoaded = signal(false);
  readonly invalidCount = signal(0);
  readonly filters = signal<PnsrFilters>({
    depa: '',
    prov: '',
    dist: '',
    anio: '',
    nomProyecto: '',
    search: '',
  });
  readonly filteredProjects = computed(() => {
    const filters = this.filters();
    const search = filters.search.trim().toLowerCase();
    const depa = filters.depa.toLowerCase();
    const prov = filters.prov.toLowerCase();
    const dist = filters.dist.toLowerCase();
    const nameQuery = filters.nomProyecto.trim().toLowerCase();
    return this.projects().filter(({ project }) => {
      const matchesDepa = !depa || String(project.depa ?? '').toLowerCase() === depa;
      const matchesProv = !prov || String(project.prov ?? '').toLowerCase() === prov;
      const matchesDist = !dist || String(project.dist ?? '').toLowerCase() === dist;
      const matchesAnio = !filters.anio || String(project.anio ?? '') === filters.anio;
      const matchesName = !nameQuery || String(project.nomProyecto ?? '').toLowerCase().includes(nameQuery);
      const haystack = `${project.nomProyecto ?? ''} ${project.codSnip ?? ''} ${project.codigoUnificado ?? ''}`.toLowerCase();
      return matchesDepa && matchesProv && matchesDist && matchesAnio && matchesName && (!search || haystack.includes(search));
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
    map.addLayer(layer);

    this.popupElement = document.createElement('div');
    this.popupElement.className = 'pnsr-popup';
    this.popup = new OpenLayers.Overlay({
      element: this.popupElement,
      positioning: 'bottom-center',
      stopEvent: true,
      offset: [0, -12],
    });
    map.addOverlay(this.popup);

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
        if (positioned) this.openPopup(positioned, event.coordinate);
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
    const raw = await this.api.getMonitoreo(1);
    this.cancelScheduledFilterApplication();
    const positioned: PnsrPositionedProject[] = [];
    let invalid = 0;
    for (const project of raw) {
      const converted = this.coordinate.convert(project);
      if (converted) positioned.push(converted);
      else invalid++;
    }
    this.projects.set(positioned);
    this.invalidCount.set(invalid);
    this.featuresByProject.clear();
    this.applyFilters();
    this.hasLoaded.set(true);
  }

  setFilters(next: Partial<PnsrFilters>): void {
    this.filters.update((filters) => ({ ...filters, ...next }));
    this.scheduleFilterApplication();
  }

  closePopup(): void {
    this.popup?.setPosition(undefined);
  }

  locateProject(positioned: PnsrPositionedProject): void {
    if (!this.map) return;

    this.cancelScheduledFilterApplication();
    this.applyFilters(false);
    const coordinate = OpenLayers.fromLonLat([positioned.lon, positioned.lat]);
    this.map.getView().animate({ center: coordinate, duration: 500 });
    this.openPopup(positioned, coordinate);
  }

  clear(): void {
    this.cancelScheduledFilterApplication();
    this.vectorSource.clear();
    this.featuresByProject.clear();
    this.projects.set([]);
    this.hasLoaded.set(false);
    this.invalidCount.set(0);
    this.filters.set({ depa: '', prov: '', dist: '', anio: '', nomProyecto: '', search: '' });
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
    this.popupElement.innerHTML = `
      <div class="pnsr-popup-card">
        <button type="button" class="pnsr-popup-close" aria-label="Cerrar">×</button>
        <strong>${name}</strong>
        <dl>
          <dt>Unidad ejecutora</dt><dd>${this.escape(String(p.unidadEjecutora ?? 'No disponible'))}</dd>
          <dt>Ubicación</dt><dd>${this.escape([p.depa, p.prov, p.dist, p.ccpp].filter(Boolean).join(' / ') || 'No disponible')}</dd>
          <dt>Año</dt><dd>${this.escape(String(p.anio ?? 'No disponible'))}</dd>
          <dt>Población SNIP</dt><dd>${this.escape(String(p.poblacionSnip ?? 'No disponible'))}</dd>
          <dt>Tipo / ámbito</dt><dd>${this.escape([p.tipoProyecto, p.ambito].filter(Boolean).join(' / ') || 'No disponible')}</dd>
        </dl>
      </div>`;
    this.popupElement.querySelector('.pnsr-popup-close')?.addEventListener('click', () => this.closePopup(), { once: true });
    this.popup.setPosition(coordinate);
  }

  private clusterStyle(feature: FeatureLike): OpenLayers.Style {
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
    return new OpenLayers.Style({
      image: new OpenLayers.Circle({
        radius: 7,
        fill: new OpenLayers.Fill({ color }),
        stroke: new OpenLayers.Stroke({ color: '#ffffff', width: 2 }),
      }),
    });
  }

  private escape(value: string): string {
    return value.replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
    }[character] ?? character));
  }
}
