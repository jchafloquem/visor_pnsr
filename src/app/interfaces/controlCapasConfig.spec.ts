import {
  GEOPERU_CCPP_WMS_LAYER,
  GEOPERU_DEPARTMENTAL_ROADS_WMS_LAYER,
  GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER,
  GEOPERU_LOCAL_ROADS_WMS_LAYER,
  GEOPERU_NATIONAL_ROADS_WMS_LAYER,
  GEOPERU_REGIONS_WMS_LAYER,
  IGP_SEISMICITY_WMS_LAYER,
  LAYER_PANEL_SECTIONS,
  MTC_AERODROMES_WMS_LAYER,
  MTC_PORT_TERMINALS_WMS_LAYER,
  MTC_RAILWAYS_WMS_LAYER,
  MTC_WEIGH_STATIONS_WMS_LAYER,
  ORTOFOTOS_LAYER_CONFIGS,
  PERU_LIMITS_LAYER_CONFIGS,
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
      'ortofotos',
      'limitesPeru',
      'riesgosNaturales',
      'ministerioTransportes',
      'viasNacionales',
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
      ...ORTOFOTOS_LAYER_CONFIGS.map(layer => layer.itemId),
      GEOPERU_CCPP_WMS_LAYER.itemId,
      GEOPERU_REGIONS_WMS_LAYER.itemId,
      GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER.itemId,
      IGP_SEISMICITY_WMS_LAYER.itemId,
      MTC_AERODROMES_WMS_LAYER.itemId,
      MTC_RAILWAYS_WMS_LAYER.itemId,
      MTC_PORT_TERMINALS_WMS_LAYER.itemId,
      MTC_WEIGH_STATIONS_WMS_LAYER.itemId,
      GEOPERU_NATIONAL_ROADS_WMS_LAYER.itemId,
      GEOPERU_DEPARTMENTAL_ROADS_WMS_LAYER.itemId,
      GEOPERU_LOCAL_ROADS_WMS_LAYER.itemId,
    ]);
    expect(capasDelPanel().every(layer => idsServicios.has(layer.id))).toBe(true);
    expect(PERU_LIMITS_LAYER_CONFIGS).toHaveLength(3);
    expect(capasDelPanel().filter(layer => idsServicios.has(layer.id))).toHaveLength(idsServicios.size);
  });

  it('registra el WMS de centros poblados dentro de límites del Perú', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'limitesPeru');
    const ccppLayer = section?.items.find(item => item.id === GEOPERU_CCPP_WMS_LAYER.itemId);

    expect(section?.title).toBe('LÍMITES DEL PERÚ');
    expect(ccppLayer).toEqual(
      expect.objectContaining({
        id: GEOPERU_CCPP_WMS_LAYER.itemId,
        label: GEOPERU_CCPP_WMS_LAYER.title,
        visible: false,
        serviceUrl: GEOPERU_CCPP_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_CCPP_WMS_LAYER.legendUrl,
      })
    );
  });

  it('registra el WMS de regiones naturales dentro de límites del Perú', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'limitesPeru');
    const regionsLayer = section?.items.find(
      item => item.id === GEOPERU_REGIONS_WMS_LAYER.itemId
    );

    expect(section?.title).toBe('LÍMITES DEL PERÚ');
    expect(regionsLayer).toEqual(
      expect.objectContaining({
        id: GEOPERU_REGIONS_WMS_LAYER.itemId,
        label: GEOPERU_REGIONS_WMS_LAYER.title,
        visible: false,
        opacity: 0.5,
        showInLegend: true,
        serviceUrl: GEOPERU_REGIONS_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_REGIONS_WMS_LAYER.legendUrl,
      })
    );
  });

  it('registra la susceptibilidad a inundaciones por El Niño en riesgos naturales', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'riesgosNaturales');
    const floodLayer = section?.items.find(
      item => item.id === GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER.itemId
    );

    expect(section?.title).toBe('RIESGOS NATURALES');
    expect(floodLayer).toEqual(
      expect.objectContaining({
        id: GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER.itemId,
        label: GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER.title,
        visible: false,
        showInLegend: true,
        serviceUrl: GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER.legendUrl,
      })
    );
    expect(GEOPERU_EL_NINO_FLOOD_SUSCEPTIBILITY_WMS_LAYER).toEqual(
      expect.objectContaining({
        serviceUrl:
          'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_inundacion_elnino_group_/wms',
        layerName: 'peru_inundacion_elnino_group_',
        serverType: 'geoserver',
      })
    );
  });

  it('registra los sismos reportados por el IGP en riesgos naturales', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'riesgosNaturales');
    const seismicityLayer = section?.items.find(
      item => item.id === IGP_SEISMICITY_WMS_LAYER.itemId
    );

    expect(section?.title).toBe('RIESGOS NATURALES');
    expect(seismicityLayer).toEqual(
      expect.objectContaining({
        id: IGP_SEISMICITY_WMS_LAYER.itemId,
        label: IGP_SEISMICITY_WMS_LAYER.title,
        visible: false,
        showInLegend: true,
        serviceUrl: IGP_SEISMICITY_WMS_LAYER.serviceUrl,
        legendUrl: IGP_SEISMICITY_WMS_LAYER.legendUrl,
      })
    );
    expect(IGP_SEISMICITY_WMS_LAYER).toEqual(
      expect.objectContaining({
        serviceUrl:
          'https://ide.igp.gob.pe/arcgis/services/monitoreocensis/Sismicidad/MapServer/WMSServer',
        layerName: '0',
        serverType: 'mapserver',
      })
    );
  });

  it('registra aeródromos en la sección de infraestructura', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'ministerioTransportes');
    const aerodromesLayer = section?.items.find(
      item => item.id === MTC_AERODROMES_WMS_LAYER.itemId
    );

    expect(section?.title).toBe('INFRAESTRUCTURA');
    expect(aerodromesLayer).toEqual(
      expect.objectContaining({
        id: MTC_AERODROMES_WMS_LAYER.itemId,
        label: MTC_AERODROMES_WMS_LAYER.title,
        visible: false,
        showInLegend: true,
        serviceUrl: MTC_AERODROMES_WMS_LAYER.serviceUrl,
        legendUrl: MTC_AERODROMES_WMS_LAYER.legendUrl,
      })
    );
    expect(MTC_AERODROMES_WMS_LAYER).toEqual(
      expect.objectContaining({
        serviceUrl:
          'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019092717___aerodromo_jun26/wms',
        layerName: '20261019092717___aerodromo_jun26',
        serverType: 'geoserver',
      })
    );
  });

  it('registra la red ferroviaria en la sección de infraestructura', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'ministerioTransportes');
    const railwaysLayer = section?.items.find(
      item => item.id === MTC_RAILWAYS_WMS_LAYER.itemId
    );

    expect(section?.title).toBe('INFRAESTRUCTURA');
    expect(railwaysLayer).toEqual(
      expect.objectContaining({
        id: MTC_RAILWAYS_WMS_LAYER.itemId,
        label: MTC_RAILWAYS_WMS_LAYER.title,
        visible: false,
        showInLegend: true,
        serviceUrl: MTC_RAILWAYS_WMS_LAYER.serviceUrl,
        legendUrl: MTC_RAILWAYS_WMS_LAYER.legendUrl,
      })
    );
    expect(MTC_RAILWAYS_WMS_LAYER).toEqual(
      expect.objectContaining({
        serviceUrl:
          'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019100801___red_ferroviaria_jun26/wms',
        layerName: '20261019100801___red_ferroviaria_jun26',
        serverType: 'geoserver',
      })
    );
  });

  it('registra terminales portuarios y embarcaderos en infraestructura', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'ministerioTransportes');
    const terminalsLayer = section?.items.find(
      item => item.id === MTC_PORT_TERMINALS_WMS_LAYER.itemId
    );

    expect(section?.title).toBe('INFRAESTRUCTURA');
    expect(terminalsLayer).toEqual(
      expect.objectContaining({
        id: MTC_PORT_TERMINALS_WMS_LAYER.itemId,
        label: MTC_PORT_TERMINALS_WMS_LAYER.title,
        visible: false,
        showInLegend: true,
        serviceUrl: MTC_PORT_TERMINALS_WMS_LAYER.serviceUrl,
        legendUrl: MTC_PORT_TERMINALS_WMS_LAYER.legendUrl,
      })
    );
    expect(MTC_PORT_TERMINALS_WMS_LAYER).toEqual(
      expect.objectContaining({
        serviceUrl:
          'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019114555___term_port_emb_jun26/wms',
        layerName: '20261019114555___term_port_emb_jun26',
        serverType: 'geoserver',
      })
    );
  });

  it('registra estaciones de pesaje en infraestructura', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'ministerioTransportes');
    const weighStationsLayer = section?.items.find(
      item => item.id === MTC_WEIGH_STATIONS_WMS_LAYER.itemId
    );

    expect(section?.title).toBe('INFRAESTRUCTURA');
    expect(weighStationsLayer).toEqual(
      expect.objectContaining({
        id: MTC_WEIGH_STATIONS_WMS_LAYER.itemId,
        label: MTC_WEIGH_STATIONS_WMS_LAYER.title,
        visible: false,
        showInLegend: true,
        serviceUrl: MTC_WEIGH_STATIONS_WMS_LAYER.serviceUrl,
        legendUrl: MTC_WEIGH_STATIONS_WMS_LAYER.legendUrl,
      })
    );
    expect(MTC_WEIGH_STATIONS_WMS_LAYER).toEqual(
      expect.objectContaining({
        serviceUrl:
          'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019122723___pesaje_jun26/wms',
        layerName: '20261019122723___pesaje_jun26',
        serverType: 'geoserver',
      })
    );
  });

  it('registra la Red Vial Nacional en su sección', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'viasNacionales');
    const roadsLayer = section?.items.find(
      item => item.id === GEOPERU_NATIONAL_ROADS_WMS_LAYER.itemId
    );

    expect(section?.title).toBe('VIAS NACIONALES');
    expect(roadsLayer).toEqual(
      expect.objectContaining({
        id: GEOPERU_NATIONAL_ROADS_WMS_LAYER.itemId,
        label: GEOPERU_NATIONAL_ROADS_WMS_LAYER.title,
        visible: false,
        showInLegend: true,
        serviceUrl: GEOPERU_NATIONAL_ROADS_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_NATIONAL_ROADS_WMS_LAYER.legendUrl,
      })
    );
    expect(GEOPERU_NATIONAL_ROADS_WMS_LAYER).toEqual(
      expect.objectContaining({
        serviceUrl: 'https://espacialg.geoperu.gob.pe/geoserver/geoperu/rv_nacional/wms',
        layerName: 'rv_nacional',
        serverType: 'geoserver',
      })
    );
  });

  it('registra la Red Vial Departamental en la sección VIAS NACIONALES', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'viasNacionales');
    const roadsLayer = section?.items.find(
      item => item.id === GEOPERU_DEPARTMENTAL_ROADS_WMS_LAYER.itemId
    );

    expect(section?.title).toBe('VIAS NACIONALES');
    expect(roadsLayer).toEqual(
      expect.objectContaining({
        id: GEOPERU_DEPARTMENTAL_ROADS_WMS_LAYER.itemId,
        label: GEOPERU_DEPARTMENTAL_ROADS_WMS_LAYER.title,
        visible: false,
        showInLegend: true,
        serviceUrl: GEOPERU_DEPARTMENTAL_ROADS_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_DEPARTMENTAL_ROADS_WMS_LAYER.legendUrl,
      })
    );
    expect(GEOPERU_DEPARTMENTAL_ROADS_WMS_LAYER).toEqual(
      expect.objectContaining({
        serviceUrl: 'https://espacialg.geoperu.gob.pe/geoserver/geoperu/rv_departamental/wms',
        layerName: 'rv_departamental',
        serverType: 'geoserver',
      })
    );
  });

  it('registra la Red Vial Vecinal en la sección VIAS NACIONALES', () => {
    const section = LAYER_PANEL_SECTIONS.find(item => item.id === 'viasNacionales');
    const roadsLayer = section?.items.find(
      item => item.id === GEOPERU_LOCAL_ROADS_WMS_LAYER.itemId
    );

    expect(section?.title).toBe('VIAS NACIONALES');
    expect(roadsLayer).toEqual(
      expect.objectContaining({
        id: GEOPERU_LOCAL_ROADS_WMS_LAYER.itemId,
        label: GEOPERU_LOCAL_ROADS_WMS_LAYER.title,
        visible: false,
        showInLegend: true,
        serviceUrl: GEOPERU_LOCAL_ROADS_WMS_LAYER.serviceUrl,
        legendUrl: GEOPERU_LOCAL_ROADS_WMS_LAYER.legendUrl,
      })
    );
    expect(GEOPERU_LOCAL_ROADS_WMS_LAYER).toEqual(
      expect.objectContaining({
        serviceUrl: 'https://espacialg.geoperu.gob.pe/geoserver/geoperu/rv_vecinal/wms',
        layerName: 'rv_vecinal',
        serverType: 'geoserver',
      })
    );
  });

  it('incluye los límites políticos y centros poblados', () => {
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
      GEOPERU_CCPP_WMS_LAYER.itemId,
      GEOPERU_REGIONS_WMS_LAYER.itemId,
    ]);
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