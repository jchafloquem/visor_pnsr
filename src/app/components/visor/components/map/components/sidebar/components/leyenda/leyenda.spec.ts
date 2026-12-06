import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { vi } from 'vitest';

import { MapService } from '@app/services/map.service';
import { PnsrMapService } from '@app/services/pnsr-map.service';
import type { LayerItem, Section } from '@interfaces/geoLayers';
import { Leyenda } from './leyenda';

describe('Leyenda', () => {
  let component: Leyenda;
  let fixture: ComponentFixture<Leyenda>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Leyenda],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(Leyenda);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('positions the legend 20px below the navbar on the right', async () => {
    const navbar = document.createElement('app-navbar');
    const navbarShell = document.createElement('div');
    navbarShell.className = 'navbar-shell';
    navbar.appendChild(navbarShell);
    document.body.appendChild(navbar);

    const panel = fixture.nativeElement.querySelector('.panel-flotante') as HTMLElement;
    const navbarBounds = new DOMRect(16, 14, window.innerWidth - 32, 68);
    vi.spyOn(navbarShell, 'getBoundingClientRect').mockReturnValue(navbarBounds);
    Object.defineProperty(panel, 'offsetWidth', { configurable: true, value: 320 });
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      window.setTimeout(() => callback(0), 0);
      return 0;
    });

    try {
      component.handleViewportResize();
      await new Promise((resolve) => window.setTimeout(resolve, 0));

      expect(component.x()).toBe(window.innerWidth - 336);
      expect(component.y()).toBe(navbarBounds.bottom + 20);
    } finally {
      navbar.remove();
      vi.restoreAllMocks();
    }
  });
});

/**
 * El panel de leyenda recibe del `MapService` las capas activas y cada capa puede
 * aportar VARIAS leyendas cuando es una capa compuesta (p. ej. la zonificación:
 * los polígonos de usos del suelo y sus límites normativos). Estas pruebas fijan
 * ese comportamiento con un `MapService` simulado, de modo que se vea la leyenda
 * de los límites sin perder la de los polígonos.
 */
describe('Leyenda · capas compuestas', () => {
  const URL_POLIGONOS =
    'https://maps.example.test/legend/poligonos.png';
  const URL_LIMITES =
    'https://maps.example.test/legend/limites.png';

  /** Panel de capas con la zonificación compuesta activa y su lista de leyendas. */
  const panelConZonificacion = (cambios: Partial<LayerItem> = {}): Section[] => [
    {
      id: 'normativaUrbana',
      title: 'NORMATIVA URBANA',
      expanded: false,
      items: [
        {
          type: 'layer',
          id: 'zonificacion',
          label: 'Zonificación usos del suelo',
          visible: true,
          opacity: 1,
          showInLegend: true,
          legendUrl: URL_POLIGONOS,
          legendUrls: [URL_POLIGONOS, URL_LIMITES],
          ...cambios,
        },
      ],
    },
  ];

  /** Monta el componente con un MapService simulado que devuelve ese panel. */
  const montarConPanel = async (secciones: Section[]): Promise<ComponentFixture<Leyenda>> => {
    await TestBed.configureTestingModule({
      imports: [Leyenda],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        {
          provide: MapService,
          useValue: {
            panelSections: signal(secciones),
            isReady: signal(false),
            leyendaVisible: signal(true),
            closeLeyenda: () => {},
          },
        },
        {
          provide: PnsrMapService,
          useValue: { projectLegendEntries: signal([]) },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(Leyenda);
    fixture.detectChanges();
    return fixture;
  };

  it('muestra una leyenda por cada capa de la capa compuesta', async () => {
    const fixture = await montarConPanel(panelConZonificacion());
    expect(fixture.componentInstance.activeLegends().map((l) => l.url)).toEqual([
      URL_POLIGONOS,
      URL_LIMITES,
    ]);
    expect(fixture.nativeElement.querySelectorAll('img').length).toBe(2);
    expect(fixture.nativeElement.querySelector('img')?.className).toContain('max-h-[60vh]');
  });

  it('comparte el título del panel de capas entre las dos simbologías', async () => {
    const fixture = await montarConPanel(panelConZonificacion());
    expect(fixture.componentInstance.activeLegends().map((l) => l.label)).toEqual([
      'Zonificación usos del suelo',
      'Zonificación usos del suelo',
    ]);
  });

  it('no repite la leyenda cuando la capa declara una sola URL', async () => {
    const fixture = await montarConPanel(panelConZonificacion({ legendUrls: [] }));
    expect(fixture.componentInstance.activeLegends().map((l) => l.url)).toEqual([URL_POLIGONOS]);
  });

  it('no muestra la leyenda de una capa oculta', async () => {
    const fixture = await montarConPanel(panelConZonificacion({ visible: false }));
    expect(fixture.componentInstance.activeLegends()).toHaveLength(0);
  });

  it('no muestra la leyenda de una capa marcada con showInLegend en falso', async () => {
    const fixture = await montarConPanel(panelConZonificacion({ showInLegend: false }));
    expect(fixture.componentInstance.activeLegends()).toHaveLength(0);
  });

  it('muestra el símbolo de color de una capa vectorial', async () => {
    const secciones: Section[] = [
      {
        id: 'testLayers',
        title: 'CAPAS DE PRUEBA',
        expanded: true,
        items: [
          {
            type: 'layer',
            id: 'test-layer-one',
            label: 'Capa de prueba',
            visible: true,
            opacity: 1,
            showInLegend: true,
            legendColor: '#16803c',
          },
        ],
      },
    ];
    const fixture = await montarConPanel(secciones);

    expect(fixture.componentInstance.activeLegends()).toEqual([
      {
        key: 'symbol:test-layer-one',
        label: 'Capa de prueba',
        color: '#16803c',
      },
    ]);
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="img"]').style.backgroundColor).toBe('rgb(22, 128, 60)');
  });

  it('muestra las entradas de leyenda de un servicio ArcGIS REST', async () => {
    const sections: Section[] = [
      {
        id: 'limitesPeru',
        title: 'LÍMITES DEL PERÚ',
        expanded: false,
        items: [
          {
            type: 'layer',
            id: 'limites-departamentos',
            label: 'Departamentos',
            visible: true,
            opacity: 1,
            showInLegend: true,
            legendEntries: [
              { label: 'Departamentos', url: 'data:image/png;base64,abc' },
            ],
          },
        ],
      },
    ];
    const fixture = await montarConPanel(sections);

    expect(fixture.componentInstance.activeLegends()).toEqual([
      {
        key: 'image:data:image/png;base64,abc',
        label: 'Departamentos',
        url: 'data:image/png;base64,abc',
      },
    ]);
    expect(fixture.nativeElement.querySelector('img')?.getAttribute('alt')).toBe('Simbología: Departamentos');
  });

  it('muestra la opacidad aplicada a una capa en la leyenda', async () => {
    const fixture = await montarConPanel(panelConZonificacion({ opacity: 0.5 }));

    expect(fixture.nativeElement.querySelector('.legend-opacity')?.textContent).toContain('50%');
    expect(fixture.componentInstance.activeLegends()[0].opacity).toBe(0.5);
  });

  it('muestra un aviso cuando no carga la imagen de simbología', async () => {
    const fixture = await montarConPanel(panelConZonificacion({ legendUrls: [URL_POLIGONOS] }));
    const legend = fixture.componentInstance.activeLegends()[0];

    fixture.componentInstance.handleLegendImageError(legend.key);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('No se pudo cargar la simbología.');
  });

  it('muestra las entradas de leyenda de los proyectos PNSR', async () => {
    const projectLegends = [
      { key: 'pnsr-risk:SIN_RIESGO:#7F8FA6', label: 'Proyectos PNSR · Sin riesgo', color: '#7F8FA6', count: 509 },
      { key: 'pnsr-risk:BAJA:#2E9B62', label: 'Proyectos PNSR · Baja', color: '#2E9B62', count: 1 },
    ];
    await TestBed.configureTestingModule({
      imports: [Leyenda],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        {
          provide: MapService,
          useValue: {
            panelSections: signal([]),
            isReady: signal(false),
            leyendaVisible: signal(true),
            closeLeyenda: () => {},
          },
        },
        {
          provide: PnsrMapService,
          useValue: { projectLegendEntries: signal(projectLegends) },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(Leyenda);
    fixture.detectChanges();

    expect(fixture.componentInstance.activeLegends()).toEqual(projectLegends);
    expect(fixture.nativeElement.textContent).toContain('Proyectos PNSR · Sin riesgo');
    expect(fixture.nativeElement.textContent).toContain('Proyectos PNSR · Baja');
    const countBadges = fixture.nativeElement.querySelectorAll('.legend-count') as NodeListOf<HTMLElement>;
    expect(countBadges.length).toBe(2);
    expect(countBadges.item(0).textContent?.trim()).toBe('509');
    expect(countBadges.item(1).textContent?.trim()).toBe('1');
  });
});
