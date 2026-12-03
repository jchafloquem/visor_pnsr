import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import EsriJSON from 'ol/format/EsriJSON';
import type { EsriJSONGeometry } from 'ol/format/EsriJSON';
import type Feature from 'ol/Feature';
import type Geometry from 'ol/geom/Geometry';
import { bbox } from 'ol/loadingstrategy';
import ImageLayer from 'ol/layer/Image';
import VectorLayer from 'ol/layer/Vector';
import type BaseLayer from 'ol/layer/Base';
import { get as getProjection } from 'ol/proj';
import ImageArcGISRest from 'ol/source/ImageArcGISRest';
import { Circle as CircleStyle, Fill, Stroke, Style } from 'ol/style';
import VectorSource from 'ol/source/Vector';
import XYZ, { type Options as XYZOptions } from 'ol/source/XYZ';
import { Observable, catchError, firstValueFrom, forkJoin, map, shareReplay, throwError } from 'rxjs';
import { PERU_ADMINISTRATIVE_LAYER_IDS } from '../interfaces/controlCapasConfig';

export const VIVIENDAS_RURALES_FEATURE_SERVER_URL =
  'https://portalgis.vivienda.gob.pe/servergis/rest/services/OGEI/Viviendas_Rurales/FeatureServer';
export const PERU_LIMITS_MAPSERVER_URL =
  'https://portalgis.vivienda.gob.pe/servergis/rest/services/Limites_Peru/MapServer';
export const COEN_FEN_2027_MAPSERVER_URL =
  'https://sigrid.cenepred.gob.pe/arcgis/rest/services/sectores/COEN_FEN_2027/MapServer';
export const IDEP_IMAGENES_MAPSERVER_URL =
  'https://www.idep.gob.pe/geoportal/rest/services/IMAGENES';
export const DEFAULT_ARCGIS_FEATURE_COARSE_RESOLUTION = 1200;

export type ArcGISRestError = {
  code: number;
  message: string;
  details?: string[];
};

export type ArcGISServiceLayerMetadata = {
  id: number;
  name: string;
  type?: string;
  parentLayerId?: number;
  subLayerIds?: number[];
  defaultVisibility?: boolean;
  objectIdField?: string;
};

export type ArcGISServiceMetadata = {
  currentVersion?: number;
  serviceDescription?: string;
  layers?: ArcGISServiceLayerMetadata[];
  error?: ArcGISRestError;
  [key: string]: unknown;
};

export type ArcGISMapServerLegendResponse = {
  layers?: Array<{
    layerId?: number;
    layerName: string;
    legend?: Array<{
      label?: string;
      imageData?: string;
      contentType?: string;
    }>;
  }>;
  error?: ArcGISRestError;
};

export type ArcGISFeatureSet<T> = {
  features?: Array<{
    attributes: T;
    geometry?: EsriJSONGeometry;
  }>;
  objectIdFieldName?: string;
  fields?: Array<{ name: string; type: string; alias?: string }>;
  count?: number;
  error?: ArcGISRestError;
};

export type ArcGISQueryOptions = {
  where?: string;
  outFields?: string | string[];
  returnGeometry?: boolean;
  outSR?: number;
  resultRecordCount?: number;
  resultOffset?: number;
  orderByFields?: string;
  returnCountOnly?: boolean;
  geometry?: string;
  geometryType?: string;
  inSR?: number;
  spatialRel?: string;
};

export type PeruAdministrativeOption = {
  code: string;
  name: string;
  parentCode?: string;
};

export type PeruAdministrativeCatalog = {
  departments: PeruAdministrativeOption[];
  provinces: PeruAdministrativeOption[];
  districts: PeruAdministrativeOption[];
};

export type ArcGISMapServerLayerOptions = {
  title: string;
  zIndex: number;
  visible?: boolean;
};

export type ArcGISFeatureServerLayerOptions = ArcGISMapServerLayerOptions & {
  color: string;
  coarseResolution?: number;
  pageSize?: number;
  maxPages?: number;
  objectIdField?: string;
};

export type ArcGISServiceDiscoveryOptions = {
  zIndex?: number;
  visible?: boolean;
  color?: string;
  coarseResolution?: number;
  pageSize?: number;
  maxPages?: number;
  objectIdField?: string;
};

export type ArcGISDiscoveredLayer = {
  id: number;
  name: string;
  serviceUrl: string;
  layer: BaseLayer;
};

@Injectable({ providedIn: 'root' })
export class ArcGISRestService {
  private readonly http = inject(HttpClient);
  private peruAdministrativeCatalog$?: Observable<PeruAdministrativeCatalog>;
  private readonly defaultFeaturePageSize = 500;
  private readonly defaultFeaturePageLimit = 3;
  private readonly defaultCoarseResolution = DEFAULT_ARCGIS_FEATURE_COARSE_RESOLUTION;

  getPeruAdministrativeCatalog(): Observable<PeruAdministrativeCatalog> {
    if (this.peruAdministrativeCatalog$) return this.peruAdministrativeCatalog$;

    const catalog$ = forkJoin({
      departments: this.queryFeatures<Record<string, unknown>>(
        PERU_LIMITS_MAPSERVER_URL,
        PERU_ADMINISTRATIVE_LAYER_IDS.departments,
        {
          outFields: ['id_dpto', 'nom_dep'],
          returnGeometry: false,
          resultRecordCount: 100,
          orderByFields: 'nom_dep ASC',
        }
      ),
      provinces: this.queryFeatures<Record<string, unknown>>(
        PERU_LIMITS_MAPSERVER_URL,
        PERU_ADMINISTRATIVE_LAYER_IDS.provinces,
        {
          outFields: ['id_prov', 'nom_prov', 'id_dep'],
          returnGeometry: false,
          resultRecordCount: 2000,
          orderByFields: 'nom_prov ASC',
        }
      ),
      districts: this.queryFeatures<Record<string, unknown>>(
        PERU_LIMITS_MAPSERVER_URL,
        PERU_ADMINISTRATIVE_LAYER_IDS.districts,
        {
          outFields: ['id_dist', 'nom_dist', 'id_prov'],
          returnGeometry: false,
          resultRecordCount: 2000,
          orderByFields: 'nom_dist ASC',
        }
      ),
    }).pipe(
      map(({ departments, provinces, districts }) => ({
        departments: this.toAdministrativeOptions(departments.features, 'id_dpto', 'nom_dep'),
        provinces: this.toAdministrativeOptions(provinces.features, 'id_prov', 'nom_prov', 'id_dep'),
        districts: this.toAdministrativeOptions(districts.features, 'id_dist', 'nom_dist', 'id_prov'),
      })),
      catchError(error => {
        this.peruAdministrativeCatalog$ = undefined;
        return throwError(() => error);
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );
    this.peruAdministrativeCatalog$ = catalog$;
    return catalog$;
  }

  getServiceMetadata(url: string): Observable<ArcGISServiceMetadata> {
    const serviceUrl = this.normalizeUrl(url);
    const params = new HttpParams().set('f', 'json');

    return this.http.get<ArcGISServiceMetadata>(serviceUrl, { params }).pipe(
      map(response => this.assertSuccess(response))
    );
  }

  /**
   * Discovers leaf layers from a MapServer or FeatureServer and creates the
   * corresponding OpenLayers layers without requiring configured layer IDs.
   */
  discoverServiceLayers(
    serviceUrl: string,
    options: ArcGISServiceDiscoveryOptions = {}
  ): Observable<ArcGISDiscoveredLayer[]> {
    const rootUrl = this.normalizeServiceRootUrl(serviceUrl);
    const isMapServer = /\/MapServer$/i.test(rootUrl);

    return this.getServiceMetadata(rootUrl).pipe(
      map(metadata => (metadata.layers ?? [])
        .filter(layer => !isMapServer || (
          !layer.subLayerIds?.length && layer.type?.toLowerCase() !== 'group layer'
        ))
        .map(layerMetadata => {
          const layerUrl = `${rootUrl}/${layerMetadata.id}`;
          const title = layerMetadata.name;
          const layer = isMapServer
            ? this.createMapServerLayer(layerUrl, {
              title,
              zIndex: options.zIndex ?? 0,
              visible: options.visible ?? layerMetadata.defaultVisibility ?? false,
            })
            : this.createFeatureServerLayer(rootUrl, layerMetadata.id, {
              title,
              color: options.color ?? '#2563eb',
              zIndex: options.zIndex ?? 0,
              visible: options.visible ?? layerMetadata.defaultVisibility ?? false,
              coarseResolution: options.coarseResolution,
              pageSize: options.pageSize,
              maxPages: options.maxPages,
              objectIdField: options.objectIdField ?? layerMetadata.objectIdField,
            });
          layer.set('id', layerMetadata.id);
          return {
            id: layerMetadata.id,
            name: title,
            serviceUrl: layerUrl,
            layer,
          };
        }))
    );
  }

  getMapServerLegend(serviceUrl: string): Observable<ArcGISMapServerLegendResponse> {
    const url = `${this.normalizeUrl(serviceUrl)}/legend`;
    const params = new HttpParams().set('f', 'json');

    return this.http.get<ArcGISMapServerLegendResponse>(url, { params }).pipe(
      map(response => this.assertSuccess(response))
    );
  }

  queryFeatures<T extends Record<string, unknown>>(
    serviceUrl: string,
    layerId: number,
    options: ArcGISQueryOptions = {}
  ): Observable<ArcGISFeatureSet<T>> {
    if (!Number.isInteger(layerId) || layerId < 0) {
      throw new Error('ArcGIS REST layerId must be a non-negative integer.');
    }

    let params = new HttpParams()
      .set('f', 'json')
      .set('where', options.where ?? '1=1')
      .set('outFields', Array.isArray(options.outFields) ? options.outFields.join(',') : options.outFields ?? '*')
      .set('returnGeometry', String(options.returnGeometry ?? true));
    if (options.outSR !== undefined) {
      params = params.set('outSR', String(options.outSR));
    }
    if (options.resultRecordCount !== undefined) {
      params = params.set('resultRecordCount', String(options.resultRecordCount));
    }
    if (options.resultOffset !== undefined) {
      params = params.set('resultOffset', String(options.resultOffset));
    }
    if (options.orderByFields !== undefined) {
      params = params.set('orderByFields', options.orderByFields);
    }
    if (options.returnCountOnly !== undefined) {
      params = params.set('returnCountOnly', String(options.returnCountOnly));
    }
    if (options.geometry !== undefined) {
      params = params.set('geometry', options.geometry);
    }
    if (options.geometryType !== undefined) {
      params = params.set('geometryType', options.geometryType);
    }
    if (options.inSR !== undefined) {
      params = params.set('inSR', String(options.inSR));
    }
    if (options.spatialRel !== undefined) {
      params = params.set('spatialRel', options.spatialRel);
    }

    const url = `${this.normalizeUrl(serviceUrl)}/${layerId}/query`;
    return this.http.get<ArcGISFeatureSet<T>>(url, { params }).pipe(
      map(response => this.assertSuccess(response))
    );
  }

  private toAdministrativeOptions(
    features: ArcGISFeatureSet<Record<string, unknown>>['features'],
    codeField: string,
    nameField: string,
    parentField?: string
  ): PeruAdministrativeOption[] {
    return (features ?? [])
      .map(({ attributes }) => {
        const code = String(attributes[codeField] ?? '').trim();
        const name = String(attributes[nameField] ?? '').trim();
        const parentCode = parentField
          ? String(attributes[parentField] ?? '').trim()
          : undefined;
        return { code, name, ...(parentCode ? { parentCode } : {}) };
      })
      .filter(option => option.code && option.name);
  }

  createFeatureServerLayer(
    serviceUrl: string,
    layerId: number,
    options: ArcGISFeatureServerLayerOptions
  ): VectorLayer<VectorSource<Feature<Geometry>>> {
    const rootUrl = this.normalizeServiceRootUrl(serviceUrl);
    if (!/\/FeatureServer$/i.test(rootUrl)) {
      throw new Error('ArcGIS FeatureServer URL must end with /FeatureServer.');
    }
    if (!Number.isInteger(layerId) || layerId < 0) {
      throw new Error('ArcGIS REST layerId must be a non-negative integer.');
    }

    const pageSize = options.pageSize ?? this.defaultFeaturePageSize;
    const maxPages = options.maxPages ?? this.defaultFeaturePageLimit;
    const coarseResolution = options.coarseResolution ?? this.defaultCoarseResolution;
    const objectIdField = options.objectIdField ?? 'OBJECTID';
    if (!Number.isInteger(pageSize) || pageSize <= 0 ||
      !Number.isInteger(maxPages) || maxPages <= 0 ||
      !Number.isFinite(coarseResolution) || coarseResolution <= 0 ||
      !objectIdField.trim()) {
      throw new Error('ArcGIS FeatureServer layer paging options must be positive and valid.');
    }

    const format = new EsriJSON();
    let source: VectorSource<Feature<Geometry>>;
    source = new VectorSource<Feature<Geometry>>({
      strategy: bbox,
      loader: async (extent, resolution, projection) => {
        const wkid = this.getProjectionWkid(projection.getCode());
        try {
          const spatialQueryForExtent = (queryExtent: number[]) => ({
            outFields: 'OBJECTID',
            returnGeometry: true,
            geometry: JSON.stringify({
              xmin: queryExtent[0],
              ymin: queryExtent[1],
              xmax: queryExtent[2],
              ymax: queryExtent[3],
              spatialReference: { wkid },
            }),
            geometryType: 'esriGeometryEnvelope',
            inSR: wkid,
            outSR: wkid,
            spatialRel: 'esriSpatialRelIntersects',
          });
          let responses: ArcGISFeatureSet<Record<string, unknown>>[];
          if (resolution >= coarseResolution) {
            const quadrants = this.splitExtentIntoQuadrants(extent);
            responses = await Promise.all(quadrants.map(queryExtent =>
              firstValueFrom(this.queryFeatures<Record<string, unknown>>(
                rootUrl,
                layerId,
                { ...spatialQueryForExtent(queryExtent), resultRecordCount: pageSize }
              ))
            ));
          } else {
            const spatialQuery = spatialQueryForExtent(extent);
            const countResponse = await firstValueFrom(
              this.queryFeatures<Record<string, unknown>>(rootUrl, layerId, {
                ...spatialQuery,
                returnGeometry: false,
                returnCountOnly: true,
              })
            );
            const count = countResponse.count ?? 0;
            if (count === 0) return [];

            const pageCount = Math.min(maxPages, Math.ceil(count / pageSize));
            const lastOffset = Math.max(count - pageSize, 0);
            const offsets = Array.from({ length: pageCount }, (_, index) =>
              pageCount === 1
                ? 0
                : Math.floor(index * lastOffset / (pageCount - 1))
            );
            responses = await Promise.all(offsets.map(resultOffset =>
              firstValueFrom(this.queryFeatures<Record<string, unknown>>(rootUrl, layerId, {
                ...spatialQuery,
                resultRecordCount: pageSize,
                resultOffset,
                orderByFields: `${objectIdField} ASC`,
              }))
            ));
          }
          const features = responses.flatMap(response => format.readFeatures(response, {
            dataProjection: projection,
            featureProjection: projection,
          }));
          const objectIdFieldName = responses[0].objectIdFieldName ?? 'OBJECTID';
          features.forEach(feature => {
            const id = feature.get(objectIdFieldName);
            if (typeof id === 'number' || typeof id === 'string') {
              feature.setId(id);
            }
          });
          source.addFeatures(features);
          return features;
        } catch (error) {
          console.error(`No se pudo cargar la capa ArcGIS FeatureServer ${rootUrl}/${layerId}.`, error);
          throw error;
        }
      },
    });

    return new VectorLayer({
      source,
      properties: { title: options.title },
      zIndex: options.zIndex,
      visible: options.visible ?? true,
      style: new Style({
        fill: new Fill({ color: 'rgba(37, 99, 235, 0.12)' }),
        stroke: new Stroke({ color: options.color, width: 1.5 }),
        image: new CircleStyle({
          radius: 5,
          fill: new Fill({ color: options.color }),
          stroke: new Stroke({ color: '#ffffff', width: 1 }),
        }),
      }),
    });
  }

  createTileSource(urlTemplate: string, options: Pick<
    XYZOptions,
    'maxZoom' | 'tileLoadFunction' | 'tileUrlFunction'
  > = {}): XYZ {
    if (!urlTemplate.trim()) {
      throw new Error('ArcGIS REST tile URL is required.');
    }

    return new XYZ({
      url: urlTemplate,
      crossOrigin: 'anonymous',
      transition: 1000,
      interpolate: true,
      wrapX: true,
      ...options,
    });
  }

  createMapServerLayer(
    layerUrl: string,
    options: ArcGISMapServerLayerOptions
  ): ImageLayer<ImageArcGISRest> {
    const normalizedUrl = this.normalizeUrl(layerUrl);
    const endpoint = normalizedUrl.match(/^(.*\/MapServer)(?:\/(\d+))?$/i);
    if (!endpoint) {
      throw new Error('ArcGIS MapServer layer URL must end with /MapServer or /MapServer/{layerId}.');
    }

    const [, mapServiceUrl, layerId] = endpoint;
    // ImageArcGISRest exports from the service root; LAYERS selects the per-layer endpoint.
    const params = layerId === undefined ? undefined : { LAYERS: `show:${layerId}` };
    const source = new ImageArcGISRest({
      url: mapServiceUrl,
      params,
      crossOrigin: 'anonymous',
    });

    return new ImageLayer({
      source,
      properties: { title: options.title },
      zIndex: options.zIndex,
      visible: options.visible ?? true,
    });
  }

  private splitExtentIntoQuadrants(extent: number[]): [number, number, number, number][] {
    const midX = (extent[0] + extent[2]) / 2;
    const midY = (extent[1] + extent[3]) / 2;
    return [
      [extent[0], extent[1], midX, midY],
      [midX, extent[1], extent[2], midY],
      [extent[0], midY, midX, extent[3]],
      [midX, midY, extent[2], extent[3]],
    ];
  }

  private normalizeUrl(url: string): string {
    const normalized = url.trim().replace(/\/+$/, '');
    if (!normalized) {
      throw new Error('ArcGIS REST service URL is required.');
    }
    return normalized;
  }

  private normalizeServiceRootUrl(url: string): string {
    const normalized = this.normalizeUrl(url);
    if (!/\/(?:MapServer|FeatureServer)$/i.test(normalized)) {
      throw new Error('ArcGIS REST URL must end with /MapServer or /FeatureServer.');
    }
    return normalized;
  }

  private getProjectionWkid(projectionCode: string): number {
    const projection = getProjection(projectionCode);
    const match = projectionCode.match(/EPSG:(\d+)$/);
    if (!projection || !match) {
      throw new Error(`Unsupported projection for ArcGIS REST query: ${projectionCode}`);
    }
    return Number(match[1]);
  }

  private assertSuccess<T extends { error?: ArcGISRestError }>(response: T): T {
    if (response.error) {
      const details = response.error.details?.filter(Boolean).join(' ');
      throw new Error(`ArcGIS REST ${response.error.code}: ${response.error.message}${details ? ` — ${details}` : ''}`);
    }
    return response;
  }
}
