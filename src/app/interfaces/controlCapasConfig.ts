import { LayerItem, Section, SubSection } from './geoLayers';
import {
  ARCGIS_WMS_SERVICES,
  GEOSERVER_WMS_SERVICES,
} from '../config/cartographic-services.config';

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

export const VIVIENDAS_RURALES_LAYER_CONFIGS = [
  {
    arcgisLayerId: 1,
    itemId: 'viviendas-rurales-agua-con-acceso',
    group: 'agua',
    title: 'Viviendas rurales con acceso a agua',
    label: 'Con acceso a agua',
    color: '#16803c',
    zIndex: 20,
  },
  {
    arcgisLayerId: 2,
    itemId: 'viviendas-rurales-agua-sin-acceso',
    group: 'agua',
    title: 'Viviendas rurales sin acceso a agua',
    label: 'Sin acceso a agua',
    color: '#dc2626',
    zIndex: 21,
  },
  {
    arcgisLayerId: 4,
    itemId: 'viviendas-rurales-alcantarillado-con-acceso',
    group: 'alcantarillado',
    title: 'Viviendas rurales con acceso a alcantarillado',
    label: 'Con acceso a alcantarillado',
    color: '#2563eb',
    zIndex: 22,
  },
  {
    arcgisLayerId: 5,
    itemId: 'viviendas-rurales-alcantarillado-sin-acceso',
    group: 'alcantarillado',
    title: 'Viviendas rurales sin acceso a alcantarillado',
    label: 'Sin acceso a alcantarillado',
    color: '#f97316',
    zIndex: 23,
  },
] as const;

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

type IdepWmsLayerDefinition = readonly [id: number, title: string, visible?: boolean];

const idepWmsLayers = (
  scale: '100k' | '500k',
  serviceUrl: string,
  zIndex: number,
  definitions: readonly IdepWmsLayerDefinition[]
) => definitions.map(([id, title, visible = false]) => ({
  itemId: `idep-peru-${scale}-${id}`,
  title,
  serviceUrl,
  layerName: String(id),
  zIndex,
  visible,
  showInLegend: false,
}));

export const IDEP_PERU_100K_WMS_LAYERS = idepWmsLayers(
  '100k',
  ARCGIS_WMS_SERVICES.peru100k.serviceUrl,
  36,
  [
    [1, 'Curva de nivel'],
    [2, 'Cota'],
    [4, 'Río área'],
    [5, 'Lago y laguna'],
    [6, 'Río lineal'],
    [8, 'Casco urbano'],
    [9, 'Edificaciones'],
    [11, 'Vía férrea'],
    [12, 'Túnel vial'],
    [13, 'Puente'],
    [14, 'Camino de herradura'],
    [15, 'Camino carrozable'],
    [16, 'Calle'],
    [17, 'Vías línea'],
    [18, 'Toponimia'],
  ]
);

export const IDEP_PERU_500K_WMS_LAYERS = idepWmsLayers(
  '500k',
  ARCGIS_WMS_SERVICES.peru500k.serviceUrl,
  37,
  [
    [1, 'Vías de transporte'],
    [2, 'Helipuerto'],
    [3, 'Campo de aterrizaje'],
    [4, 'Aeródromo'],
    [5, 'Aeropuerto'],
    [6, 'Puerto'],
    [7, 'Muelle'],
    [9, 'Oleoducto'],
    [10, 'Línea de gasoducto'],
    [11, 'Centro minero'],
    [13, 'Isla'],
    [14, 'Lagos y lagunas'],
    [15, 'Ríos navegables'],
    [16, 'Ríos y quebradas'],
    [17, 'Rocas Flor Agua'],
    [19, 'Curvas de nivel'],
    [20, 'Cota'],
    [21, 'Señal geodésica'],
    [23, 'Área urbana'],
    [24, 'Faro'],
    [25, 'Restos arqueológicos'],
    [26, 'Centros poblados'],
    [27, 'Capital distrital'],
    [28, 'Capital provincial'],
    [29, 'Capital departamental'],
    [31, 'Abra'],
    [32, 'Cerro'],
    [33, 'Cordillera'],
    [34, 'Loma'],
    [35, 'Nevado'],
    [36, 'Volcán'],
    [37, 'Punta'],
    [38, 'Pampa'],
  ]
);

export const IDEP_WMS_LAYER_CONFIGS = [
  ...IDEP_PERU_100K_WMS_LAYERS,
  ...IDEP_PERU_500K_WMS_LAYERS,
];

export const COEN_FEN_2027_LAYER_GROUPS = [
  {
    id: 'comision-fen',
    title: 'COMISIÓN FEN',
    layers: [
      {
        arcgisLayerId: 59,
        itemId: 'coen-fen-2027-manzanas-riesgo-inundacion',
        label: 'Manzanas por nivel de riesgo de inundación',
      },
      {
        arcgisLayerId: 60,
        itemId: 'coen-fen-2027-manzanas-expuestas-fenc-2017',
        label: 'Manzanas expuestas a inundaciones FENC 2017',
      },
    ],
  },
  {
    id: 'callao',
    title: 'CALLAO',
    layers: [
      {
        arcgisLayerId: 56,
        itemId: 'coen-fen-2027-callao-intervenciones',
        label: 'Intervenciones',
      },
      {
        arcgisLayerId: 55,
        itemId: 'coen-fen-2027-callao-intervenciones-tramos',
        label: 'Intervenciones tramos',
      },
    ],
  },
  {
    id: 'cenepred',
    title: 'CENEPRED',
    layers: [
      {
        arcgisLayerId: 52,
        itemId: 'coen-fen-2027-infraestructura-critica',
        label: 'Infraestructura crítica',
      },
    ],
  },
  {
    id: 'indeci',
    title: 'INDECI',
    layers: [
      {
        arcgisLayerId: 31,
        itemId: 'coen-fen-2027-almacenes-nacionales',
        label: 'Almacenes Nacionales 2027',
      },
    ],
  },
  {
    id: 'vivienda',
    title: 'Vivienda',
    layers: [
      {
        arcgisLayerId: 51,
        itemId: 'coen-fen-2027-vivienda-intervenciones',
        label: 'Intervenciones',
      },
      {
        arcgisLayerId: 22,
        itemId: 'coen-fen-2027-vivienda-intervenciones-2027',
        label: 'Intervenciones 2027',
      },
    ],
  },
  {
    id: 'ana',
    title: 'ANA',
    layers: [
      {
        arcgisLayerId: 24,
        itemId: 'coen-fen-2027-puntos-criticos-tramos',
        label: 'Puntos criticos tramos 2027',
      },
      {
        arcgisLayerId: 25,
        itemId: 'coen-fen-2027-puntos-criticos',
        label: 'Puntos críticos 2027',
      },
    ],
  },
] as const;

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

const capasViviendasRurales = (group: 'agua' | 'alcantarillado'): LayerItem[] =>
  VIVIENDAS_RURALES_LAYER_CONFIGS
    .filter(layer => layer.group === group)
    .map(layer => capa(layer.itemId, layer.label, {
      showInLegend: true,
      legendColor: layer.color,
    }));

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
    id: 'viviendasRurales',
    title: 'VIVIENDAS RURALES',
    expanded: true,
    items: [
      subseccion('viviendasRuralesAgua', 'ACCESO A AGUA', capasViviendasRurales('agua'), true),
      subseccion(
        'viviendasRuralesAlcantarillado',
        'ACCESO A ALCANTARILLADO',
        capasViviendasRurales('alcantarillado'),
        true
      ),
    ],
  },
  {
    id: 'coenFen2027',
    title: 'FEN2027',
    expanded: false,
    items: COEN_FEN_2027_LAYER_GROUPS.map(group =>
      subseccion(
        group.id,
        group.title,
        group.layers.map(layer => capa(layer.itemId, layer.label, { showInLegend: true })),
        false
      )
    ),
  },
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
    id: 'centrosPoblados',
    title: 'CENTROS POBLADOS',
    expanded: false,
    items: [
      capa(GEOPERU_CCPP_WMS_LAYER.itemId, GEOPERU_CCPP_WMS_LAYER.title, {
        visible: GEOPERU_CCPP_WMS_LAYER.visible,
        showInLegend: true,
        serviceUrl: GEOPERU_CCPP_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_CCPP_WMS_LAYER.legendUrl,
      }),
    ],
  },
  {
    id: 'cartografiaIdep',
    title: 'CARTOGRAFÍA IDEP',
    expanded: false,
    items: [
      subseccion(
        'idepPeru100k',
        'PERÚ 1:100 000',
        IDEP_PERU_100K_WMS_LAYERS.map(layer =>
          capa(layer.itemId, layer.title, {
            visible: layer.visible,
            showInLegend: layer.showInLegend,
            serviceUrl: layer.serviceUrl,
          })
        ),
        false
      ),
      subseccion(
        'idepPeru500k',
        'PERÚ 1:500 000',
        IDEP_PERU_500K_WMS_LAYERS.map(layer =>
          capa(layer.itemId, layer.title, {
            visible: layer.visible,
            showInLegend: layer.showInLegend,
            serviceUrl: layer.serviceUrl,
          })
        ),
        false
      ),
    ],
  },
  {
    id: 'regionesNaturales',
    title: 'REGIONES NATURALES',
    expanded: false,
    items: [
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
    ],
  },
];

export const LAYER_PANEL_SECTIONS: Section[] = PANEL_BASE;
