import { signal } from '@angular/core';

export const CORTE_FECHA = new Date().toISOString().slice(0, 10);

/**
 * Señal reactiva de fecha de corte alimentada dinámicamente desde GET /api/v1/auth/me (Sección 8.5).
 */
export const corteFechaSignal = signal<string>(CORTE_FECHA);

export function setCorteFecha(fechaIso: string | undefined | null): void {
  if (fechaIso && /^\d{4}-\d{2}-\d{2}$/.test(fechaIso)) {
    corteFechaSignal.set(fechaIso);
  }
}

export const INSTITUTIONAL_CONFIG = {
  ministryName: 'Ministerio de Vivienda, Construcción y Saneamiento',
  programName: 'Programa Nacional de Saneamiento Rural',
  programShortName: 'PNSR',
  systemAcronym: 'SIGEPIR',
  systemTitle:
    'SIGEPIR — Sistema Georreferenciado de Seguimiento de Proyectos de Inversión y Riesgos',
  systemHeaderSubtitle: 'SIGEPIR · Seguimiento de Proyectos y Riesgos',
  storagePrefix: 'pnsr-sigepir-',
  storageSchemaVersion: '1',
  demoMode: false,
  footer: {
    address: 'Perú',
    phone: 'Central telefónica: (01) 211-7930',
    legalNotice:
      'Ministerio de Vivienda, Construcción y Saneamiento · Programa Nacional de Saneamiento Rural (PNSR) · SIGEPIR. Documento y plataforma de uso interno institucional.',
    copyrightYear: new Date().getFullYear(),
  },
} as const;
