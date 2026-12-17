import { Injectable } from '@angular/core';
import ImageLayer from 'ol/layer/Image';
import ImageWMS from 'ol/source/ImageWMS';

export interface WmsLayerOptions {
  serviceUrl: string;
  layerName: string;
  title: string;
  zIndex: number;
  visible?: boolean;
  projection?: string;
  serverType?: 'carmentaserver' | 'geoserver' | 'mapserver' | 'qgis';
}

@Injectable({ providedIn: 'root' })
export class WmsLayerService {
  createLayer(options: WmsLayerOptions): ImageLayer<ImageWMS> {
    const serviceUrl = options.serviceUrl.trim();
    const layerName = options.layerName.trim();
    if (!serviceUrl) {
      throw new Error('WMS service URL is required.');
    }
    if (!layerName) {
      throw new Error('WMS layer name is required.');
    }

    const source = new ImageWMS({
      url: serviceUrl,
      crossOrigin: 'anonymous',
      params: {
        LAYERS: layerName,
        VERSION: '1.3.0',
        FORMAT: 'image/png',
        TRANSPARENT: true,
      },
      serverType: options.serverType,
      projection: options.projection ?? 'EPSG:4326',
      ratio: 1,
    });
    source.on('imageloaderror', event => {
      console.error(`No se pudo cargar el servicio WMS "${options.title}".`, event);
    });

    return new ImageLayer({
      source,
      properties: { title: options.title },
      visible: options.visible ?? false,
      zIndex: options.zIndex,
    });
  }
}
