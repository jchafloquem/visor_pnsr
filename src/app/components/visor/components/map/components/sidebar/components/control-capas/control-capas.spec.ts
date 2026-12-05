import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { ControlCapas } from './control-capas';
import { MapService } from '../../../../../../../../services/map.service';
import { Section } from '../../../../../../../../interfaces/geoLayers';
import {
  LAYER_PANEL_SECTIONS,
  PERU_LIMITS_LAYER_CONFIGS,
} from '../../../../../../../../interfaces/controlCapasConfig';

describe('ControlCapas', () => {
  let component: ControlCapas;
  let fixture: ComponentFixture<ControlCapas>;
  const sections = signal<Section[]>([
    {
      id: 'testLayers',
      title: 'CAPAS DE PRUEBA',
      expanded: true,
      items: [
        {
          type: 'subsection',
          id: 'testGroupA',
          title: 'GRUPO DE PRUEBA A',
          expanded: true,
          layers: [
            {
              type: 'layer',
              id: 'test-layer-one',
              label: 'Capa de prueba 1',
              visible: true,
              opacity: 1,
              showInLegend: false,
            },
            {
              type: 'layer',
              id: 'test-layer-two',
              label: 'Capa de prueba 2',
              visible: true,
              opacity: 1,
              showInLegend: false,
            },
          ],
        },
        {
          type: 'subsection',
          id: 'testGroupB',
          title: 'GRUPO DE PRUEBA B',
          expanded: true,
          layers: [
            {
              type: 'layer',
              id: 'test-layer-three',
              label: 'Capa de prueba 3',
              visible: true,
              opacity: 1,
              showInLegend: false,
            },
            {
              type: 'layer',
              id: 'test-layer-four',
              label: 'Capa de prueba 4',
              visible: true,
              opacity: 1,
              showInLegend: false,
            },
          ],
        },
      ],
    },
    ...LAYER_PANEL_SECTIONS.filter(section => section.id === 'limitesPeru'),
  ]);
  const setLayerVisibility = vi.fn();
  const setLayerOpacity = vi.fn();

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ControlCapas],
      providers: [
        {
          provide: MapService,
          useValue: {
            panelSections: sections,
            setLayerVisibility,
            setLayerOpacity,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ControlCapas);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders controls for the test groups and configured map sections', () => {
    expect(component).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('GRUPO DE PRUEBA A');
    expect(fixture.nativeElement.textContent).toContain('GRUPO DE PRUEBA B');
    expect(fixture.nativeElement.textContent).toContain('LÍMITES DEL PERÚ');
    expect(fixture.nativeElement.querySelectorAll('input[type="checkbox"]').length)
      .toBe(4 + PERU_LIMITS_LAYER_CONFIGS.length + 2);
  });

  it('updates the layer visibility from its checkbox', () => {
    const checkbox: HTMLInputElement = fixture.nativeElement.querySelector(
      'input[aria-label="Capa de prueba 1"]'
    );
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));

    expect(setLayerVisibility).toHaveBeenCalledWith(
      'testLayers',
      'test-layer-one',
      false
    );
  });

  it('updates Peru limits visibility from its checkbox', () => {
    const checkbox: HTMLInputElement = fixture.nativeElement.querySelector(
      'input[aria-label="Departamentos"]'
    );
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));

    expect(setLayerVisibility).toHaveBeenCalledWith('limitesPeru', 'limites-departamentos', false);
  });

  it('updates layer opacity from its range control', () => {
    const opacity: HTMLInputElement = fixture.nativeElement.querySelector(
      'input[aria-label="Opacidad de Capa de prueba 1"]'
    );
    opacity.value = '45';
    opacity.dispatchEvent(new Event('input'));

    expect(setLayerOpacity).toHaveBeenCalledWith(
      'testLayers',
      'test-layer-one',
      0.45
    );
  });

  it('hides layer metadata and lets users collapse its opacity control', () => {
    expect(fixture.nativeElement.querySelector('.layer-info-btn')).toBeNull();
    expect(fixture.nativeElement.querySelector('.layer-info-panel')).toBeNull();
    expect(fixture.nativeElement.querySelector('.layer-copy-btn')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Abrir servicio');
    const opacityButton: HTMLButtonElement = fixture.nativeElement.querySelector(
      'button[aria-label="Transparencia de Capa de prueba 1"]'
    );
    expect(opacityButton.getAttribute('aria-expanded')).toBe('true');
    opacityButton.click();
    fixture.detectChanges();

    expect(opacityButton.getAttribute('aria-expanded')).toBe('false');
    expect(
      fixture.nativeElement.querySelector('#rngLayer_test-layer-one')
    ).toBeNull();
  });

});
