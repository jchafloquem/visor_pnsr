import { LayerItem, Section, SubSection } from './geoLayers';
import { GEOSERVER_WMS_SERVICES } from '../config/cartographic-services.config';

/* ------------------------------------------------------------------------- */
/*  Fábricas declarativas                                                     */
/* ------------------------------------------------------------------------- */

/** Propiedades opcionales al declarar una capa (lo omitido toma el valor por defecto). */
type CapaOpciones = Partial<
  Pick<LayerItem, 'visible' | 'opacity' | 'showInLegend' | 'disabled' | 'legendColor' | 'legendUrl' | 'serviceUrl'>
>;

/**
 * Crea una capa del panel aplicando los valores por defecto
 * (`visible: false`, `opacity: 1`, `showInLegend: false`), de modo que cada
 * entrada solo declara aquello que se desvía del estándar.
 *
 * Las capas sin `id` se declaran automáticamente como `disabled`.
 */
const capa = (id: string, label: string, opciones: CapaOpciones = {}): LayerItem => ({
  type: 'layer',
  id,
  label,
  visible: false,
  opacity: 1,
  showInLegend: false,
  disabled: id === '' ? true : false,
  ...opciones,
});

export interface PeruLimitsLayerConfig {
  itemId: string;
  label: string;
  serviceUrl: string;
  layerName: string;
  legendUrl: string;
  zIndex: number;
  serverType?: 'carmentaserver' | 'geoserver' | 'mapserver' | 'qgis';
  visible?: boolean;
}

export const PERU_ADMINISTRATIVE_LAYER_IDS = {
  departments: 6,
  provinces: 7,
  districts: 8,
} as const;

export const GEOPERU_DEPARTMENTS_WMS_LAYER = {
  itemId: 'limites-departamentos',
  label: 'Departamentos',
  ...GEOSERVER_WMS_SERVICES.geoperuDepartments,
  zIndex: 42,
  visible: true,
} as const satisfies PeruLimitsLayerConfig;

export const GEOPERU_PROVINCES_WMS_LAYER = {
  itemId: 'limites-provincias',
  label: 'Provincias',
  ...GEOSERVER_WMS_SERVICES.geoperuProvinces,
  zIndex: 43,
  visible: false,
} as const satisfies PeruLimitsLayerConfig;

export const GEOPERU_DISTRICTS_WMS_LAYER = {
  itemId: 'limites-distritos',
  label: 'Distritos',
  ...GEOSERVER_WMS_SERVICES.geoperuDistricts,
  zIndex: 44,
  visible: false,
} as const satisfies PeruLimitsLayerConfig;

export const PERU_LIMITS_LAYER_CONFIGS: readonly PeruLimitsLayerConfig[] = [
  GEOPERU_DEPARTMENTS_WMS_LAYER,
  GEOPERU_PROVINCES_WMS_LAYER,
  GEOPERU_DISTRICTS_WMS_LAYER,
];

export const GEOPERU_CCPP_WMS_LAYER = {
  itemId: 'centros-poblados-censo-2025',
  title: 'Centros poblados (Censo 2025)',
  ...GEOSERVER_WMS_SERVICES.geoperuPopulationCenters,
  visible: false,
  zIndex: 40,
} as const;

export const GEOPERU_REGIONS_WMS_LAYER = {
  itemId: 'regiones-naturales',
  title: 'Regiones naturales',
  ...GEOSERVER_WMS_SERVICES.geoperuNaturalRegions,
  visible: false,
  opacity: 0.5,
  zIndex: 41,
} as const;

export const GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER = {
  itemId: 'susceptibilidad-inundaciones-elnino',
  title: 'Susceptibilidad a inundaciones por lluvias (El Niño)',
  ...GEOSERVER_WMS_SERVICES.geoperuElNinoFloodSusceptibility,
  visible: false,
  zIndex: 45,
} as const;

export interface OrtofotoLayerConfig {
  serviceName: string;
  itemId: string;
  label: string;
  level: 'departamento' | 'provincia' | 'distrito' | 'otros';
  subLayerId?: number;
}

export const ORTOFOTOS_LAYER_CONFIGS: readonly OrtofotoLayerConfig[] = [
  {
    serviceName: 'GDR_CASMA',
    itemId: 'ortofoto-casma',
    label: 'CASMA',
    level: 'provincia',
    subLayerId: 0,
  },
  {
    serviceName: 'ORTOFOTO_ANTARTICO',
    itemId: 'ortofoto-antartico',
    label: 'ANTÁRTICO',
    level: 'otros',
  },
  {
    serviceName: 'ORTOFOTO_AREQUIPA',
    itemId: 'ortofoto-arequipa',
    label: 'AREQUIPA',
    level: 'departamento',
  },
  {
    serviceName: 'ORTOFOTO_CARAL',
    itemId: 'ortofoto-caral',
    label: 'CARAL',
    level: 'distrito',
  },
  {
    serviceName: 'ORTOFOTO_CARHUAZ',
    itemId: 'ortofoto-carhuaz',
    label: 'CARHUAZ',
    level: 'provincia',
  },
  {
    serviceName: 'ORTOFOTO_CAÑETE',
    itemId: 'ortofoto-canete',
    label: 'CAÑETE',
    level: 'provincia',
  },
  {
    serviceName: 'ORTOFOTO_FERRAZ',
    itemId: 'ortofoto-ferraz',
    label: 'FERRAZ',
    level: 'otros',
  },
  {
    serviceName: 'ORTOFOTO_HUANCAYO',
    itemId: 'ortofoto-huancayo',
    label: 'HUANCAYO',
    level: 'provincia',
  },
  {
    serviceName: 'ORTOFOTO_HUARAZ',
    itemId: 'ortofoto-huaraz',
    label: 'HUARAZ',
    level: 'provincia',
  },
  {
    serviceName: 'ORTOFOTO_ICA',
    itemId: 'ortofoto-ica',
    label: 'ICA',
    level: 'departamento',
  },
  {
    serviceName: 'ORTOFOTO_ILO',
    itemId: 'ortofoto-ilo',
    label: 'ILO',
    level: 'provincia',
  },
  {
    serviceName: 'ORTOFOTO_LURÍN',
    itemId: 'ortofoto-lurin',
    label: 'LURÍN',
    level: 'distrito',
  },
  {
    serviceName: 'ORTOFOTO_MACHU_PICHU',
    itemId: 'ortofoto-machu-pichu',
    label: 'MACHU PICCHU',
    level: 'distrito',
  },
  {
    serviceName: 'ORTOFOTO_NASCA',
    itemId: 'ortofoto-nasca',
    label: 'NASCA',
    level: 'provincia',
  },
  {
    serviceName: 'ORTOFOTO_PUENTE_PIEDRA',
    itemId: 'ortofoto-puente-piedra',
    label: 'PUENTE PIEDRA',
    level: 'distrito',
  },
  {
    serviceName: 'ORTOFOTO_PUNO',
    itemId: 'ortofoto-puno',
    label: 'PUNO',
    level: 'departamento',
  },
  {
    serviceName: 'ORTOFOTO_SAN_CLEMENTE',
    itemId: 'ortofoto-san-clemente',
    label: 'SAN CLEMENTE',
    level: 'distrito',
  },
  {
    serviceName: 'ORTOFOTO_TACNA',
    itemId: 'ortofoto-tacna',
    label: 'TACNA',
    level: 'departamento',
  },
  {
    serviceName: 'ORTOFOTO_TINGO_MARÍA',
    itemId: 'ortofoto-tingo-maria',
    label: 'TINGO MARÍA',
    level: 'distrito',
  },
  {
    serviceName: 'ORTOFOTO_TRUJILLO',
    itemId: 'ortofoto-trujillo',
    label: 'TRUJILLO',
    level: 'provincia',
  },
  {
    serviceName: 'ORTOFOTO_TUMBES',
    itemId: 'ortofoto-tumbes',
    label: 'TUMBES',
    level: 'departamento',
  },
] as const;

const ORTOFOTO_LEVEL_GROUPS = [
  { id: 'ortofotos-departamentos', title: 'DEPARTAMENTOS', level: 'departamento' },
  { id: 'ortofotos-provincias', title: 'PROVINCIAS', level: 'provincia' },
  { id: 'ortofotos-distritos', title: 'DISTRITOS', level: 'distrito' },
  { id: 'ortofotos-otras-zonas', title: 'OTRAS ZONAS', level: 'otros' },
] as const;

/** Crea una subsección plegable con sus capas. */
const subseccion = (
  id: string,
  title: string,
  layers: LayerItem[],
  expanded = false,
  opciones: Partial<Pick<SubSection, 'subtitle'>> = {}
): SubSection => ({
  type: 'subsection',
  id,
  title,
  expanded,
  layers,
  ...opciones,
});

/* ------------------------------------------------------------------------- */
/*  Estructura del panel                                                       */
/* ------------------------------------------------------------------------- */

const PANEL_BASE: Section[] = [
  {
    id: 'ortofotos',
    title: 'ORTOFOTOS',
    expanded: false,
    items: ORTOFOTO_LEVEL_GROUPS.map(group =>
      subseccion(
        group.id,
        group.title,
        ORTOFOTOS_LAYER_CONFIGS
          .filter(layer => layer.level === group.level)
          .map(layer => capa(layer.itemId, layer.label)),
        false
      )
    ),
  },
  {
    id: 'limitesPeru',
    title: 'LÍMITES DEL PERÚ',
    expanded: false,
    items: [
      capa(GEOPERU_DEPARTMENTS_WMS_LAYER.itemId, GEOPERU_DEPARTMENTS_WMS_LAYER.label, {
        visible: GEOPERU_DEPARTMENTS_WMS_LAYER.visible,
        showInLegend: false,
        serviceUrl: GEOPERU_DEPARTMENTS_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_DEPARTMENTS_WMS_LAYER.legendUrl,
      }),
      capa(GEOPERU_PROVINCES_WMS_LAYER.itemId, GEOPERU_PROVINCES_WMS_LAYER.label, {
        visible: GEOPERU_PROVINCES_WMS_LAYER.visible,
        showInLegend: false,
        serviceUrl: GEOPERU_PROVINCES_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_PROVINCES_WMS_LAYER.legendUrl,
      }),
      capa(GEOPERU_DISTRICTS_WMS_LAYER.itemId, GEOPERU_DISTRICTS_WMS_LAYER.label, {
        visible: GEOPERU_DISTRICTS_WMS_LAYER.visible,
        showInLegend: false,
        serviceUrl: GEOPERU_DISTRICTS_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_DISTRICTS_WMS_LAYER.legendUrl,
      }),
      capa(GEOPERU_CCPP_WMS_LAYER.itemId, GEOPERU_CCPP_WMS_LAYER.title, {
        visible: GEOPERU_CCPP_WMS_LAYER.visible,
        showInLegend: false,
        serviceUrl: GEOPERU_CCPP_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_CCPP_WMS_LAYER.legendUrl,
      }),
      capa(GEOPERU_REGIONS_WMS_LAYER.itemId, GEOPERU_REGIONS_WMS_LAYER.title, {
        visible: GEOPERU_REGIONS_WMS_LAYER.visible,
        opacity: GEOPERU_REGIONS_WMS_LAYER.opacity,
        showInLegend: true,
        serviceUrl: GEOPERU_REGIONS_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_REGIONS_WMS_LAYER.legendUrl,
      }),
    ],
  },
  {
    id: 'riesgosNaturales',
    title: 'RIESGOS NATURALES',
    expanded: false,
    items: [
      capa(
        GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER.itemId,
        GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER.title,
        {
          visible: GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER.visible,
          showInLegend: true,
          serviceUrl: GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER.serviceUrl,
          legendUrl: GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER.legendUrl,
        }
      ),
    ],
  },
];

export const LAYER_PANEL_SECTIONS: Section[] = PANEL_BASE;
