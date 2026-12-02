import { Injectable, signal, computed, inject, NgZone, effect } from '@angular/core';
import { DrawMeasureService } from './draw.service';
import * as ArcGISRest from './arcgis-rest.service';
import { easeOut } from 'ol/easing';
import { defaults as defaultInteractions } from 'ol/interaction';
import EsriJSON, { type EsriJSONGeometry } from 'ol/format/EsriJSON';

import * as ControlCapasConfig from '../interfaces/controlCapasConfig';
import * as GeoLayers from '../interfaces/geoLayers';
import * as MapConfig from '../interfaces/mapas.config';
import * as OpenLayers from '@app/modules/openlayers.module';
import { PnsrMapService } from './pnsr-map.service';

/**
 * Servicio de Angular para la gestión del mapa OpenLayers.
 * Encapsula toda la lógica relacionada con la inicialización, manipulación
 * y gestión de elementos del mapa, como capas, controles y overlays.
 */
@Injectable({
  providedIn: 'root'
})
export class MapService {
  private readonly zone = inject(NgZone);
  private readonly drawMeasureService = inject(DrawMeasureService);
  private readonly arcgisRestService = inject(ArcGISRest.ArcGISRestService);
  private readonly pnsrMapService = inject(PnsrMapService);
  baseLayerType = signal<GeoLayers.TipoMapaBase>('satellite');
  /** Instancia del mapa OpenLayers */
  private readonly _map = signal<OpenLayers.OlMap | undefined>(undefined);
  /** Exposición del mapa como Signal de solo lectura */
  public readonly map = this._map.asReadonly();
  // Capas base accesibles para manipulación directa
  /** Capa de imágenes satelitales */
  public satelliteLayer?: OpenLayers.TileLayer;
  /** Capa de calles (OSM) */
  public streetsLayer?: OpenLayers.TileLayer;
  /** Capa para resaltar geometrías de búsqueda */
  private highlightLayer: OpenLayers.VectorLayer<any> | undefined;
  /**
   * Signal que gestiona las secciones y capas del visor.
   */
  sections = signal<GeoLayers.Section[]>(ControlCapasConfig.LAYER_PANEL_SECTIONS);
  readonly panelSections = computed<GeoLayers.Section[]>(() => this.sections());
  isReady = signal(false);
  /** Coordenadas actuales del usuario (longitud, latitud). */
  userCoords = signal<{ lon: number, lat: number } | null>(null);
  /** Herramientas del sidebar activas. */
  activeSidebarTools = signal<Set<string>>(new Set());
  /**
   * Visibilidad de la ventana flotante de la leyenda. Es INDEPENDIENTE de
   * `activeSidebarTools`: la navegación del sidebar gestiona una herramienta
   * de panel a la vez y nunca debe cerrar ni borrar la leyenda. Solo su
   * propio botón de cierre (X) o pulsar de nuevo "Leyenda" la ocultan.
   * Arranca apagada para no cubrir el mapa al cargar, pero el visor la abre
   * automáticamente en cuanto se enciende una capa con simbología y la vuelve
   * a ocultar cuando se apaga la última: ver `sincronizarLeyendaConCapas`.
   */
  leyendaVisible = signal(false);
  /**
   * `true` mientras la leyenda está abierta porque el visor la abrió solo.
   * Permite volver a cerrarla automáticamente cuando se apaga la última capa
   * con simbología, sin quitarle la ventana a quien la abrió a mano desde el
   * menú (en ese caso se respeta su decisión).
   */
  private leyendaAbiertaAutomaticamente = false;
  // Inicializacion y capas del mapa

  constructor() {
    this.setupLayerSyncEffect();
  }
  /**
   * Inicializa el mapa OpenLayers.
   */
  initMap(target: HTMLElement): OpenLayers.OlMap {
    this.isReady.set(false);
    // Si el mapa ya existe, reasignamos el target
    if (this._map()) {
      const existingMap = this._map()!;
      this.handleInitialRender(existingMap);
      existingMap.setTarget(target);
      return existingMap;
    }
    this.setupBaseLayers();

    const olMap = new OpenLayers.OlMap({
      target,
      layers: [this.streetsLayer!, this.satelliteLayer!],
      controls: OpenLayers.defaultControls().extend([
        // Barra de escala según la documentación oficial de OpenLayers,
        // sin target personalizado (posición por defecto: esquina inferior izquierda)
        new OpenLayers.ScaleLine({
          units: 'metric',
          bar: true,
          steps: 4,
          text: true,
          minWidth: 100,
        }),
      ]),
      view: new OpenLayers.View({
        center: OpenLayers.fromLonLat(MapConfig.INITIAL_CENTER),
        zoom: MapConfig.INITIAL_ZOOM,
        minZoom: 4,
        maxZoom: MapConfig.MAP_MAX_ZOOM,
      }),
       interactions: defaultInteractions({ doubleClickZoom: false }),

    });
    this._map.set(olMap);
    olMap.getViewport().style.cursor = 'pointer';
    this.setupPeruLimitsLayers();
    this.setupGeoperuCcppWmsLayer();
    this.setupCoenFen2027Layers();
    this.setupOrtofotosLayers();
    this.setupViviendasRuralesLayers();
    this.handleMapResizing(olMap);
    this.setupHighlightLayer();
    this.pnsrMapService.init(olMap);
    this.handleInitialRender(olMap);
    return olMap;
  }
  /**
   * Función de carga de tiles validada: descarga el tile con `fetch`, verifica
   * que la respuesta sea realmente una imagen decodificable y solo entonces la
   * asigna al `<img>` del tile. Si el servidor responde con un error HTTP, HTML
   * o un cuerpo corrupto, el tile se marca en estado ERROR de forma controlada.
   * Esto evita el rechazo no manejado "EncodingError: The source image cannot
   * be decoded" que el navegador registraba al cargar el visor.
   */
  private readonly tileLoadFunction = (tile: OpenLayers.OlTile, src: string): void => {
    const imageTile = tile as OpenLayers.ImageTile;
    const img = imageTile.getImage() as HTMLImageElement;
    fetch(src, { mode: 'cors' })
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        const blob = await respuesta.blob();
        // Si el servidor declara un tipo que no es imagen, fallamos de una vez.
        if (blob.type && !blob.type.startsWith('image/')) {
          throw new Error(`Tipo de respuesta no soportado: ${blob.type}`);
        }
        // Validación definitiva: intentamos decodificar nosotros (capturando
        // cualquier EncodingError dentro de nuestra promesa, no en la de OL).
        await createImageBitmap(blob);
        const url = URL.createObjectURL(blob);
        img.onload = () => URL.revokeObjectURL(url);
        img.src = url;
      })
      .catch(() => {
        // Cancelamos cualquier decodificación pendiente y marcamos el tile
        // como error: OL mostrará un hueco y lo reintentará si hace falta.
        // IMPORTANTE: usamos removeAttribute y NO `src = ''`, porque asignar
        // una cadena vacía dispara el evento `error` del <img> y OL lo registra
        // como "Error: Image load error" en consola.
        img.removeAttribute('src');
        // ImageTile admite setState para marcar el fallo de carga.
        if (typeof (imageTile as { setState?: (s: number) => void }).setState === 'function') {
          imageTile.setState(OpenLayers.TileState.ERROR);
        }
      });
  };
  /**
   * Configura Google Satélite y ArcGIS World Topo Map.
   */
  private setupBaseLayers(): void {
    const satelliteSource = new OpenLayers.XYZ({
      url: MapConfig.GOOGLE_SATELLITE_URL,
      crossOrigin: 'anonymous',
      transition: 1000,
      interpolate: true, // Evita que se vean cuadrados pixelados al hacer zoom
      maxZoom: 19,
      wrapX: true,
      tileLoadFunction: this.tileLoadFunction
    });
    const streetsSource = this.arcgisRestService.createTileSource(MapConfig.ARCGIS_WORLD_TOPO_TILES_URL, {
      maxZoom: 19,
      tileLoadFunction: this.tileLoadFunction,
      tileUrlFunction: tileCoord => {
        if (!tileCoord) {
          return undefined;
        }
        const [z, x, y] = tileCoord;
        if (z <= 19) {
          return MapConfig.ARCGIS_WORLD_TOPO_TILES_URL
            .replace('{z}', String(z))
            .replace('{x}', String(x))
            .replace('{y}', String(y));
        }
        const delta = z - 19;
        const fallbackX = Math.floor(x / Math.pow(2, delta));
        const fallbackY = Math.floor(y / Math.pow(2, delta));
        return MapConfig.ARCGIS_WORLD_TOPO_TILES_URL
          .replace('{z}', '19')
          .replace('{x}', String(fallbackX))
          .replace('{y}', String(fallbackY));
      },
    });
    this.satelliteLayer = this.createBaseLayer(satelliteSource, 'Satélite', 'satellite');
    this.streetsLayer = this.createBaseLayer(streetsSource, 'Calles', 'streets');
  }
  /**
   * Método auxiliar para estandarizar la creación de capas base.
   * @private
   */
  private createBaseLayer(source: OpenLayers.XYZ, title: string, type: 'streets' | 'satellite'): OpenLayers.TileLayer {
    return new OpenLayers.TileLayer({
      source,
      properties: { title },
      preload: 0, // 0 es el valor por defecto y el más eficiente para el arranque
      visible: this.baseLayerType() === type
    });
  }
  /**
   * Asegura que el mapa se actualice fuera de la zona de Angular para rendimiento.
   */
  private handleMapResizing(olMap: OpenLayers.OlMap): void {
    this.zone.runOutsideAngular(() => {
      requestAnimationFrame(() => {
        olMap.updateSize();
      });
    });
  }
  /** Muestra el mapa cuando terminaron de cargar las capas del viewport inicial. */
  private handleInitialRender(olMap: OpenLayers.OlMap): void {
    olMap.once('rendercomplete', () => this.isReady.set(true));
  }
  /** Agrega individualmente las subcapas publicadas en el MapServer de límites nacionales. */
  private setupPeruLimitsLayers(): void {
    const map = this._map();
    if (!map) return;

    const itemIdByArcgisLayerId = new Map<number, string>();
    for (const config of ControlCapasConfig.PERU_LIMITS_LAYER_CONFIGS) {
      itemIdByArcgisLayerId.set(config.arcgisLayerId, config.itemId);
      const layerUrl = `${ArcGISRest.PERU_LIMITS_MAPSERVER_URL}/${config.arcgisLayerId}`;
      const layer = this.arcgisRestService.createMapServerLayer(layerUrl, {
        title: config.label,
        zIndex: 24,
        visible: config.visible ?? false,
      });
      layer.set('id', config.itemId);
      map.addLayer(layer);
      this.updateLayerInSectionsSignal(
        config.itemId,
        layer,
        layerUrl
      );
    }
    this.arcgisRestService.getPeruAdministrativeCatalog().subscribe({
      error: error => console.error('No se pudo precargar el catálogo de límites geográficos.', error),
    });

    this.arcgisRestService.getMapServerLegend(ArcGISRest.PERU_LIMITS_MAPSERVER_URL).subscribe({
      next: response => {
        let legendCount = 0;
        for (const serviceLayer of response.layers ?? []) {
          if (serviceLayer.layerId === undefined) continue;
          const itemId = itemIdByArcgisLayerId.get(serviceLayer.layerId);
          if (!itemId) continue;

          const legendEntries = (serviceLayer.legend ?? [])
            .filter(entry => Boolean(entry.imageData && entry.contentType?.startsWith('image/')))
            .map(entry => ({
              label: entry.label?.trim() || serviceLayer.layerName,
              url: `data:${entry.contentType};base64,${entry.imageData}`,
            }));
          if (legendEntries.length === 0) continue;

          legendCount += legendEntries.length;
          this.updateLayerProperties(itemId, { legendEntries });
        }
        if (legendCount === 0) {
          console.warn('El MapServer de límites del Perú no publicó simbología para la leyenda.');
        }
      },
      error: error => console.error('No se pudo cargar la leyenda del MapServer de límites del Perú.', error),
    });
  }
  /** Agrega el servicio WMS de centros poblados de GeoPerú. */
  private setupGeoperuCcppWmsLayer(): void {
    const map = this._map();
    if (!map) return;

    const config = ControlCapasConfig.GEOPERU_CCPP_WMS_LAYER;
    const source = new OpenLayers.ImageWMS({
      url: config.serviceUrl,
      params: {
        LAYERS: config.layerName,
        VERSION: '1.3.0',
        FORMAT: 'image/png',
        TRANSPARENT: true,
      },
      serverType: 'geoserver',
      projection: 'EPSG:4326',
      ratio: 1,
    });
    source.on('imageloaderror', event => {
      console.error(`No se pudo cargar el servicio WMS "${config.title}".`, event);
    });

    const layer = new OpenLayers.ImageLayer({
      source,
      properties: { title: config.title },
      visible: config.visible,
      zIndex: config.zIndex,
    });
    layer.set('id', config.itemId);
    map.addLayer(layer);
    this.updateLayerInSectionsSignal(config.itemId, layer, config.serviceUrl);
  }
  /** Agrega las subcapas publicadas en el grupo FEN2027 de CENEPRED. */
  private setupCoenFen2027Layers(): void {
    const map = this._map();
    if (!map) return;

    const itemIdByArcgisLayerId = new Map<number, string>();
    for (const group of ControlCapasConfig.COEN_FEN_2027_LAYER_GROUPS) {
      for (const config of group.layers) {
        itemIdByArcgisLayerId.set(config.arcgisLayerId, config.itemId);
        const layerUrl = `${ArcGISRest.COEN_FEN_2027_MAPSERVER_URL}/${config.arcgisLayerId}`;
        const layer = this.arcgisRestService.createMapServerLayer(layerUrl, {
          title: config.label,
          zIndex: 30,
          visible: false,
        });
        layer.set('id', config.itemId);
        map.addLayer(layer);
        this.updateLayerInSectionsSignal(
          config.itemId,
          layer,
          layerUrl
        );
      }
    }

    this.arcgisRestService.getMapServerLegend(ArcGISRest.COEN_FEN_2027_MAPSERVER_URL).subscribe({
      next: response => {
        for (const serviceLayer of response.layers ?? []) {
          if (serviceLayer.layerId === undefined) continue;
          const itemId = itemIdByArcgisLayerId.get(serviceLayer.layerId);
          if (!itemId) continue;

          const legendEntries = (serviceLayer.legend ?? [])
            .filter(entry => Boolean(entry.imageData && entry.contentType?.startsWith('image/')))
            .map(entry => ({
              label: entry.label?.trim() || serviceLayer.layerName,
              url: `data:${entry.contentType};base64,${entry.imageData}`,
            }));
          if (legendEntries.length === 0) continue;

          const simbologiaAntes = GeoLayers.capasConSimbologiaVisible(this.panelSections()).length;
          this.updateLayerProperties(itemId, { legendEntries });
          this.sincronizarLeyendaConCapas(simbologiaAntes);
        }
      },
      error: error => console.error('No se pudo cargar la leyenda del servicio COEN FEN 2027.', error),
    });
  }
  /** Agrega las ortofotos publicadas por IDEP en su carpeta IMAGENES. */
  private setupOrtofotosLayers(): void {
    const map = this._map();
    if (!map) return;

    for (const config of ControlCapasConfig.ORTOFOTOS_LAYER_CONFIGS) {
      const serviceUrl = `${ArcGISRest.IDEP_IMAGENES_MAPSERVER_URL}/${encodeURIComponent(config.serviceName)}/MapServer`;
      const layerUrl = config.subLayerId === undefined ? serviceUrl : `${serviceUrl}/${config.subLayerId}`;
      const layer = this.arcgisRestService.createMapServerLayer(layerUrl, {
        title: config.label,
        zIndex: 35,
        visible: false,
      });
      layer.set('id', config.itemId);
      map.addLayer(layer);
      this.updateLayerInSectionsSignal(
        config.itemId,
        layer,
        layerUrl
      );
    }
  }
  /** Agrega las capas de viviendas rurales, consultando solo el área visible. */
  private setupViviendasRuralesLayers(): void {
    const map = this._map();
    if (!map) return;

    const layers = ControlCapasConfig.VIVIENDAS_RURALES_LAYER_CONFIGS.map(config => ({
      layerId: config.itemId,
      serviceUrl: `${ArcGISRest.VIVIENDAS_RURALES_FEATURE_SERVER_URL}/${config.arcgisLayerId}`,
      layer: this.arcgisRestService.createFeatureServerLayer(
        ArcGISRest.VIVIENDAS_RURALES_FEATURE_SERVER_URL,
        config.arcgisLayerId,
        {
          title: config.title,
          color: config.color,
          zIndex: config.zIndex,
        }
      ),
    }));
    layers.forEach(({ layerId, layer, serviceUrl }) => {
      layer.set('id', layerId);
      map.addLayer(layer);
      this.updateLayerInSectionsSignal(layerId, layer, serviceUrl);
    });

    // El loader cambia su consulta en este umbral; al desplazar, la estrategia bbox carga solo extensiones nuevas.
    const coarseScale = (resolution: number) => resolution >= ArcGISRest.DEFAULT_ARCGIS_FEATURE_COARSE_RESOLUTION;
    let previousCoarseScale = coarseScale(map.getView().getResolution() ?? Infinity);
    map.on('moveend', () => {
      const currentResolution = map.getView().getResolution();
      if (currentResolution === undefined) return;

      const currentCoarseScale = coarseScale(currentResolution);
      if (currentCoarseScale === previousCoarseScale) return;

      previousCoarseScale = currentCoarseScale;
      layers.forEach(({ layer }) => layer.getSource()?.refresh());
    });

  }
  /**
   * Actualiza el `signal` `sections` para asociar una capa de OpenLayers (olLayer)
   * a un `LayerItem` específico dentro de la estructura.
   * @param layerId El ID del `LayerItem` a actualizar.
   * @param olLayer La instancia de capa de OpenLayers a asociar.
   * @param serviceUrl La URL del servicio que publica la capa.
   */
  private updateLayerInSectionsSignal(layerId: string, olLayer: OpenLayers.BaseLayer, serviceUrl: string): void {
    this.sections.update(sections =>
      sections.map(section => this.processSectionForLayerUpdate(section, layerId, olLayer, serviceUrl))
    );
  }
  /**
   * Procesa una sección para actualizar la `olLayer` de una capa específica.
   * @param section La sección a procesar.
   * @param layerId El ID de la capa a actualizar.
   * @param olLayer La instancia de la capa de OpenLayers.
   * @returns La sección actualizada.
   */
  private processSectionForLayerUpdate(
    section: GeoLayers.Section,
    layerId: string,
    olLayer: OpenLayers.BaseLayer,
    serviceUrl: string
  ): GeoLayers.Section {
    const updatedItems = section.items.map(item => {
      // Subsecciones: asociamos la instancia dentro de su array de capas.
      if ('layers' in item) {
        const updatedLayers = this.updateLayersInSubSection(item.layers, layerId, olLayer, serviceUrl);
        return { ...item, layers: updatedLayers };
      }
      // Capas directas de la sección (sin subsección).
      if (item.type === 'layer' && item.id === layerId) {
        return { ...item, olLayer, serviceUrl };
      }
      return item;
    });
    return { ...section, items: updatedItems };
  }
  /**
   * Actualiza la `olLayer` en un array de capas si encuentra una coincidencia de ID.
   * @param layers El array de `LayerItem` a procesar.
   * @param layerId El ID de la capa a actualizar.
   * @param olLayer La instancia de la capa de OpenLayers.
   * @returns El array de capas actualizado.
   */
  private updateLayersInSubSection(
    layers: GeoLayers.LayerItem[],
    layerId: string,
    olLayer: OpenLayers.BaseLayer,
    serviceUrl: string
  ): GeoLayers.LayerItem[] {
    return layers.map(l => (l.id === layerId ? { ...l, olLayer, serviceUrl } : l));
  }
  // Panel y herramientas de capas

  /**
   * Sincroniza la visibilidad y opacidad de las capas de OL con el Signal de secciones.
   */
  private setupLayerSyncEffect(): void {
    effect(() => {
      this.sections().forEach(section => {
        section.items.forEach((item: any) => {
          if ('layers' in item) { // Es una SubSection
            this.processSubSectionLayers(item.layers);
          } else { // Es un LayerItem
            this.processSingleLayerItem(item);
          }
        });
      });
    });
  }
  /**
   * Procesa un LayerItem individual para sincronizar su visibilidad y opacidad con OpenLayers.
   * @param layerItem El LayerItem a procesar.
   */
  private processSingleLayerItem(layerItem: GeoLayers.LayerItem): void {
    if (layerItem.olLayer) {
      layerItem.olLayer.setVisible(layerItem.visible);
      layerItem.olLayer.setOpacity(layerItem.opacity);
    }
  }
  /**
   * Procesa una lista de LayerItems (típicamente de una SubSection) para sincronizar
   * su visibilidad y opacidad con OpenLayers.
   * @param layerItems La lista de LayerItems a procesar.
   */
  private processSubSectionLayers(layerItems: GeoLayers.LayerItem[]): void {
    layerItems.forEach(layerItem => {
      if (layerItem.olLayer) {
        layerItem.olLayer.setVisible(layerItem.visible);
        layerItem.olLayer.setOpacity(layerItem.opacity);
      }
    });
  }
  setLayerVisibility(sectionId: string, layerId: string, visible: boolean) {
    const simbologiaAntes = GeoLayers.capasConSimbologiaVisible(this.panelSections()).length;
    this.updateLayerProperties(layerId, { visible });
    this.sincronizarLeyendaConCapas(simbologiaAntes);
  }
  setLayerOpacity(sectionId: string, layerId: string, opacity: number) {
    this.updateLayerProperties(layerId, { opacity });
  }
  /**
   * Actualiza las propiedades de una capa específica por su ID.
   * @param layerId El ID de la capa a actualizar.
   * @param newProps Un objeto con las nuevas propiedades o una función que devuelve las nuevas propiedades.
   */
  private updateLayerProperties(layerId: string, newProps: Partial<GeoLayers.LayerItem> | ((layer: GeoLayers.LayerItem) => Partial<GeoLayers.LayerItem>)): void {
    this.sections.update(sections => sections.map(section => this.updateSectionItems(section, layerId, newProps)));
  }
  /**
   * Itera sobre los items de una sección para actualizar una capa.
   */
  private updateSectionItems(section: GeoLayers.Section, layerId: string, newProps: Partial<GeoLayers.LayerItem> | ((layer: GeoLayers.LayerItem) => Partial<GeoLayers.LayerItem>)): GeoLayers.Section {
    return {
      ...section,
      items: section.items.map(item => this.updateItem(item, layerId, newProps))
    };
  }
  /**
   * Procesa un item (LayerItem o SubSection) para actualizar una capa.
   */
  private updateItem(item: GeoLayers.LayerItem | any, layerId: string, newProps: Partial<GeoLayers.LayerItem> | ((layer: GeoLayers.LayerItem) => Partial<GeoLayers.LayerItem>)): GeoLayers.LayerItem | any {
    if ('layers' in item) { // Es una SubSection
      return {
        ...item,
        layers: item.layers.map((l: GeoLayers.LayerItem) => this.applyLayerUpdate(l, layerId, newProps))
      };
    } else if (item.type === 'layer') { // Es un LayerItem
      return this.applyLayerUpdate(item, layerId, newProps);
    }
    return item;
  }
  /**
   * Aplica la actualización a una capa si su ID coincide.
   */
  private applyLayerUpdate(layer: GeoLayers.LayerItem, layerId: string, newProps: Partial<GeoLayers.LayerItem> | ((layer: GeoLayers.LayerItem) => Partial<GeoLayers.LayerItem>)): GeoLayers.LayerItem {
    if (layer.id !== layerId) {
      return layer;
    }
    // Las capas bloqueadas (en desarrollo) no pueden modificarse desde la UI.
    if (layer.disabled) {
      return layer;
    }
    const propsToApply = typeof newProps === 'function' ? newProps(layer) : newProps;
    return { ...layer, ...propsToApply };
  }

  /**
   * Alterna la herramienta activa del sidebar. Si se hace clic en la misma, se cierra.
   * @param toolId Identificador de la herramienta (ej: 'layers')
   */
  toggleSidebarTool(toolId: string): void {
    this.activeSidebarTools.update(tools => {
      const newTools = new Set(tools);
      if (newTools.has(toolId)) {
        newTools.delete(toolId);
      } else {
        newTools.add(toolId);
      }
      return newTools;
    });
  }
  /** Alterna la ventana flotante de la leyenda (botón "Leyenda" del sidebar). */
  toggleLeyenda(): void {
    // Es una acción manual: la ventana deja de considerarse "abierta sola".
    this.leyendaAbiertaAutomaticamente = false;
    this.leyendaVisible.update(v => !v);
  }
  /** Cierra la ventana flotante de la leyenda (botón X de la propia ventana). */
  closeLeyenda(): void {
    this.leyendaAbiertaAutomaticamente = false;
    this.leyendaVisible.set(false);
  }
  /**
   * Sincroniza la ventana flotante de la leyenda con el panel de capas: aparece
   * sola cuando el usuario enciende una capa con simbología (para que no tenga
   * que buscar el botón "Leyenda" del menú) y se oculta cuando se apaga la
   * última, para no dejar un panel vacío sobre el mapa. Debe invocarse justo
   * después de aplicar el cambio de visibilidad sobre `sections`.
   * @param simbologiaAntes Capas con simbología visible antes del cambio.
   */
  private sincronizarLeyendaConCapas(simbologiaAntes: number): void {
    const simbologiaAhora = GeoLayers.capasConSimbologiaVisible(this.panelSections()).length;
    switch (GeoLayers.sincroniaLeyenda(simbologiaAntes, simbologiaAhora, this.leyendaAbiertaAutomaticamente)) {
      case 'abrir':
        this.leyendaVisible.set(true);
        this.leyendaAbiertaAutomaticamente = true;
        break;
      case 'cerrar':
        this.closeLeyenda();
        break;
    }
  }
  // Navegacion del mapa

  cambiarMapaBase(tipoMapaBase: GeoLayers.TipoMapaBase): void {
    this.baseLayerType.set(tipoMapaBase);
    if (!this.satelliteLayer || !this.streetsLayer) {
      return;
    }
    switch (tipoMapaBase) {
      case 'satellite':
        this.satelliteLayer.setVisible(true);
        this.streetsLayer.setVisible(false);
        break;
      case 'streets':
        this.satelliteLayer.setVisible(false);
        this.streetsLayer.setVisible(true);
        break;
      case 'topo':
      case 'blanco':
        this.satelliteLayer.setVisible(false);
        this.streetsLayer.setVisible(false);
        break;
    }
  }
  /**
   * Centra y acerca el mapa al área geográfica configurada con un vuelo animado.
   */
  goToCoordinates(lat: number, lon: number, zoom: number, duration = 2200, onComplete?: (complete: boolean) => void): void {
    const map = this._map();
    if (!map) return;

    const view = map.getView();
    const currentCenter = view.getCenter()!;
    const destination = OpenLayers.fromLonLat([lon, lat]);

    // Calculamos la distancia para decidir si hacer un "zoom out" drástico o no.
    // Una distancia mayor a 500km (500000m) justifica el zoom out.
    const distance = OpenLayers.getDistance(currentCenter, destination);

    const completeCallback = (complete: boolean) => {
      if (complete && onComplete) this.zone.run(() => onComplete(complete));
    };

    if (distance > 500000) { // Si estamos lejos, hacemos un zoom out primero
      const peruCenter = OpenLayers.fromLonLat([-75, -10]); // Centro aproximado de Perú
      const zoomOutDuration = duration * 0.4; // 40% de la duración total para el zoom out
      const zoomInDuration = duration * 0.6;  // 60% de la duración total para el zoom in

      // Primera animación: zoom out a una vista más amplia centrada en Perú
      view.animate({
        center: peruCenter,
        zoom: 4, // Zoom a nivel continental para mostrar Perú
        duration: zoomOutDuration,
        easing: easeOut
      }, () => {
        // Segunda animación: zoom a la ubicación de destino
        view.animate({
          center: destination,
          zoom,
          duration: zoomInDuration,
          easing: easeOut
        }, completeCallback);
      });
    } else { // Si estamos cerca, solo nos movemos
      view.animate({ center: destination, zoom, duration, easing: easeOut }, completeCallback);
    }
  }
  /** Restaura la vista inicial de Perú al pulsar el botón "Mapa Completo". */
  goToInitialView(duration = MapConfig.ANIMATION_DURATION / 2): void {
    const map = this._map();
    if (!map) return;
    const view = map.getView();
    view.animate({
      center: OpenLayers.fromLonLat(MapConfig.INITIAL_CENTER, view.getProjection()),
      zoom: MapConfig.INITIAL_ZOOM,
      duration,
      easing: easeOut,
    });
  }
  // Busqueda y resaltado

  /** Encuadra y resalta una geometría devuelta por ArcGIS REST. */
  fitToEsriGeometry(
    geometry: EsriJSONGeometry,
    sourceProjection: 'EPSG:4326' | 'EPSG:3857' = 'EPSG:3857'
  ): boolean {
    const map = this._map();
    if (!map || !geometry) return false;

    const view = map.getView();
    const geometryEnVista = new EsriJSON().readGeometry(geometry, {
      dataProjection: sourceProjection,
      featureProjection: view.getProjection(),
    });
    const extent = geometryEnVista.getExtent();
    if (OpenLayers.isEmpty(extent) || !extent.every(Number.isFinite)) return false;

    this.clearAdministrativeSearchHighlight();
    const feature = new OpenLayers.Feature({ geometry: geometryEnVista });
    feature.set('highlightKind', 'administrative-search');
    this.highlightLayer?.getSource()?.addFeature(feature);

    view.fit(extent, {
      duration: MapConfig.ANIMATION_DURATION,
      padding: [60, 60, 60, 60],
    });
    return true;
  }
  /** Retira solo el resaltado amarillo de la búsqueda administrativa. */
  clearAdministrativeSearchHighlight(): void {
    const source = this.highlightLayer?.getSource();
    source?.getFeatures()
      .filter((feature: OpenLayers.Feature) => feature.get('highlightKind') === 'administrative-search')
      .forEach((feature: OpenLayers.Feature) => source.removeFeature(feature));
  }
  /** Configura la capa que resalta geometrías encontradas. */
  private setupHighlightLayer(): void {
    const map = this._map();
    if (!map) return;
    this.highlightLayer = new OpenLayers.VectorLayer({
      source: new OpenLayers.VectorSource(),
      // Estilo según el tipo de geometría:
      // - Líneas (vías): trazo ámbar sólido sobre un halo translúcido más ancho,
      //   para que la vía encontrada destaque claramente sobre la cartografía.
      // - Polígonos (lotes, habilitaciones): borde y relleno azules.
      style: feature => {
        if (feature.get('highlightKind') === 'administrative-search') {
          return [
            new OpenLayers.Style({
              stroke: new OpenLayers.Stroke({ color: 'rgba(255, 214, 0, 0.65)', width: 15 }),
            }),
            new OpenLayers.Style({
              stroke: new OpenLayers.Stroke({ color: '#3b2f00', width: 8 }),
            }),
            new OpenLayers.Style({
              stroke: new OpenLayers.Stroke({ color: '#fff200', width: 4 }),
              fill: new OpenLayers.Fill({ color: 'rgba(255, 230, 0, 0.28)' }),
            }),
          ];
        }
        const geometryType = feature.getGeometry()?.getType();
        if (geometryType === 'LineString' || geometryType === 'MultiLineString') {
          return [
            new OpenLayers.Style({ stroke: new OpenLayers.Stroke({ color: 'rgba(255, 193, 7, 0.45)', width: 12 }) }),
            new OpenLayers.Style({ stroke: new OpenLayers.Stroke({ color: '#ff8f00', width: 5 }) }),
          ];
        }
        // Puntos (centroides de áreas recreativas): un estilo con `stroke` y
        // `fill` NO dibuja nada sobre un Point, así que las áreas de las que
        // solo se conoce su centroide se señalan con un círculo azul.
        if (geometryType === 'Point' || geometryType === 'MultiPoint') {
          return new OpenLayers.Style({
            image: new OpenLayers.Circle({
              radius: 10,
              fill: new OpenLayers.Fill({ color: 'rgba(72, 173, 229, 0.25)' }),
              stroke: new OpenLayers.Stroke({ color: '#48ade5', width: 3 }),
            }),
          });
        }
        return new OpenLayers.Style({
          stroke: new OpenLayers.Stroke({
            color: '#48ade5',
            width: 3,
          }),
          fill: new OpenLayers.Fill({
            color: 'rgba(72, 173, 229, 0.2)',
          }),
        });
      },
      zIndex: 1000, // Asegura que esté por encima de otras capas
    });
    map.addLayer(this.highlightLayer);
  }

}
