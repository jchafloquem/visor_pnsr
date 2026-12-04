export const ARCGIS_REST_SERVICES = {
  ruralHousingFeatureServer:
    'https://portalgis.vivienda.gob.pe/servergis/rest/services/OGEI/Viviendas_Rurales/FeatureServer',  
  peruAdministrativeLookupMapServer:
    'https://portalgis.vivienda.gob.pe/servergis/rest/services/Limites_Peru/MapServer',
  coenFen2027MapServer:
    'https://sigrid.cenepred.gob.pe/arcgis/rest/services/sectores/COEN_FEN_2027/MapServer',
  idepImagesMapServer:
    'https://www.idep.gob.pe/geoportal/rest/services/IMAGENES',
  worldTopographicTiles:
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
} as const;

export const ARCGIS_WMS_SERVICES = {
  peru100k: {
    serviceUrl:
      'https://www.idep.gob.pe/geoportal/services/DATOS_GEOESPACIALES/PERU_100K/MapServer/WMSServer',
  },
  peru500k: {
    serviceUrl:
      'https://www.idep.gob.pe/geoportal/services/DATOS_GEOESPACIALES/PER%C3%9A_500K/MapServer/WMSServer',
  },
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
} as const;
