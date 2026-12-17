import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

type ManualSectionId = 'screen' | 'locate' | 'information' | 'tools';

interface ManualSection {
  id: ManualSectionId;
  title: string;
  shortTitle: string;
  description: string;
}

interface ManualEntry {
  id: string;
  section: ManualSectionId;
  title: string;
  location: string;
  purpose: string;
  keywords: string;
}

const MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'screen',
    title: 'Recorrido por la pantalla',
    shortTitle: 'Pantalla',
    description: 'Identifica las zonas principales del visor y qué información ofrece cada una.',
  },
  {
    id: 'locate',
    title: 'Buscar y ubicar lugares',
    shortTitle: 'Búsqueda',
    description: 'Usa las búsquedas del panel izquierdo o tu ubicación para llegar a un punto del mapa.',
  },
  {
    id: 'information',
    title: 'Capas y datos del mapa',
    shortTitle: 'Información',
    description: 'Controla qué información se muestra y cómo interpretar sus símbolos y coordenadas.',
  },
  {
    id: 'tools',
    title: 'Navegación y herramientas',
    shortTitle: 'Herramientas',
    description: 'Conoce los controles de navegación, mapas base y herramientas disponibles.',
  },
];

const MANUAL_ENTRIES: ManualEntry[] = [
  {
    id: 'header',
    section: 'screen',
    title: 'Cabecera del visor',
    location: 'Franja superior',
    purpose: 'Muestra la identidad de la plataforma y el nombre del visor.',
    keywords: 'logo pnsr plataforma título',
  },
  {
    id: 'main-map',
    section: 'screen',
    title: 'Mapa principal',
    location: 'Área central de la pantalla',
    purpose: 'Es el espacio de trabajo. Arrastra para recorrer el territorio, usa la rueda del ratón para acercar o alejar y selecciona elementos para consultar su información.',
    keywords: 'mapa central territorio arrastrar zoom acercar alejar',
  },
  {
    id: 'left-menu',
    section: 'screen',
    title: 'Menú de herramientas',
    location: 'Barra vertical del borde izquierdo',
    purpose: 'Sus iconos abren paneles como Búsquedas, Proyectos PNSR, Control de capas, Búsqueda por coordenadas, Imprimir y este Manual. El icono de mapa abre la leyenda flotante.',
    keywords: 'barra lateral izquierda menú panel iconos herramientas',
  },
  {
    id: 'right-toolbar',
    section: 'screen',
    title: 'Controles rápidos del mapa',
    location: 'Barra vertical del borde derecho',
    purpose: 'Reúne los botones para acercar, alejar, volver a la vista inicial, ubicarte, cambiar el mapa base y activar las herramientas de dibujo y medición.',
    keywords: 'derecha zoom más menos inicio casa gps ubicación mapa base dibujo medición',
  },
  {
    id: 'overview',
    section: 'screen',
    title: 'Vista general',
    location: 'Control pequeño sobre el mapa',
    purpose: 'Muestra un mapa de contexto con un recuadro de la zona que estás viendo. Puedes arrastrar el recuadro para mover el mapa principal.',
    keywords: 'minimapa contexto overview recuadro extensión',
  },
  {
    id: 'coordinate-bar',
    section: 'screen',
    title: 'Coordenadas del cursor',
    location: 'Barra flotante del borde inferior',
    purpose: 'Actualiza la posición del cursor en coordenadas geográficas y UTM (WGS84). Puedes copiar las coordenadas o contraer la barra.',
    keywords: 'barra inferior latitud longitud utm wgs84 cursor copiar',
  },
  {
    id: 'admin-search',
    section: 'locate',
    title: 'Búsqueda de ubicación',
    location: 'Menú izquierdo → Búsquedas',
    purpose: 'Selecciona departamento, provincia o distrito y pulsa “Buscar ubicación” para centrar y resaltar esa área en el mapa.',
    keywords: 'departamento provincia distrito buscar límites resaltado',
  },
  {
    id: 'projects',
    section: 'locate',
    title: 'Proyectos PNSR',
    location: 'Menú izquierdo → Proyectos PNSR',
    purpose: 'Carga y filtra proyectos por nombre, código unificado, centro poblado (CCPP), nivel de riesgo y ubicación. En los resultados, “Ubicar” centra el mapa en el proyecto.',
    keywords: 'pnsr proyectos ccpp riesgo código filtros año ubicar',
  },
  {
    id: 'coordinate-search',
    section: 'locate',
    title: 'Búsqueda por coordenadas',
    location: 'Menú izquierdo → Búsqueda por coordenadas',
    purpose: 'Ingresa latitud y longitud geográficas, o Este, Norte y zona UTM, para marcar el punto y centrar el mapa allí.',
    keywords: 'coordenadas geográficas utm este norte zona punto',
  },
  {
    id: 'my-location',
    section: 'locate',
    title: 'Mi ubicación',
    location: 'Barra derecha → icono de ubicación',
    purpose: 'Solicita permiso al navegador, muestra tu posición en el mapa y presenta sus coordenadas. Requiere que el navegador permita compartir la ubicación.',
    keywords: 'gps posición actual ubicación navegador permiso',
  },
  {
    id: 'layer-control',
    section: 'information',
    title: 'Control de capas',
    location: 'Menú izquierdo → Control de capas',
    purpose: 'Activa o desactiva capas temáticas y grupos. El control de transparencia permite hacer una capa más o menos visible.',
    keywords: 'capas activar desactivar grupos transparencia opacidad',
  },
  {
    id: 'legend',
    section: 'information',
    title: 'Leyenda',
    location: 'Menú izquierdo → icono de mapa',
    purpose: 'Explica los colores y símbolos de las capas visibles. La ventana se puede mover, minimizar o cerrar.',
    keywords: 'leyenda símbolo color simbología minimizar mover',
  },
  {
    id: 'map-details',
    section: 'information',
    title: 'Información de un elemento',
    location: 'Al seleccionar un elemento del mapa',
    purpose: 'Abre una ficha con los datos disponibles del elemento seleccionado, por ejemplo, un proyecto PNSR.',
    keywords: 'ficha atributos información popup proyecto selección',
  },
  {
    id: 'map-scale',
    section: 'information',
    title: 'Escala del mapa',
    location: 'Control de escala sobre el mapa, cuando está visible',
    purpose: 'Da una referencia gráfica de distancias para el nivel de zoom actual. La escala cambia cuando acercas o alejas el mapa.',
    keywords: 'escala distancia barra metros zoom',
  },
  {
    id: 'zoom-home',
    section: 'tools',
    title: 'Acercar, alejar y vista inicial',
    location: 'Barra derecha → botones +, − y casa',
    purpose: 'Acerca o aleja el mapa un nivel. El botón de casa vuelve a la extensión inicial del visor.',
    keywords: 'zoom más menos casa home inicio extensión',
  },
  {
    id: 'base-map',
    section: 'tools',
    title: 'Mapa base',
    location: 'Barra derecha → botón de mapa/capas',
    purpose: 'Alterna entre la vista satelital, el mapa de calles y el fondo blanco.',
    keywords: 'satélite calles blanco mapa base fondo',
  },
  {
    id: 'draw-measure',
    section: 'tools',
    title: 'Dibujo y medición',
    location: 'Barra derecha → Herramientas de dibujo',
    purpose: 'Permite medir distancias y áreas, o dibujar puntos, líneas y polígonos. También puedes finalizar o limpiar los trazos.',
    keywords: 'dibujar medir área distancia punto línea polígono limpiar finalizar',
  },
  {
    id: 'sheet',
    section: 'tools',
    title: 'Plano ISO A4',
    location: 'Menú izquierdo → Imprimir',
    purpose: 'Configura una composición cartográfica A4 con orientación, escala, márgenes y datos del cajetín. Es una herramienta distinta a los controles de navegación del mapa.',
    keywords: 'plano a4 imprimir orientación escala márgenes cajetín',
  },
  {
    id: 'manual',
    section: 'tools',
    title: 'Manual del visor',
    location: 'Menú izquierdo → Manual (icono de libro)',
    purpose: 'Abre esta guía para encontrar qué hace cada parte del visor.',
    keywords: 'manual ayuda guía libro',
  },
];

@Component({
  selector: 'app-manual',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './manual.html',
  styleUrl: './manual.css',
})
export class Manual {
  readonly sections = MANUAL_SECTIONS;
  readonly activeSection = signal<ManualSectionId>('screen');
  readonly selectedEntryId = signal('main-map');
  readonly searchQuery = signal('');
  readonly reviewedSections = signal<Set<ManualSectionId>>(new Set());

  readonly sectionIndex = computed(() => this.sections.findIndex(section => section.id === this.activeSection()));
  readonly reviewedSectionCount = computed(() => this.reviewedSections().size);
  readonly sectionProgress = computed(() => Math.round(this.reviewedSectionCount() / this.sections.length * 100));
  readonly sectionEntries = computed(() => MANUAL_ENTRIES.filter(entry => entry.section === this.activeSection()));
  readonly selectedEntry = computed(
    () => MANUAL_ENTRIES.find(entry => entry.id === this.selectedEntryId()) ?? this.sectionEntries()[0],
  );
  readonly searchResults = computed(() => {
    const query = this.normalize(this.searchQuery());
    if (!query) return [];
    return MANUAL_ENTRIES.filter(entry =>
      this.normalize(`${entry.title} ${entry.location} ${entry.purpose} ${entry.keywords}`).includes(query),
    );
  });

  setSearchQuery(value: string): void {
    this.searchQuery.set(value);
  }

  setActiveSection(section: ManualSectionId): void {
    this.activeSection.set(section);
    this.selectFirstEntry(section);
  }

  selectEntry(entry: ManualEntry): void {
    this.activeSection.set(entry.section);
    this.selectedEntryId.set(entry.id);
    this.searchQuery.set('');
  }

  previousSection(): void {
    const previous = this.sectionIndex() - 1;
    if (previous >= 0) this.setActiveSection(this.sections[previous].id);
  }

  nextSection(): void {
    const next = this.sectionIndex() + 1;
    if (next < this.sections.length) this.setActiveSection(this.sections[next].id);
  }

  markCurrentSectionReviewed(): void {
    this.reviewedSections.update(reviewed => new Set([...reviewed, this.activeSection()]));
  }

  isSectionReviewed(section: ManualSectionId): boolean {
    return this.reviewedSections().has(section);
  }

  private selectFirstEntry(section: ManualSectionId): void {
    const firstEntry = MANUAL_ENTRIES.find(entry => entry.section === section);
    if (firstEntry) this.selectedEntryId.set(firstEntry.id);
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
  }
}
