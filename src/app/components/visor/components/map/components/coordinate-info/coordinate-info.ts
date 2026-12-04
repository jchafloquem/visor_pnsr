import {
  Component,
  effect,
  inject,
  OnDestroy,
  ChangeDetectionStrategy,
  signal,
} from '@angular/core';
import { EventsKey } from 'ol/events';
import { CommonModule } from '@angular/common';
import { MapService } from '@app/services/map.service';
import { unByKey } from 'ol/Observable';
import { toLonLat } from 'ol/proj';
import { PnsrCoordinateService } from '@app/services/pnsr-coordinate.service';

@Component({
  selector: 'app-coordinate-info',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './coordinate-info.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './coordinate-info.css',
})
export class CoordinateInfo implements OnDestroy {
  private readonly mapService = inject(MapService);
  private readonly coordinateService = inject(PnsrCoordinateService);

  public readonly lat = signal(-12.0459403);
  public readonly lon = signal(-77.0305623);
  public readonly este = signal<number | null>(278950.35);
  public readonly norte = signal<number | null>(8667546.05);
  public readonly zona = signal('18 L');
  public readonly hemisferio = signal<'N' | 'S'>('S');
  public readonly isCollapsed = signal(false);
  public readonly copyStatus = signal('');
  public sistemaCoord: 'GEOGRAFICA' | 'UTM' = 'UTM';

  private pointerMoveKey: EventsKey | undefined;

  constructor() {
    effect((onCleanup) => {
      const map = this.mapService.map();
      if (!map) return;

      this.pointerMoveKey = map.on('pointermove', this.handlePointerMove.bind(this));

      onCleanup(() => {
        if (this.pointerMoveKey) {
          unByKey(this.pointerMoveKey);
        }
      });
    });
  }

  private handlePointerMove(evt: any): void {
    const [lon, lat] = toLonLat(evt.coordinate);
    const { zona, hemisferio } = this.calcularZonaUTM(lon, lat);

    this.updateUTMCoordinates(lon, lat, zona, hemisferio);
    this.updateCoordinates(lon, lat, zona, hemisferio);
  }

  private updateUTMCoordinates(
    lon: number,
    lat: number,
    zona: string,
    hemisferio: 'N' | 'S'
  ): void {
    const utm = this.coordinateService.convertGeographicToUtm(
      lon,
      lat,
      Number(zona),
      hemisferio
    );

    this.este.set(utm?.east ?? null);
    this.norte.set(utm?.north ?? null);
  }

  private updateCoordinates(lon: number, lat: number, zona: string, hemisferio: 'N' | 'S'): void {
    this.lon.set(lon);
    this.lat.set(lat);
    this.zona.set(`${zona} ${this.calcularBandaUTM(lat)}`);
    this.hemisferio.set(hemisferio);
  }

  private calcularBandaUTM(latitud: number): string {
    if (!Number.isFinite(latitud) || latitud < -80 || latitud > 84) return '--';

    const bandas = 'CDEFGHJKLMNPQRSTUVWXX';
    const indice = Math.min(20, Math.floor((latitud + 80) / 8));
    return bandas[indice];
  }

  toggleCoordinates(): void {
    this.isCollapsed.update((collapsed) => !collapsed);
  }

  async copyCoordinates(): Promise<void> {
    const coordinates = `${this.lat().toFixed(5)}, ${this.lon().toFixed(5)}`;
    try {
      await navigator.clipboard.writeText(coordinates);
      this.copyStatus.set('Coordenadas copiadas.');
    } catch (error) {
      console.error('No se pudieron copiar las coordenadas.', error);
      this.copyStatus.set('No se pudieron copiar las coordenadas.');
    }
  }

  ngOnDestroy(): void {
    if (this.pointerMoveKey) {
      unByKey(this.pointerMoveKey);
    }
  }

  cambiarSistemaCoordenadas() {
    this.sistemaCoord = this.sistemaCoord === 'GEOGRAFICA' ? 'UTM' : 'GEOGRAFICA';
  }

  calcularZonaUTM(longitud: number, latitud: number): { zona: string; hemisferio: 'N' | 'S' } {
    let zona = Math.floor((longitud + 180) / 6) + 1;

    let hemisferio: 'N' | 'S' = latitud >= 0 ? 'N' : 'S';

    if (latitud >= 56 && latitud < 64 && longitud >= 3 && longitud < 12) {
      zona = 32;
    }

    return { zona: String(zona), hemisferio };
  }

}
