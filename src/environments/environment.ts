import { crearEnvironment } from './environment.model';

/**
 * Ambiente de DESARROLLO (máquina del programador).
 */
export const environment = crearEnvironment({
  production: false,
  ambiente: 'Desarrollo',
  sscpiApiUrl: 'https://192.168.74.19/api/v1',
});
