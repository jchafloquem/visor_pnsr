import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StorageService } from '../storage/storage.service';
import { SspAuthService } from './auth.service';

describe('SspAuthService', () => {
  let auth: SspAuthService;
  let storage: StorageService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    storage = TestBed.inject(StorageService);
    storage.clearAll();
    auth = TestBed.inject(SspAuthService);
  });

  afterEach(() => {
    storage.clearAll();
  });

  it('evaluates role-based and token permissions accurately', () => {
    auth.applySessionUser({
      id: '10',
      nombre: 'Especialista UTP',
      cargo: 'Especialista',
      area: 'UTP',
      sub: 'Obras',
      rol: 'reg',
      valida: false,
    });
    expect(auth.isLoggedIn()).toBe(true);
    expect(auth.isRegistrador()).toBe(true);
    expect(auth.canEditUnit('UTP')).toBe(true);
    expect(auth.canEditUnit('PIASAR')).toBe(false);
    expect(auth.canValidateUnit('UTP')).toBe(false);
    expect(auth.canPrioritize()).toBe(false);
    expect(auth.canExportWordDraft()).toBe(false);

    auth.applySessionUser(
      {
        id: '11',
        nombre: 'Coordinador UTP',
        cargo: 'Coordinador',
        area: 'UTP',
        sub: 'Coordinación',
        rol: 'reg',
        valida: true,
      },
      ['COORDINADOR_VALIDADOR'],
      ['reportes.exportar_borrador_word'],
    );
    expect(auth.canValidateUnit('UTP')).toBe(true);
    expect(auth.canExportWordDraft()).toBe(true);

    auth.applySessionUser(
      {
        id: '12',
        nombre: 'Especialista UPP',
        cargo: 'Coordinadora UPP',
        area: 'UPP',
        sub: 'Planeamiento',
        rol: 'upp',
      },
      ['ANALISTA_UPP'],
      ['priorizados.gestionar', 'reportes.exportar_borrador_word'],
    );
    expect(auth.isUpp()).toBe(true);
    expect(auth.canPrioritize()).toBe(true);
    expect(auth.canExportWordDraft()).toBe(true);
    expect(auth.canExportProject('AMAZONÍA RURAL')).toBe(true);

    auth.applySessionUser(
      {
        id: '13',
        nombre: 'Dirección Ejecutiva',
        cargo: 'Directora Ejecutiva',
        area: 'DE',
        sub: 'Dirección',
        rol: 'dir',
      },
      ['DIRECCION_EJECUTIVA'],
      ['priorizados.gestionar'],
    );
    expect(auth.isDirector()).toBe(true);
    expect(auth.canPrioritize()).toBe(true);
    expect(auth.canExportWordDraft()).toBe(false);

    auth.logout();
    expect(auth.isLoggedIn()).toBe(false);
  });
});
