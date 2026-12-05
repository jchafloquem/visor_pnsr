import ImageLayer from 'ol/layer/Image';
import ImageWMS from 'ol/source/ImageWMS';
import { WmsLayerService } from './wms-layer.service';

describe('WmsLayerService', () => {
  const service = new WmsLayerService();

  it('creates a transparent GeoServer WMS layer for the layer panel', () => {
    const layer = service.createLayer({
      serviceUrl: 'https://maps.example.test/geoserver/regions/wms',
      layerName: 'peru_regiones_',
      title: 'Regiones naturales',
      zIndex: 41,
      visible: false,
      serverType: 'geoserver',
    });
    const source = layer.getSource();

    expect(layer).toBeInstanceOf(ImageLayer);
    expect(source).toBeInstanceOf(ImageWMS);
    expect(source?.getUrl()).toBe('https://maps.example.test/geoserver/regions/wms');
    expect(source?.getParams()).toEqual({
      LAYERS: 'peru_regiones_',
      VERSION: '1.3.0',
      FORMAT: 'image/png',
      TRANSPARENT: true,
    });
    expect(source?.getProjection()?.getCode()).toBe('EPSG:4326');
    expect(layer.getVisible()).toBe(false);
    expect(layer.getZIndex()).toBe(41);
    expect(layer.get('title')).toBe('Regiones naturales');
  });

  it('rejects a missing service URL or layer name', () => {
    const options = {
      serviceUrl: 'https://maps.example.test/geoserver/regions/wms',
      layerName: 'peru_regiones_',
      title: 'Regiones naturales',
      zIndex: 41,
    };

    expect(() => service.createLayer({ ...options, serviceUrl: ' ' }))
      .toThrowError('WMS service URL is required.');
    expect(() => service.createLayer({ ...options, layerName: ' ' }))
      .toThrowError('WMS layer name is required.');
  });

  it('creates an individual ArcGIS WMS layer', () => {
    const layer = service.createLayer({
      serviceUrl: 'https://maps.example.test/arcgis/services/peru/MapServer/WMSServer',
      layerName: '1',
      title: 'Sample ArcGIS layer',
      zIndex: 36,
    });

    expect(layer.getSource()?.getUrl())
      .toBe('https://maps.example.test/arcgis/services/peru/MapServer/WMSServer');
    expect(layer.getSource()?.getParams().LAYERS).toBe('1');
    expect(layer.getZIndex()).toBe(36);
  });
});
