import { crearEnvironment } from './environment.model';

/**
 * Ambiente de DESARROLLO (máquina del programador).
 */
export const environment = crearEnvironment({
  production: false,
  ambiente: 'Desarrollo',
});
