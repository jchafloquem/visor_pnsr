/** Coordenadas iniciales del centro del mapa (longitud, latitud) */
export const INITIAL_CENTER = [-75.0152, -9.19];
/** Nivel de zoom inicial del mapa */
export const INITIAL_ZOOM = 6;
/**
 * Nivel de zoom máximo permitido al hacer scroll o zoom-in.
 * Por encima del `maxZoom` nativo de los mapas base (19), OpenLayers amplía
 * ("overzoom") la tesela disponible con interpolación, así que este límite no
 * genera peticiones 404.
 */
export const MAP_MAX_ZOOM = 30;
/** URL del servicio de mapas satelitales de Google */
export const GOOGLE_SATELLITE_URL = 'https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}';
/** Duración de las animaciones del mapa en milisegundos */
export const ANIMATION_DURATION = 1000;
/** Nivel de zoom al que se acerca el mapa al obtener la ubicación del usuario */
export const ZOOM_LEVEL_LOCATION = 14;
/** Resolución física usada por la barra de escala (píxel OGC de 0,28 mm). */
export const SCALE_LINE_DPI = 25.4 / 0.28;
/** Escala objetivo para centrar un proyecto seleccionado. */
export const PROJECT_SELECTION_SCALE = 1000;
/**
 * Convención de apilado (zIndex) de las capas del visor, de menor a mayor:
 * - `0 – 15`: capas temáticas.
 * - `998`: cuadrícula UTM-18S de la captura de planos.
 * - `1000 – 1001`: resaltados y selecciones.
 * - `1002`: geometrías creadas por herramientas y marcadores del usuario.
 * - `Number.MAX_SAFE_INTEGER`: proyectos del API de monitoreo, siempre por encima de las capas.
 */
export const ZINDEX_GEOMETRIAS_USUARIO = 1002;
export const ZINDEX_PROYECTOS_MONITOREO = Number.MAX_SAFE_INTEGER;
