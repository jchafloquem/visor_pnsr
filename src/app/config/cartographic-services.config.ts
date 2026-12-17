export const ARCGIS_REST_SERVICES = {
  peruAdministrativeLookupMapServer:
    'https://portalgis.vivienda.gob.pe/servergis/rest/services/Limites_Peru/MapServer',
  idepImagesMapServer:
    'https://www.idep.gob.pe/geoportal/rest/services/IMAGENES',
  worldTopographicTiles:
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
} as const;

export const GEOSERVER_WMS_SERVICES = {
  geoperuPopulationCenters: {
    serviceUrl: 'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_ccpp_mayor_/wms',
    layerName: 'peru_ccpp_mayor_',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_ccpp_mayor_/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=280&height=120&layer=peru_ccpp_mayor_',
  },
  geoperuNaturalRegions: {
    serviceUrl: 'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_regiones_/wms',
    layerName: 'peru_regiones_',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_regiones_/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=62&height=60&layer=peru_regiones_',
  },
  geoperuDepartments: {
    serviceUrl: 'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_departamento_/wms',
    layerName: 'peru_departamento_',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_departamento_/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=280&height=120&layer=peru_departamento_',
  },
  geoperuProvinces: {
    serviceUrl: 'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_provincia_/wms',
    layerName: 'peru_provincia_',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_provincia_/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=280&height=120&layer=peru_provincia_',
  },
  geoperuDistricts: {
    serviceUrl: 'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_distrito_/wms',
    layerName: 'peru_distrito_',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_distrito_/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=280&height=120&layer=peru_distrito_',
  },
  geoperuElNinoFloodSusceptibility: {
    serviceUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_inundacion_elnino_group_/wms',
    layerName: 'peru_inundacion_elnino_group_',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/geoperu/peru_inundacion_elnino_group_/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=280&height=120&layer=peru_inundacion_elnino_group_&LEGEND_OPTIONS=fontName%3AArial%3BfontSize%3A20%3BfontColor%3A0x111111%3Bdpi%3A180%3BforceLabels%3Aon',
  },
  mtcAerodromes: {
    serviceUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019092717___aerodromo_jun26/wms',
    layerName: '20261019092717___aerodromo_jun26',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019092717___aerodromo_jun26/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=20&height=20&layer=20261019092717___aerodromo_jun26',
  },
  mtcRailways: {
    serviceUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019100801___red_ferroviaria_jun26/wms',
    layerName: '20261019100801___red_ferroviaria_jun26',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019100801___red_ferroviaria_jun26/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=329&height=240&layer=20261019100801___red_ferroviaria_jun26',
  },
  mtcPortTerminals: {
    serviceUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019114555___term_port_emb_jun26/wms',
    layerName: '20261019114555___term_port_emb_jun26',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019114555___term_port_emb_jun26/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=20&height=20&layer=20261019114555___term_port_emb_jun26',
  },
  mtcWeighStations: {
    serviceUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019122723___pesaje_jun26/wms',
    layerName: '20261019122723___pesaje_jun26',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/subsistemas/20261019122723___pesaje_jun26/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=20&height=20&layer=20261019122723___pesaje_jun26',
  },
  geoperuNationalRoads: {
    serviceUrl: 'https://espacialg.geoperu.gob.pe/geoserver/geoperu/rv_nacional/wms',
    layerName: 'rv_nacional',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/geoperu/rv_nacional/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=20&height=20&layer=rv_nacional',
  },
  geoperuDepartmentalRoads: {
    serviceUrl: 'https://espacialg.geoperu.gob.pe/geoserver/geoperu/rv_departamental/wms',
    layerName: 'rv_departamental',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/geoperu/rv_departamental/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=20&height=20&layer=rv_departamental',
  },
  geoperuLocalRoads: {
    serviceUrl: 'https://espacialg.geoperu.gob.pe/geoserver/geoperu/rv_vecinal/wms',
    layerName: 'rv_vecinal',
    serverType: 'geoserver',
    legendUrl:
      'https://espacialg.geoperu.gob.pe/geoserver/geoperu/rv_vecinal/ows?service=WMS&request=GetLegendGraphic&format=image%2Fpng&width=20&height=20&layer=rv_vecinal',
  },
} as const;

export const IGP_WMS_SERVICES = {
  seismicity: {
    serviceUrl:
      'https://ide.igp.gob.pe/arcgis/services/monitoreocensis/Sismicidad/MapServer/WMSServer',
    layerName: '0',
    serverType: 'mapserver',
    legendUrl:
      'https://ide.igp.gob.pe/arcgis/services/monitoreocensis/Sismicidad/MapServer/WMSServer?request=GetLegendGraphic&version=1.3.0&format=image/png&layer=0',
  },
} as const;
