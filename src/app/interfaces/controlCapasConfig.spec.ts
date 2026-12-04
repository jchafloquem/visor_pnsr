import {
  COEN_FEN_2027_LAYER_GROUPS,
  GEOPERU_CCPP_WMS_LAYER,
  GEOPERU_REGIONS_WMS_LAYER,
  IDEP_PERU_100K_WMS_LAYERS,
  IDEP_PERU_500K_WMS_LAYERS,
  IDEP_WMS_LAYER_CONFIGS,
  LAYER_PANEL_SECTIONS,
  ORTOFOTOS_LAYER_CONFIGS,
  PERU_LIMITS_LAYER_CONFIGS,
  VIVIENDAS_RURALES_LAYER_CONFIGS,
} from './controlCapasConfig';
import type { LayerItem, SubSection } from './geoLayers';

/**
 * `controlCapasConfig.ts` declara la estructura completa del panel de capas del
 * visor mediante las fábricas `capa()` y `subseccion()`. Estas pruebas fijan las
 * reglas de las que depende el panel:
 *
 *  1. Los valores por defecto de toda capa del panel (apagada, opacidad 1),
 *     de modo que cada entrada solo declara aquello que se desvía.
 *  2. La coherencia entre el panel y las capas que aún tienen fuente activa:
 *     ArcGIS REST.
 */

/** Capas directas y de subsecciones de todas las secciones del panel. */
const capasDelPanel = (): LayerItem[] =>
  LAYER_PANEL_SECTIONS.flatMap(seccion =>
    seccion.items.flatMap(item => ('layers' in item ? item.layers : [item]))
  );

/** Todas las subsecciones del panel. */
const subsecciones = (): SubSection[] =>
  LAYER_PANEL_SECTIONS.flatMap(s => s.items.filter((i): i is SubSection => 'layers' in i));

describe('controlCapasConfig · valores por defecto', () => {
  it('toda capa nace apagada y con opacidad 1 salvo que se declare lo contrario', () => {
    expect(capasDelPanel().length).toBeGreaterThan(0);
    for (const layer of capasDelPanel()) {
      expect(layer.type).toBe('layer');
      expect(layer.opacity).toBe(
        layer.id === GEOPERU_REGIONS_WMS_LAYER.itemId ? 0.5 : 1
      );
      expect(typeof layer.visible).toBe('boolean');
      expect(typeof layer.showInLegend).toBe('boolean');
    }
  });

  it('aplica la visibilidad configurada de forma independiente para cada límite político', () => {
    for (const config of PERU_LIMITS_LAYER_CONFIGS) {
      expect(capasDelPanel().find(layer => layer.id === config.itemId)?.visible)
        .toBe(config.visible ?? false);
    }
    expect(VIVIENDAS_RURALES_LAYER_CONFIGS.every(layer =>
      !capasDelPanel().find(item => item.id === layer.itemId)?.visible
    )).toBe(true);
  });

  it('ninguna capa del panel tiene el identificador vacío', () => {
    // La fábrica marca `disabled` cuando el id viene vacío: hoy no debe pasar.
    for (const layer of capasDelPanel()) {
      expect(layer.id).not.toBe('');
      expect(layer.id.trim()).toBe(layer.id);
      expect(layer.label.trim()).not.toBe('');
    }
  });
});
describe('controlCapasConfig · estructura del panel', () => {
  it('expone secciones con título y contenido', () => {
    for (const seccion of LAYER_PANEL_SECTIONS) {
      expect(seccion.title.trim()).not.toBe('');
      expect(seccion.items.length).toBeGreaterThan(0);
      expect(typeof seccion.expanded).toBe('boolean');
    }
  });

  it('mantiene el orden de secciones declarado', () => {
    expect(LAYER_PANEL_SECTIONS.map(s => s.id)).toEqual([
      'viviendasRurales',
      'coenFen2027',
      'ortofotos',
      'centrosPoblados',
      'cartografiaIdep',
      'regionesNaturales',
      'limitesPeru',
    ]);
  });

  it('no repite identificadores de sección ni de subsección', () => {
    const idsSeccion = LAYER_PANEL_SECTIONS.map(s => s.id);
    expect(new Set(idsSeccion).size).toBe(idsSeccion.length);

    const idsSubseccion = subsecciones().map(s => s.id);
    expect(new Set(idsSubseccion).size).toBe(idsSubseccion.length);
  });

  it('no deja subsecciones vacías', () => {
    for (const sub of subsecciones()) {
      expect(sub.layers.length).toBeGreaterThan(0);
      expect(typeof sub.expanded).toBe('boolean');
    }
  });
});
describe('controlCapasConfig · coherencia con los servicios del mapa', () => {
  it('solo publica capas de servicios con fuente activa', () => {
    const idsServicios = new Set([
      ...PERU_LIMITS_LAYER_CONFIGS.map(layer => layer.itemId),
      ...VIVIENDAS_RURALES_LAYER_CONFIGS.map(layer => layer.itemId),
      ...COEN_FEN_2027_LAYER_GROUPS.flatMap(group => group.layers.map(layer => layer.itemId)),
      ...ORTOFOTOS_LAYER_CONFIGS.map(layer => layer.itemId),
      GEOPERU_CCPP_WMS_LAYER.itemId,
      ...IDEP_WMS_LAYER_CONFIGS.map(layer => layer.itemId),
      GEOPERU_REGIONS_WMS_LAYER.itemId,
    ]);
    expect(capasDelPanel().every(layer => idsServicios.has(layer.id))).toBe(true);
    expect(PERU_LIMITS_LAYER_CONFIGS).toHaveLength(3);
    expect(capasDelPanel().filter(layer => idsServicios.has(layer.id))).toHaveLength(idsServicios.size);
  });

  it('registra el WMS de centros poblados en su propia sección', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'centrosPoblados');

    expect(section?.title).toBe('CENTROS POBLADOS');
    expect(section?.items).toEqual([
      expect.objectContaining({
        id: GEOPERU_CCPP_WMS_LAYER.itemId,
        label: GEOPERU_CCPP_WMS_LAYER.title,
        visible: false,
        serviceUrl: GEOPERU_CCPP_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_CCPP_WMS_LAYER.legendUrl,
      }),
    ]);
  });

  it('registra el WMS de regiones naturales en el control de capas', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'regionesNaturales');

    expect(section?.title).toBe('REGIONES NATURALES');
    expect(section?.items).toEqual([
      expect.objectContaining({
        id: GEOPERU_REGIONS_WMS_LAYER.itemId,
        label: GEOPERU_REGIONS_WMS_LAYER.title,
        visible: false,
        opacity: 0.5,
        serviceUrl: GEOPERU_REGIONS_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_REGIONS_WMS_LAYER.legendUrl,
      }),
    ]);
  });

  it('registra los mapas WMS IDEP separados y apagados al inicio', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'cartografiaIdep');
    const groups = section?.items.filter((item): item is SubSection => 'layers' in item);
    const panelLayers = groups?.flatMap(group => group.layers);

    expect(section?.title).toBe('CARTOGRAFÍA IDEP');
    expect(groups?.map(group => group.title)).toEqual(['PERÚ 1:100 000', 'PERÚ 1:500 000']);
    expect(groups?.map(group => group.layers.length)).toEqual([15, 33]);
    expect(panelLayers?.map(item => ({
      id: item.id,
      visible: item.visible,
      showInLegend: item.showInLegend,
      serviceUrl: item.serviceUrl,
    }))).toEqual(IDEP_WMS_LAYER_CONFIGS.map(layer => ({
      id: layer.itemId,
      visible: layer.visible,
      showInLegend: layer.showInLegend,
      serviceUrl: layer.serviceUrl,
    })));
    expect(IDEP_PERU_100K_WMS_LAYERS.map(layer => layer.layerName)).toEqual([
      '1', '2', '4', '5', '6', '8', '9', '11', '12', '13', '14', '15', '16', '17', '18',
    ]);
    expect(IDEP_PERU_500K_WMS_LAYERS.map(layer => layer.layerName)).toEqual([
      '1', '2', '3', '4', '5', '6', '7', '9', '10', '11', '13', '14', '15', '16', '17',
      '19', '20', '21', '23', '24', '25', '26', '27', '28', '29', '31', '32', '33', '34',
      '35', '36', '37', '38',
    ]);
    expect(new Set(IDEP_WMS_LAYER_CONFIGS.map(layer => layer.itemId)).size)
      .toBe(IDEP_WMS_LAYER_CONFIGS.length);
    expect(IDEP_WMS_LAYER_CONFIGS.every(layer => !layer.layerName.includes(','))).toBe(true);
  });

  it('solo incluye los límites departamentales, provinciales y distritales', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'limitesPeru');
    const groups = section?.items.filter((item): item is SubSection => 'layers' in item);

    expect(PERU_LIMITS_LAYER_CONFIGS.map(layer => [layer.serviceUrl, layer.layerName])).toEqual([
      [
        'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_departamento_/wms',
        'peru_departamento_',
      ],
      [
        'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_provincia_/wms',
        'peru_provincia_',
      ],
      [
        'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_distrito_/wms',
        'peru_distrito_',
      ],
    ]);
    expect(PERU_LIMITS_LAYER_CONFIGS.map(layer => layer.zIndex)).toEqual([42, 43, 44]);
    expect(groups).toEqual([]);
    expect(section?.items.map(item => item.id)).toEqual([
      'limites-departamentos',
      'limites-provincias',
      'limites-distritos',
    ]);
  });

  it('representa FEN 2027 con sección, grupos y subcapas hoja del MapServer', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'coenFen2027');
    const groups = section?.items.filter((item): item is SubSection => 'layers' in item);

    expect(section?.title).toBe('FEN2027');
    expect(groups?.map(group => group.title)).toEqual([
      'COMISIÓN FEN',
      'CALLAO',
      'CENEPRED',
      'INDECI',
      'Vivienda',
      'ANA',
    ]);
    expect(groups?.map(group => group.layers.length)).toEqual([2, 2, 1, 1, 2, 2]);
    expect(COEN_FEN_2027_LAYER_GROUPS.flatMap(group =>
      group.layers.map(layer => layer.arcgisLayerId)
    )).toEqual([
      59, 60, 56, 55, 52, 31, 51, 22, 24, 25,
    ]);
    expect(groups?.flatMap(group => group.layers.map(layer => layer.id))).toEqual(
      COEN_FEN_2027_LAYER_GROUPS.flatMap(group => group.layers.map(layer => layer.itemId))
    );
  });

  it('agrupa las ortofotos por nivel administrativo y conserva las otras zonas', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'ortofotos');
    const groups = section?.items.filter((item): item is SubSection => 'layers' in item);

    expect(section?.title).toBe('ORTOFOTOS');
    expect(groups?.map(group => group.title)).toEqual([
      'DEPARTAMENTOS',
      'PROVINCIAS',
      'DISTRITOS',
      'OTRAS ZONAS',
    ]);
    expect(groups?.map(group => group.layers.map(layer => layer.id))).toEqual([
      [
        'ortofoto-arequipa',
        'ortofoto-ica',
        'ortofoto-puno',
        'ortofoto-tacna',
        'ortofoto-tumbes',
      ],
      [
        'ortofoto-casma',
        'ortofoto-carhuaz',
        'ortofoto-canete',
        'ortofoto-huancayo',
        'ortofoto-huaraz',
        'ortofoto-ilo',
        'ortofoto-nasca',
        'ortofoto-trujillo',
      ],
      [
        'ortofoto-caral',
        'ortofoto-lurin',
        'ortofoto-machu-pichu',
        'ortofoto-puente-piedra',
        'ortofoto-san-clemente',
        'ortofoto-tingo-maria',
      ],
      ['ortofoto-antartico', 'ortofoto-ferraz'],
    ]);
    expect(groups?.flatMap(group => group.layers).every(layer => !layer.visible)).toBe(true);
    expect(groups?.map(group => group.layers.length)).toEqual([5, 8, 6, 2]);
    expect(ORTOFOTOS_LAYER_CONFIGS.find(layer => layer.itemId === 'ortofoto-casma')?.subLayerId)
      .toBe(0);
  });

  it('no repite ids entre las capas disponibles', () => {
    const conteo = new Map<string, number>();
    for (const layer of capasDelPanel()) {
      conteo.set(layer.id, (conteo.get(layer.id) ?? 0) + 1);
    }
    expect([...conteo.entries()].filter(([, n]) => n > 1)).toEqual([]);
  });
});