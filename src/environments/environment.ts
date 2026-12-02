import { crearEnvironment } from './environment.model';

/**
 * Ambiente de DESARROLLO (máquina del programador).
 */
export const environment = crearEnvironment({
  production: false,
  ambiente: 'Desarrollo',
  portalUrl: 'https://test.munisanisidro.gob.pe',
  sscpiApiUrl: 'https://localhost:44300/api/v1',
});
