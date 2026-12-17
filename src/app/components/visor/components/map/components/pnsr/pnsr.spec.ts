import { TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { expect } from 'vitest';
import { PnsrApiService } from '../../../../../../services/pnsr-api.service';
import { PnsrMapService, type PnsrFilters } from '../../../../../../services/pnsr-map.service';
import type { PnsrPositionedProject } from '../../../../../../services/pnsr.models';
import { PnsrComponent } from './pnsr';

describe('PnsrComponent', () => {
  it('filtra provincias y distritos por selección y limpia dependencias al cambiar departamento', async () => {
    const filters = signal<PnsrFilters>({
      depa: '',
      prov: '',
      dist: '',
      anio: '',
      nivelRiesgo: '',
      search: '',
    });
    const projects = signal<PnsrPositionedProject[]>([
      { project: { idProyecto: 1, depa: 'LIMA', prov: 'LIMA', dist: 'MIRAFLORES', riesgo: { nivelRiesgo: 'SIN_RIESGO' } }, lon: -77, lat: -12, corrected: false },
      { project: { idProyecto: 2, depa: 'LIMA', prov: 'HUAROCHIRI', dist: 'MATUCANA', riesgo: { nivelRiesgo: 'ALTO' } }, lon: -76, lat: -12, corrected: false },
      { project: { idProyecto: 3, depa: 'CUSCO', prov: 'CUSCO', dist: 'WANCHAQ', riesgo: { nivelRiesgo: 'SIN_RIESGO' } }, lon: -72, lat: -13, corrected: false },
      { project: { idProyecto: 4, depa: 'CUSCO', prov: 'ANTA', dist: 'ANTA' }, lon: -72, lat: -13, corrected: false },
    ]);
    const pnsrMap = {
      filters,
      projects,
      filteredProjects: computed(() => projects()),
      hasLoaded: signal(true),
      visibleCount: signal(4),
      loading: signal(false),
      loadingMessage: signal(''),
      invalidCount: signal(0),
      estimatedCount: signal(0),
      geocodingError: signal(null),
      setFilters: (next: Partial<PnsrFilters>) => filters.update((current) => ({ ...current, ...next })),
      closePopup: () => undefined,
    };

    await TestBed.configureTestingModule({
      imports: [PnsrComponent],
      providers: [
        { provide: PnsrMapService, useValue: pnsrMap },
        {
          provide: PnsrApiService,
          useValue: { loading: signal(false), error: signal(null), clearCache: () => undefined },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(PnsrComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.setFilter('depa', 'LIMA');
    expect(component.provinces()).toEqual(['HUAROCHIRI', 'LIMA']);
    expect(component.districts()).toEqual(['MATUCANA', 'MIRAFLORES']);

    component.setFilter('prov', 'HUAROCHIRI');
    expect(component.districts()).toEqual(['MATUCANA']);

    component.setFilter('depa', 'CUSCO');
    expect(filters()).toEqual(expect.objectContaining({ depa: 'CUSCO', prov: '', dist: '' }));
    expect(component.provinces()).toEqual(['ANTA', 'CUSCO']);
    expect(component.districts()).toEqual(['ANTA', 'WANCHAQ']);

    expect(component.riskLevels()).toEqual(['ALTO', 'SIN_RIESGO']);
    component.setFilter('nivelRiesgo', 'SIN_RIESGO');
    expect(filters()).toEqual(expect.objectContaining({ nivelRiesgo: 'SIN_RIESGO' }));

    TestBed.resetTestingModule();
  });
});
