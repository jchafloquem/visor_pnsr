import { TestBed } from '@angular/core/testing';
import { SspDomainStore } from '../../components/cartera/data-access/ssp-domain.store';
import { ProyectoSsp } from '../../components/cartera/models/ssp.models';
import { Usuario } from '../auth/auth.models';
import { SspAuthService } from '../auth/auth.service';
import { StorageService } from '../storage/storage.service';
import { SspV25FeaturesService } from './ssp-v25-features.service';

function makeProject(overrides: Partial<ProyectoSsp> = {}): ProyectoSsp {
  return {
    cui: '2215953',
    zona: 'Sierra',
    ritmo: null,
    devMes: 0,
    corto: 'Proyecto Demo',
    nombre: 'Proyecto Demo Completo',
    uo: 'UTP',
    etapa: 'Ejecución de obra',
    mod: 'Contrata',
    dep: 'Ayacucho',
    prov: 'Sucre',
    dist: 'Belén',
    lat: null,
    lng: null,
    pim: 1000000,
    dev: 500000,
    fis: 50,
    prog: 60,
    culm: 'Sí',
    estado: 'En ejecución',
    benef: 500,
    hitos: [],
    asig: 'u-reg-1',
    contrato: { ejecutor: '—', supervisor: '—', monto: 0, inicio: '', fin: '', adic: 0, garantia: '' },
    pres: { pia: 1000000, pim: 1000000, cert: 0, comp: 0, dev: 500000 },
    finObra: '',
    prev: 0,
    deficit: 0,
    inv: 1000000,
    conex: 100,
    cv: null,
    hist: [],
    pri: '',
    priX: null,
    ...overrides,
  };
}

describe('SspV25FeaturesService', () => {
  let service: SspV25FeaturesService;
  let auth: SspAuthService;
  let store: SspDomainStore;

  const coordEp: Usuario = {
    id: 'u-coord-ep',
    nombre: 'Coordinador EP',
    cargo: 'Coordinador',
    area: 'UTP',
    sub: 'Ejecución de Proyectos',
    rol: 'reg',
    coord: true,
    activo: true,
  };

  const reg1: Usuario = {
    id: 'u-reg-1',
    nombre: 'Especialista Uno',
    cargo: 'Especialista',
    area: 'UTP',
    sub: 'Ejecución de Proyectos',
    rol: 'reg',
    activo: true,
  };

  const val2: Usuario = {
    id: 'u-val-2',
    nombre: 'Validador Dos',
    cargo: 'Supervisor',
    area: 'UTP',
    sub: 'Ejecución de Proyectos',
    rol: 'reg',
    valida: true,
    activo: true,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    TestBed.inject(StorageService).clearAll();
    service = TestBed.inject(SspV25FeaturesService);
    auth = TestBed.inject(SspAuthService);
    store = TestBed.inject(SspDomainStore);
    service.setTeamUsers([coordEp, reg1, val2]);
    store.proyectos.set([
      makeProject({ cui: '2215953', etapa: 'Ejecución de obra', asig: 'u-reg-1' }),
      makeProject({ cui: '2095998', etapa: 'Expediente técnico', asig: 'u-reg-1' }),
    ]);
  });

  it('determines pSub correctly for UTP vs PIASAR', () => {
    expect(service.pSub(makeProject({ uo: 'UTP', etapa: 'Expediente técnico' }))).toBe('E');
    expect(service.pSub(makeProject({ uo: 'UTP', etapa: 'Ejecución de obra' }))).toBe('EP');
    expect(service.pSub(makeProject({ uo: 'PIASAR', etapa: 'Ejecución de obra' }))).toBe('*');
  });

  it('uses coordinator as fallback validator when asigV is empty', () => {
    const p = makeProject({ cui: '2215953', uo: 'UTP', etapa: 'Ejecución de obra', asig: 'u-reg-1' });
    expect(service.vldOf(p)).toBe('u-coord-ep');

    auth.applySessionUser(coordEp);
    expect(service.canValProject(p)).toBe(true);
  });

  it('respects explicit asigV override for validation', () => {
    service.assignProject('2215953', 'u-reg-1', 'u-val-2');
    const updated = service.projectsEnriched().find((x) => x.cui === '2215953')!;
    expect(service.vldOf(updated)).toBe('u-val-2');

    auth.applySessionUser(val2);
    expect(service.canValProject(updated)).toBe(true);
    expect(service.isMyVisibleProject(updated)).toBe(true);
    expect(service.isMyRegProject(updated)).toBe(false);
  });

  it('applies destrabe excel preview and carga decoupled from SSP API', () => {
    auth.applySessionUser(coordEp);
    const preview = service.previewDestrabeRows(
      [
        ['CUI', 'Estado', 'Motivo', 'Acción'],
        ['2215953', 'Paralizada', 'Resolución contractual', 'Saldo de obra'],
        ['9999999', 'Paralizada', 'No existe', '—'],
      ],
      { cui: 0, es: 1, mot: 2, acc: 3 },
    );
    expect(preview.length).toBe(2);
    expect(preview[0].ok).toBe(true);
    expect(preview[1].ok).toBe(false);

    const log = service.applyDestrabeCarga('matriz_vmcs.xlsx', 'Hoja1', preview);
    expect(log.aplicadas).toBe(1);
    expect(log.omitidas).toBe(1);
    expect(service.projectsEnriched().find((x) => x.cui === '2215953')?.par).toBe(true);
  });
});
