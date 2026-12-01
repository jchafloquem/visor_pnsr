import { describe, expect, it } from 'vitest';
import { DEFAULT_OECE_PARAMS } from '../../../core/config/risk-oece.defaults';
import { ProyectoSsp, RiesgoSsp } from '../../cartera/models/ssp.models';
import { computeAlertas } from './alert.rules';

function buildTestProject(cui: string): ProyectoSsp {
  return {
    cui,
    zona: 'Sierra',
    ritmo: 1.5,
    devMes: 10000,
    corto: `Localidad ${cui}`,
    nombre: `Proyecto ${cui}`,
    uo: 'UTP',
    etapa: 'Ejecución de obra',
    mod: 'Contrata',
    dep: 'Ayacucho',
    prov: 'Huamanga',
    dist: 'Ayacucho',
    lat: -13.16,
    lng: -74.22,
    pim: 100000,
    dev: 50000,
    fis: 50,
    prog: 60,
    culm: 'Duda',
    estado: 'En ejecución',
    benef: 500,
    hitos: [{ id: 'h1', t: 'T', h: 'Hito vencido', f: '2026-11-05', est: 'Pendiente', real: '' }],
    asig: 'esp1',
    contrato: { ejecutor: 'Consorcio', supervisor: 'Sup', monto: 90000, inicio: '2026-01-01', fin: '2026-12-30', adic: 0, garantia: '2027-01-30' },
    pres: { pia: 100000, pim: 100000, cert: 90000, comp: 80000, dev: 50000 },
    finObra: '2026-12-30',
    prev: 0,
    deficit: 0,
    inv: 100000,
    conex: 120,
    cv: null,
    hist: [],
    pri: '',
    priX: null,
  };
}

function buildTestRisk(partial: Partial<RiesgoSsp>): RiesgoSsp {
  return {
    id: 'R-TEST-01',
    cui: '2303142',
    hito: '',
    comp: 'General',
    cats: ['Constructivos'],
    origen: 'Seguimiento semanal',
    mitigable: true,
    causa: 'Causa de prueba',
    evento: 'Evento de prueba',
    consec: 'Consecuencia de prueba',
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
    ...partial,
  };
}

describe('alert.rules', () => {
  it('generates sorted alerts including critical expired milestones, high risks without plan, and critical unmitigable risks', () => {
    const project = buildTestProject('2303142');
    const risks: RiesgoSsp[] = [
      buildTestRisk({ id: 'R-HIGH-NO-PLAN', cui: '2303142', p: 'Alta', i: 'Alto', mitigable: true, acc: [] }),
      buildTestRisk({ id: 'R-CRIT-UNMIT', cui: '2303142', p: 'Alta', i: 'Muy Alto', mitigable: false, acc: [] }),
    ];

    const alerts = computeAlertas(
      [project],
      risks,
      DEFAULT_OECE_PARAMS,
      { '2303142': '2026-11-16' },
      '2026-11-17'
    );

    expect(alerts.length).toBeGreaterThan(0);

    const order = { Crítica: 0, Alta: 1, Media: 2 } as const;
    for (let i = 1; i < alerts.length; i++) {
      expect(order[alerts[i].sev]).toBeGreaterThanOrEqual(order[alerts[i - 1].sev]);
    }

    expect(alerts.some((a) => a.k === 'A05' && a.rk?.id === 'R-HIGH-NO-PLAN')).toBe(true);
    expect(alerts.some((a) => a.k === 'A15' && a.rk?.id === 'R-CRIT-UNMIT')).toBe(true);
    expect(alerts.some((a) => a.k === 'A01' && a.p.cui === '2303142')).toBe(true);
  });
});
