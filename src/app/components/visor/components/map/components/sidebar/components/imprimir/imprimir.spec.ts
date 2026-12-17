import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import View from 'ol/View';
import { MapService } from '../../../../../../../../services/map.service';
import { Imprimir } from './imprimir';

const pdfMock = vi.hoisted(() => {
  const document = { addImage: vi.fn(), save: vi.fn() };
  const constructor = vi.fn(function () { return document; });
  return { document, constructor };
});

vi.mock('jspdf', () => ({ jsPDF: pdfMock.constructor }));

describe('Imprimir', () => {
  let fixture: ComponentFixture<Imprimir>;
  let component: Imprimir;
  let map: { getView: () => View; on: () => undefined; getTargetElement: () => undefined };
  let view: View;

  beforeEach(() => {
    pdfMock.document.addImage.mockClear();
    pdfMock.document.save.mockClear();
    pdfMock.constructor.mockClear();
    view = new View({
      center: [0, 0],
      zoom: 5,
      projection: 'EPSG:3857',
    });
    map = {
      getView: () => view,
      on: () => undefined,
      getTargetElement: () => undefined,
    };

    TestBed.configureTestingModule({
      imports: [Imprimir],
      providers: [{
        provide: MapService,
        useValue: { map: signal(map), isReady: signal(true) },
      }],
    });
    fixture = TestBed.createComponent(Imprimir);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('lee zoom, resolución, centro, CRS y escala desde la vista OpenLayers', () => {
    expect(component.mapInfo()).toEqual(expect.objectContaining({
      zoom: 5,
      resolution: view.getResolution(),
      center: [0, 0],
      projection: 'EPSG:3857',
    }));
    expect(component.currentScaleDenominator()).toBeGreaterThan(0);
    expect(component.formatScale(5000)).toBe('5 000');
  });

  it('permite configurar orientación, margen y escala manual', () => {
    component.setOrientation('portrait');
    component.setBindingMargin(25);
    component.setScaleSelection('manual');
    component.setManualScale(2500);

    expect(component.orientation()).toBe('portrait');
    expect(component.bindingMarginMm()).toBe(25);
    expect(component.scaleSelection()).toBe('manual');
    expect(component.manualScaleDenominator()).toBe(2500);
  });

  it('muestra un error claro cuando no existe un contenedor OpenLayers exportable', async () => {
    await component.generateSheet();

    expect(component.errorMessage()).toBe('No se encontró el contenedor del mapa OpenLayers.');
  });

  it('descarga un PDF A4 con la orientación configurada', async () => {
    component.setOrientation('portrait');
    component.generated.set(true);

    const exportPromise = component.exportPdf();
    expect(component.exportingPdf()).toBe(true);
    await exportPromise;
    expect(component.exportingPdf()).toBe(false);

    expect(pdfMock.constructor).toHaveBeenCalledWith({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    expect(pdfMock.document.addImage).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      'PNG',
      0,
      0,
      210,
      297,
    );
    expect(pdfMock.document.save).toHaveBeenCalledWith('plano-cartografico-A4.pdf');
  });
});
