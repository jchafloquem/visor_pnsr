import {
  ANIMATION_DURATION,
  GOOGLE_SATELLITE_URL,
  INITIAL_CENTER,
  INITIAL_ZOOM,
  MAP_MAX_ZOOM,
  ZINDEX_GEOMETRIAS_USUARIO,
  ZOOM_LEVEL_LOCATION,
} from './mapas.config';
import { ARCGIS_REST_SERVICES } from '../config/cartographic-services.config';

/**
 * `mapas.config.ts` centraliza los parámetros activos de la vista del visor.
 */
describe('mapas.config · vista inicial', () => {
  it('centra el mapa en Perú (longitud, latitud) con un zoom de conjunto', () => {
    expect(INITIAL_CENTER).toHaveLength(2);
    expect(INITIAL_CENTER[0]).toBeCloseTo(-75, 0);
    expect(INITIAL_CENTER[1]).toBeCloseTo(-9, 0);
    expect(INITIAL_ZOOM).toBeGreaterThanOrEqual(4);
    expect(INITIAL_ZOOM).toBeLessThan(MAP_MAX_ZOOM);
  });

  it('ubica al usuario más cerca que la vista inicial, sin superar el zoom máximo', () => {
    expect(ZOOM_LEVEL_LOCATION).toBeGreaterThan(INITIAL_ZOOM);
    expect(ZOOM_LEVEL_LOCATION).toBeLessThan(MAP_MAX_ZOOM);
  });
});

describe('mapas.config · plantillas de teselas', () => {
  it('expone una URL por tesela para Google Satélite y para el mapa de calles', () => {
    for (const url of [GOOGLE_SATELLITE_URL, ARCGIS_REST_SERVICES.worldTopographicTiles]) {
      expect(url).toMatch(/^https:\/\//);
      expect(url).toContain('{z}');
      expect(url).toContain('{x}');
      expect(url).toContain('{y}');
    }
  });
});

describe('mapas.config · límite de acercamiento', () => {
  it('permite más zoom que cualquier servicio de teselas (overzoom de OpenLayers)', () => {
    // Ort fotos: 22, mapas base: 19. El visor amplía la tesela interpolada por
    // encima de esos valores, así que `MAP_MAX_ZOOM` debe superarlos.
    expect(MAP_MAX_ZOOM).toBeGreaterThan(22);
  });
});

describe('mapas.config · animación y apilado', () => {
  it('anima el mapa con una duración noticeable y expresada en milisegundos', () => {
    expect(ANIMATION_DURATION).toBeGreaterThanOrEqual(300);
    expect(ANIMATION_DURATION).toBeLessThanOrEqual(3000);
  });

  it('apila las geometrías del usuario por encima de todo lo demás', () => {
    // Por encima de los mapas base, la cuadrícula UTM (998) y los
    // resaltados de búsqueda e impresión, para que nunca queden ocultas.
    expect(ZINDEX_GEOMETRIAS_USUARIO).toBeGreaterThan(1001);
    expect(ZINDEX_GEOMETRIAS_USUARIO).toBeLessThanOrEqual(1002);
  });
});