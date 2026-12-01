import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MapService } from '../../../../../../../../services/map.service';
import { LayerItem, Section } from '../../../../../../../../interfaces/geoLayers';

@Component({
  selector: 'app-control-capas',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './control-capas.html',
  styleUrls: ['./control-capas.css']
})
export class ControlCapas {
  private readonly mapService = inject(MapService);

  readonly sections = computed(() => this.mapService.panelSections());
  readonly expandedInfoLayerId = signal<string | null>(null);
  readonly actionFeedback = signal<{ layerId: string; message: string } | null>(null);
  private readonly collapsedOpacityLayerIds = signal<Set<string>>(new Set());

  toggleLayerInfo(layerId: string): void {
    this.expandedInfoLayerId.update(current => current === layerId ? null : layerId);
  }
  isOpacityExpanded(layerId: string): boolean {
    return !this.collapsedOpacityLayerIds().has(layerId);
  }

  toggleOpacityControl(layerId: string): void {
    this.collapsedOpacityLayerIds.update(collapsedLayerIds => {
      const next = new Set(collapsedLayerIds);
      if (next.has(layerId)) {
        next.delete(layerId);
      } else {
        next.add(layerId);
      }
      return next;
    });
  }

  async copyLayerServiceUrl(layer: LayerItem): Promise<void> {
    if (!layer.serviceUrl) {
      throw new Error(`Layer "${layer.id}" does not have a service URL to copy.`);
    }

    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      this.actionFeedback.set({
        layerId: layer.id,
        message: 'El navegador no permite copiar el enlace.',
      });
      return;
    }

    try {
      await navigator.clipboard.writeText(layer.serviceUrl);
      this.actionFeedback.set({ layerId: layer.id, message: 'Enlace copiado.' });
    } catch (error) {
      console.error(`No se pudo copiar el enlace de servicio de "${layer.id}".`, error);
      this.actionFeedback.set({ layerId: layer.id, message: 'No se pudo copiar el enlace.' });
    }
  }

  getLayerCount(section: Section): number {
    return section.items.reduce(
      (count, item) => count + (item.type === 'subsection' ? item.layers.length : 1),
      0
    );
  }

  onLayerVisibilityChange(sectionId: string, layerId: string, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      throw new TypeError('Layer visibility control must be a checkbox input.');
    }

    this.mapService.setLayerVisibility(sectionId, layerId, target.checked);
  }

  getOpacityPercent(layer: LayerItem): number {
    return layer.opacity * 100;
  }

  setLayerOpacityFromEvent(sectionId: string, layerId: string, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== 'range') {
      throw new TypeError('Layer opacity control must be a range input.');
    }

    const percent = target.valueAsNumber;
    if (!Number.isFinite(percent)) {
      throw new TypeError('Layer opacity must be a finite number.');
    }

    this.mapService.setLayerOpacity(sectionId, layerId, Math.min(100, Math.max(0, percent)) / 100);
  }
}
