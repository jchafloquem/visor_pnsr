import { describe, expect, it } from 'vitest';
import {
  DEFAULT_OECE_PARAMS,
  DEFAULT_RISK_SUGGESTIONS,
} from '../../../core/config/risk-oece.defaults';
import { RiesgoSsp } from '../../cartera/models/ssp.models';
import {
  isActiveRisk,
  isCritRisk,
  lvlOfRisk,
  nivelFromScore,
  projectRiskLevel,
  scoreRisk,
  sugForProject,
} from './risk.rules';

const FIXTURE_RISKS: RiesgoSsp[] = [
  {
    id: 'R-T-01',
    cui: '2303142',
    hito: '',
    comp: 'General',
    cats: ['Legales y contractuales'],
    origen: 'Seguimiento semanal',
    mitigable: true,
    causa: 'Demora en aprobación',
    evento: 'Suspensión temporal',
    consec: 'Atraso de plazo',
    p: 'Alta',
    i: 'Alto',
    estado: 'En tratamiento',
    estrategia: 'Mitigar',
    resp: 'UTP',
    flim: '2026-11-30',
    acc: [],
    hist: [],
    creado: '2026-11-01',
    por: 'esp1',
    act: 'esp1',
    actF: '2026-11-01',
    val: 'Validado',
    valBy: 'coord1',
    valF: '2026-11-02',
    obs: '',
  },
  {
    id: 'R-T-02',
    cui: '2451002',
    hito: '',
    comp: 'Captación',
    cats: ['Sociales'],
    origen: 'Visita de monitoreo',
    mitigable: false,
    causa: 'Falta de autorización',
    evento: 'Paralización indefinida',
    consec: 'Resolución contractual',
    p: 'Alta',
    i: 'Muy Alto',
    estado: 'En tratamiento',
    estrategia: 'Transferir',
    resp: 'UTP',
    flim: '2026-11-28',
    acc: [],
    hist: [],
    creado: '2026-11-01',
    por: 'esp1',
    act: 'esp1',
    actF: '2026-11-01',
    val: 'Validado',
    valBy: 'coord1',
    valF: '2026-11-02',
    obs: '',
  },
];

describe('risk.rules', () => {
  it('computes OECE risk score and level accurately', () => {
    const score = scoreRisk({ p: 'Muy Alta', i: 'Alto' }, DEFAULT_OECE_PARAMS);
    expect(score).toBe(0.36);
    expect(nivelFromScore(score, DEFAULT_OECE_PARAMS)).toBe('ALTA');

    const lowScore = scoreRisk({ p: 'Baja', i: 'Bajo' }, DEFAULT_OECE_PARAMS);
    expect(lowScore).toBe(0.03);
    expect(nivelFromScore(lowScore, DEFAULT_OECE_PARAMS)).toBe('BAJA');

    const modScore = scoreRisk({ p: 'Moderada', i: 'Moderado' }, DEFAULT_OECE_PARAMS);
    expect(modScore).toBe(0.1);
    expect(nivelFromScore(modScore, DEFAULT_OECE_PARAMS)).toBe('MODERADA');
  });

  it('identifies CRÍTICO when ALTA and not mitigable', () => {
    const critRisk = { p: 'Alta' as const, i: 'Muy Alto' as const, mitigable: false };
    expect(isCritRisk(critRisk, DEFAULT_OECE_PARAMS)).toBe(true);
    expect(lvlOfRisk(critRisk, DEFAULT_OECE_PARAMS)).toBe('CRÍTICO');

    const mitigableHigh = { p: 'Alta' as const, i: 'Muy Alto' as const, mitigable: true };
    expect(isCritRisk(mitigableHigh, DEFAULT_OECE_PARAMS)).toBe(false);
    expect(lvlOfRisk(mitigableHigh, DEFAULT_OECE_PARAMS)).toBe('ALTA');
  });

  it('determines active status and highest project risk level', () => {
    expect(isActiveRisk({ estado: 'En tratamiento' })).toBe(true);
    expect(isActiveRisk({ estado: 'Propuesto' })).toBe(false);
    expect(isActiveRisk({ estado: 'Cerrado' })).toBe(false);
    expect(isActiveRisk({ estado: 'Rechazado' })).toBe(false);

    expect(projectRiskLevel('2451002', FIXTURE_RISKS, DEFAULT_OECE_PARAMS)).toBe('CRÍTICO');
    expect(projectRiskLevel('2303142', FIXTURE_RISKS, DEFAULT_OECE_PARAMS)).toBe('ALTA');
    expect(projectRiskLevel('9999999', FIXTURE_RISKS, DEFAULT_OECE_PARAMS)).toBeNull();
  });

  it('filters frequent suggestions by stage and zone excluding already-registered categories', () => {
    const sugs = sugForProject(
      { cui: '2303142', etapa: 'Ejecución de obra', zona: 'Sierra' },
      FIXTURE_RISKS.filter((r) => r.cui === '2303142'),
      DEFAULT_RISK_SUGGESTIONS
    );
    expect(sugs.length).toBeGreaterThan(0);
    expect(sugs.every((s) => s.e.includes('Ejecución de obra'))).toBe(true);
    expect(sugs.every((s) => !s.z.length || s.z.includes('Sierra'))).toBe(true);
  });
});
