/**
 * Modelo / fábrica del objeto `environment`.
 *
 * Cada archivo de entorno (environment.ts = Desarrollo, environment.qa.ts = QA,
 * environment.prod.ts = Producción) llama a esta fábrica con los valores que
 * corresponden. `angular.json` sustituye `environment.ts` por el archivo del
 * ambiente elegido mediante `fileReplacements` (configuraciones `qa` y
 * `production`; p. ej. `ng build -c qa`).
 */

/** Parámetros que cambian entre ambientes */
export interface ParametrosEnvironment {
  /** ¿Compilación de producción? (activa optimizaciones de Angular) */
  production: boolean;
  /** Etiqueta del ambiente (se muestra en la UI, si aplica) */
  ambiente: 'Desarrollo' | 'QA' | 'Producción';
  sscpiApiUrl?: string;
  pnsrApiUrl?: string;
}

/** Objeto environment (mismo contrato que consumía la app) */
export type Environment = ReturnType<typeof crearEnvironment>;

export function crearEnvironment(cfg: ParametrosEnvironment) {
  return {
    production: cfg.production,
    version: 'v. 1.0.0',
    ambiente: cfg.ambiente,
    sscpiApiUrl: cfg.sscpiApiUrl ?? '/api/v1',
    pnsrApiUrl: cfg.pnsrApiUrl ?? '/api/pnsr',
  };
}
