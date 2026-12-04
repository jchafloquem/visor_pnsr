import { CommonModule } from '@angular/common';
import {
  Component,
  inject,
  OnDestroy,
  OnInit,
  ViewChild,
  ElementRef,
  Output,
  EventEmitter,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  Feature,
  Fill,
  fromLonLat,
  Overlay,
  Point,
  Stroke,
  Style,
  VectorLayer,
  VectorSource,
} from '@app/modules/openlayers.module';
import { Coordinate } from 'ol/coordinate';
import CircleStyle from 'ol/style/Circle';
import { MapService } from '@app/services/map.service';
import {
  PnsrCoordinateService,
  PERU_UTM_SOUTH_ZONES,
  type PeruUtmSouthZone,
} from '@app/services/pnsr-coordinate.service';
import {
  ANIMATION_DURATION,
  ZOOM_LEVEL_LOCATION,
  ZINDEX_GEOMETRIAS_USUARIO,
} from '@app/interfaces/mapas.config';

@Component({
  selector: 'app-coordenadas',
  imports: [FormsModule, CommonModule],
  standalone: true,
  templateUrl: './coordenadas.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './coordenadas.css',
})
export class UbicacionCoordenadas implements OnInit, OnDestroy {
  @Output() onClose = new EventEmitter<void>();

  @ViewChild('markerElement') markerEl!: ElementRef;

  private capaTemporal!: VectorLayer<VectorSource>;
  private sourceTemporal!: VectorSource;
  private markerOverlay?: Overlay;

  private readonly mapService = inject(MapService);
  private readonly coordinateService = inject(PnsrCoordinateService);

  public coordSystem: 'GEOGRAFICA' | 'UTM' = 'GEOGRAFICA';
  public readonly utmZones = PERU_UTM_SOUTH_ZONES;
  public utmZone: PeruUtmSouthZone = 18;
  public este: number | null = null;
  public norte: number | null = null;
  public latitud: number | null = null;
  public longitud: number | null = null;
  public errorMensaje: string | null = null;

  ngOnInit(): void {
    this.crearCapaTemporal();
  }

  private crearCapaTemporal() {
    this.sourceTemporal = new VectorSource();
    this.capaTemporal = new VectorLayer({
      source: this.sourceTemporal,
      // Por encima de las capas temáticas: el marcador del punto
      // buscado no debe quedar oculto cuando hay una imagen aérea activa.
      zIndex: ZINDEX_GEOMETRIAS_USUARIO,
      style: this.estiloPunto(),
    });
    this.mapService.map()?.addLayer(this.capaTemporal);
  }

  validarCoordenada(): void {
    this.errorMensaje = null;
    if (this.coordSystem === 'GEOGRAFICA') {
      this.buscarPorCoordGeograficas();
    } else {
      this.buscarPorCoordUTM();
    }
  }

  buscarPorCoordGeograficas(): void {
    if (
      this.latitud === null ||
      this.longitud === null ||
      typeof this.latitud !== 'number' ||
      typeof this.longitud !== 'number' ||
      !Number.isFinite(this.latitud) ||
      !Number.isFinite(this.longitud) ||
      this.latitud < -90 ||
      this.latitud > 90 ||
      this.longitud < -180 ||
      this.longitud > 180
    ) {
      this.errorMensaje = 'Ingrese una latitud entre -90 y 90 y una longitud entre -180 y 180.';
      return;
    }

    const coordDestino = fromLonLat([this.longitud, this.latitud]);
    this.irACoordenada(coordDestino);
  }

  buscarPorCoordUTM(): void {
    if (
      this.este === null ||
      this.norte === null ||
      typeof this.este !== 'number' ||
      typeof this.norte !== 'number' ||
      !Number.isFinite(this.este) ||
      !Number.isFinite(this.norte)
    ) {
      this.errorMensaje = 'Ingrese valores numéricos para Este y Norte.';
      return;
    }

    const geographic = this.coordinateService.convertUtmToGeographic(
      this.este,
      this.norte,
      this.utmZone
    );
    if (!geographic) {
      this.errorMensaje = `Las coordenadas no corresponden al Perú en la zona UTM ${this.utmZone}S. Verifique la zona y los valores.`;
      return;
    }

    const coordDestino = fromLonLat([geographic.lon, geographic.lat]);
    this.irACoordenada(coordDestino);
  }

  irACoordenada(coordenada: Coordinate) {
    this.borrarPunto();
    const feature = new Feature({
      geometry: new Point(coordenada),
    });

    this.sourceTemporal.addFeature(feature);

    // Configurar y mostrar el overlay con efecto GPS
    if (!this.markerOverlay && this.markerEl) {
      this.markerOverlay = new Overlay({
        element: this.markerEl.nativeElement,
        positioning: 'center-center',
        stopEvent: false,
      });
      this.mapService.map()?.addOverlay(this.markerOverlay);
    }
    this.markerEl.nativeElement.classList.replace('hidden', 'flex');
    this.markerOverlay?.setPosition(coordenada);

    this.mapService.map()?.getView().animate({
      center: coordenada,
      zoom: ZOOM_LEVEL_LOCATION,
      duration: ANIMATION_DURATION,
    });
  }

  borrarPunto(): void {
    this.sourceTemporal.clear();
    this.markerOverlay?.setPosition(undefined);
    if (this.markerEl) {
      this.markerEl.nativeElement.classList.replace('flex', 'hidden');
    }
  }

  limpiarUbicacion(): void {
    this.latitud = null;
    this.longitud = null;

    this.este = null;
    this.norte = null;

    this.errorMensaje = null;
    this.borrarPunto();
  }

  private estiloPunto(): Style {
    return new Style({
      image: new CircleStyle({
        radius: 8,
        fill: new Fill({ color: '#2563eb' }), // Azul primario para el punto central
        stroke: new Stroke({ color: '#ffffff', width: 2 }),
      }),
    });
  }

  ngOnDestroy(): void {
    if (this.capaTemporal) {
      this.mapService.map()?.removeLayer(this.capaTemporal);
    }
    if (this.markerOverlay) {
      this.mapService.map()?.removeOverlay(this.markerOverlay);
    }
  }
}
