import {
  Component,
  ElementRef,
  HostListener,
  Input,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MapService } from '@app/services/map.service';
import { PnsrMapService } from '@app/services/pnsr-map.service';
import { capasConSimbologiaVisible } from '@interfaces/geoLayers';

/**
 * Ventana flotante de la Leyenda sobre el mapa.
 * A diferencia de antes, el componente SIEMPRE está montado en el DOM: su
 * visibilidad vive en la señal `leyendaVisible` del MapService y se aplica
 * como clase `.abierto` sobre `.panel-flotante` (ver leyenda.css), con la
 * misma transición (fundido + desplazamiento + escala) del panel flotante
 * del sidebar. Así aparece y desaparece con animación en ambos sentidos.
 */
@Component({
  selector: 'app-leyenda',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './leyenda.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './leyenda.css',
})
export class Leyenda {
  public readonly mapService = inject(MapService);
  private readonly pnsrMapService = inject(PnsrMapService);
  @ViewChild('legendPanel') private legendPanel?: ElementRef<HTMLElement>;

  @Input()
  set sidebarOpen(_: boolean) {
    this.schedulePositionBelowNavbar();
  }

  /** Posición de la ventana flotante (px desde la esquina superior izquierda) */
  x = signal(16);
  y = signal(102);
  /** Estado interno del arrastre de la ventana */
  private dragState: { startX: number; startY: number; originX: number; originY: number } | null =
    null;
  private readonly failedLegendImages = signal(new Set<string>());

  constructor() {
    this.schedulePositionBelowNavbar();
    effect(() => {
      if (this.mapService.isReady()) {
        this.mapService.leyendaVisible();
        this.activeLegends();
        this.isMinimized();
        this.schedulePositionBelowNavbar();
      }
    });
  }

  @HostListener('window:resize')
  handleViewportResize(): void {
    this.schedulePositionBelowNavbar();
  }

  private schedulePositionBelowNavbar(): void {
    requestAnimationFrame(() => {
      const navbar = document.querySelector<HTMLElement>('app-navbar .navbar-shell');
      const panel = this.legendPanel?.nativeElement;
      if (!navbar || !panel) return;

      const navbarBounds = navbar.getBoundingClientRect();
      const margin = 8;
      const gap = 20;
      const panelWidth = panel.offsetWidth;
      const maxLeft = window.innerWidth - panel.offsetWidth - margin;

      this.x.set(
        Math.max(margin, Math.min(navbarBounds.right - panelWidth, maxLeft))
      );
      this.y.set(navbarBounds.bottom + gap);
    });
  }

  /** Cierra la ventana (botón X): apaga `leyendaVisible` y el CSS anima la salida */
  closePanel(): void {
    this.mapService.closeLeyenda();
  }

  /** Inicia el arrastre de la ventana desde su barra de título. */
  startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault(); // Evita seleccionar texto durante el arrastre
    this.dragState = {
      startX: event.clientX,
      startY: event.clientY,
      originX: this.x(),
      originY: this.y(),
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  /** Arrastra la ventana siguiendo el puntero, sin salir del viewport. */
  drag(event: PointerEvent): void {
    if (!this.dragState) return;
    const nx = this.dragState.originX + (event.clientX - this.dragState.startX);
    const ny = this.dragState.originY + (event.clientY - this.dragState.startY);
    const panel = this.legendPanel?.nativeElement;
    const margin = 8;
    const maxX = Math.max(margin, window.innerWidth - (panel?.offsetWidth ?? 80) - margin);
    const maxY = Math.max(margin, window.innerHeight - (panel?.offsetHeight ?? 60) - margin);
    this.x.set(Math.max(margin, Math.min(nx, maxX)));
    this.y.set(Math.max(margin, Math.min(ny, maxY)));
  }

  /** Finaliza el arrastre de la ventana. */
  endDrag(): void {
    this.dragState = null;
  }
  isMinimized = signal(false);

  toggleMinimize() {
    this.isMinimized.update((v) => !v);
  }

  isLegendImageFailed(key: string): boolean {
    return this.failedLegendImages().has(key);
  }

  handleLegendImageError(key: string): void {
    this.failedLegendImages.update(failed => new Set(failed).add(key));
  }

  /**
   * Simbologías que se muestran en la ventana. El filtro de qué capas cuentan
   * (visible + `showInLegend` + con imagen generada) vive en
   * `capasConSimbologiaVisible`, compartida con el `MapService`: el mismo
   * criterio decide el contenido del panel y si la ventana debe abrirse u
   * ocultarse sola. La URL es la clave, porque una capa compuesta aporta varias
   * imágenes y distintas capas pueden compartir la misma.
   */
  activeLegends = computed(() => {
    const uniqueLegends = new Map<
      string,
      { key: string; label: string; url?: string; color?: string; opacity?: number; count?: number }
    >();
    for (const layer of capasConSimbologiaVisible(this.mapService.panelSections())) {
      const opacity = layer.opacity < 1 ? layer.opacity : undefined;
      for (const entry of layer.legendEntries ?? []) {
        if (!uniqueLegends.has(entry.url)) {
          uniqueLegends.set(entry.url, {
            key: `image:${entry.url}`,
            label: entry.label,
            url: entry.url,
            ...(opacity !== undefined ? { opacity } : {}),
          });
        }
      }
      // Una capa puede aportar varias leyendas (capas compuestas: p. ej. los
      // polígonos de zonificación y sus límites); `legendUrl` es la primera.
      const urls = layer.legendUrls?.length
        ? layer.legendUrls
        : layer.legendUrl
          ? [layer.legendUrl]
          : [];
      for (const url of urls) {
        // Se usa la URL como clave: evita repetir la misma imagen si varias
        // capas comparten simbología.
        if (!uniqueLegends.has(url)) {
          uniqueLegends.set(url, {
            key: `image:${url}`,
            label: layer.label,
            url,
            ...(opacity !== undefined ? { opacity } : {}),
          });
        }
      }
      if (urls.length === 0 && layer.legendColor) {
        const key = `symbol:${layer.id}`;
        uniqueLegends.set(key, {
          key,
          label: layer.label,
          color: layer.legendColor,
          ...(opacity !== undefined ? { opacity } : {}),
        });
      }
    }
    for (const entry of this.pnsrMapService.projectLegendEntries()) {
      uniqueLegends.set(entry.key, entry);
    }
    return Array.from(uniqueLegends.values());
  });
}
