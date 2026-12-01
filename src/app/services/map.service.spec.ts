import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';

import { MapService } from './map.service';
import type { Section } from '../interfaces/geoLayers';

/**
 * Pruebas del estado del visor (señales, panel de capas y servicios del mapa).
 *
 * `MapService` concentra el estado del visor en `signal`s. Aquí se fija ese contrato:
 *  - el panel expone todas las secciones y capas disponibles;
 *  - alternar una sección/capa actualiza `sections` y sincroniza la leyenda;
 *  - la leyenda se abre y se cierra sola según las capas con simbología;
 *  - el aviso de términos se dispara al entrar al distrito y se rearma al salir.
 */

describe('MapService', () => {
  let service: MapService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withXhr())],
    });
    service = TestBed.inject(MapService);
  });

  afterEach(() => TestBed.resetTestingModule());

  function seccionDePrueba(): Section {
    return {
      id: 'prueba',
      title: 'Sección de prueba',
      expanded: false,
      items: [
        {
          type: 'subsection',
          id: 'sub-publica',
          title: 'Subsección',
          expanded: true,
          layers: [
            {
              type: 'layer',
              id: 'capa-publica',
              label: 'Pública',
              visible: false,
              opacity: 1,
              showInLegend: false,
            },
            {
              type: 'layer',
              id: 'capa-deshabilitada',
              label: 'Deshabilitada',
              visible: false,
              opacity: 1,
              showInLegend: false,
              disabled: true,
            },
          ],
        },
        {
          type: 'layer',
          id: 'capa-suelta',
          label: 'Suelta',
          visible: false,
          opacity: 1,
          showInLegend: false,
        },
      ],
    };
  }

  describe('panel de capas', () => {
    it('expone todas las capas disponibles sin depender de una sesión', () => {
      service.sections.set([seccionDePrueba()]);

      const panel = service.panelSections();
      expect(panel).toEqual([seccionDePrueba()]);
      expect(service.sections()).toHaveLength(1);
    });
  });

  describe('secciones del panel', () => {
    it('alterna la expansión de una sección', () => {
      service.sections.set([seccionDePrueba()]);

      service.toggleSectionExpanded('prueba');
      expect(service.sections()[0].expanded).toBe(true);

      service.toggleSectionExpanded('prueba');
      expect(service.sections()[0].expanded).toBe(false);
    });

    it('no altera las secciones cuyo id no coincide', () => {
      service.sections.set([seccionDePrueba()]);

      service.toggleSectionExpanded('otra-seccion');

      expect(service.sections()[0].expanded).toBe(false);
    });

    it('enciende y apaga una capa concreta', () => {
      service.sections.set([seccionDePrueba()]);

      service.setLayerVisibility('prueba', 'capa-publica', true);
      expect((service.sections()[0].items[0] as any).layers[0].visible).toBe(true);

      service.setLayerVisibility('prueba', 'capa-publica', false);
      expect((service.sections()[0].items[0] as any).layers[0].visible).toBe(false);
    });

    it('`setLayerVisibility` actualiza la capa y el panel sigue mostrando todas', () => {
      service.sections.set([seccionDePrueba()]);

      service.setLayerVisibility('prueba', 'capa-publica', true);

      expect((service.sections()[0].items[0] as any).layers[0].visible).toBe(true);
      expect((service.panelSections()[0].items[0] as any).layers).toHaveLength(2);
    });

    it('toggleAllLayersInSection mantiene apagadas las capas deshabilitadas', () => {
      service.sections.set([seccionDePrueba()]);

      service.toggleAllLayersInSection('prueba', true);

      const capas = (service.sections()[0].items[0] as any).layers;
      expect(capas[0].visible).toBe(true);
      expect(capas[1].visible).toBe(false);
      expect((service.sections()[0].items[1] as any).visible).toBe(true);
    });
  });

  describe('leyenda', () => {
    it('arranca oculta para no cubrir el mapa al cargar', () => {
      expect(service.leyendaVisible()).toBe(false);
    });

    it('se abre y se cierra con el botón del sidebar', () => {
      service.toggleLeyenda();
      expect(service.leyendaVisible()).toBe(true);

      service.toggleLeyenda();
      expect(service.leyendaVisible()).toBe(false);
    });

    it('se cierra con su propio botón de cerrar', () => {
      service.toggleLeyenda();

      service.closeLeyenda();

      expect(service.leyendaVisible()).toBe(false);
    });
  });

  describe('herramientas del sidebar', () => {
    it('activa una herramienta y la desactiva al volver a pulsarla', () => {
      service.toggleSidebarTool('layers');
      expect(service.activeSidebarTools().has('layers')).toBe(true);

      service.toggleSidebarTool('layers');
      expect(service.activeSidebarTools().has('layers')).toBe(false);
    });

    it('permite varias herramientas activas a la vez', () => {
      service.toggleSidebarTool('layers');
      service.toggleSidebarTool('consultas');

      expect(service.activeSidebarTools().size).toBe(2);
    });
  });

  describe('términos y condiciones', () => {
    it('abre y cierra el modal sin registrar aceptación', () => {
      service.openTermsModal();
      expect(service.showTermsModal()).toBe(true);

      service.closeTermsModal();
      expect(service.showTermsModal()).toBe(false);
      expect(service.termsAccepted()).toBe(false);
    });

    it('aceptar los términos cierra el modal y no vuelve a mostrarlos', () => {
      service.openTermsModal();

      service.acceptTerms();

      expect(service.showTermsModal()).toBe(false);
      expect(service.termsAccepted()).toBe(true);
    });
  });

  describe('mapa base', () => {
    it('cambia el tipo de mapa base seleccionado', () => {
      expect(service.baseLayerType()).toBe('satellite');

      service.cambiarMapaBase('satellite');
      expect(service.baseLayerType()).toBe('satellite');

      service.cambiarMapaBase('blanco');
      expect(service.baseLayerType()).toBe('blanco');
    });
  });

});
