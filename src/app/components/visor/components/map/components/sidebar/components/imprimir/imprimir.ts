import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, effect, inject, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type OlMap from 'ol/Map';
import { unByKey } from 'ol/Observable';
import { getPointResolution } from 'ol/proj';
import type { EventsKey } from 'ol/events';
import type Projection from 'ol/proj/Projection';
import type { Units } from 'ol/proj/Units';
import { MapService } from '../../../../../../../../services/map.service';

type SheetOrientation = 'portrait' | 'landscape';

interface MapViewInfo {
  zoom: number | undefined;
  resolution: number | undefined;
  center: number[] | undefined;
  projection: string;
  unit: Units | undefined;
  scaleDenominator: number | undefined;
}

interface SheetSpec {
  widthMm: number;
  heightMm: number;
  bindingMarginMm: number;
  mapWidthPx: number;
  mapHeightPx: number;
}

interface CapturedMap {
  canvas: HTMLCanvasElement;
  scaleDenominator: number;
  projection: string;
  unit: Units;
}

const EXPORT_DPI = 300;
const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const FRAME_MARGIN_MM = 10;
const TITLE_BLOCK_HEIGHT_MM = 30;
const TITLE_BLOCK_WIDTH_MM = 150;

@Component({
  selector: 'app-imprimir',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './imprimir.html',
  styleUrls: ['./imprimir.css'],
})
export class Imprimir {
  @ViewChild('previewCanvas', { static: true }) private previewCanvas!: ElementRef<HTMLCanvasElement>;

  readonly mapService = inject(MapService);
  readonly standardScales = [500, 1000, 2500, 5000, 10000, 25000, 50000];
  readonly orientation = signal<SheetOrientation>('landscape');
  readonly scaleSelection = signal('5000');
  readonly manualScaleDenominator = signal(5000);
  readonly bindingMarginMm = signal(20);
  readonly title = signal('Plano cartográfico');
  readonly documentCode = signal('MAP-001');
  readonly revision = signal('00');
  readonly author = signal('');
  readonly mapInfo = signal<MapViewInfo>({
    zoom: undefined,
    resolution: undefined,
    center: undefined,
    projection: '',
    unit: undefined,
    scaleDenominator: undefined,
  });
  readonly generated = signal(false);
  readonly generating = signal(false);
  readonly exportingPdf = signal(false);
  readonly printingSheet = signal(false);
  readonly generatedScaleDenominator = signal(0);
  readonly errorMessage = signal<string | null>(null);

  private readonly destroyRef = inject(DestroyRef);
  private pageStyle: HTMLStyleElement | null = null;
  private previewStyle = '';
  private readonly handleAfterPrint = (): void => this.finishSheetPrint();

  constructor() {
    effect((onCleanup) => {
      const map = this.mapService.map();
      if (!map) return;

      const updateViewInfo = (): void => this.refreshMapInfo(map);
      const key = map.on('moveend', updateViewInfo);
      updateViewInfo();
      onCleanup(() => unByKey(key));
    });
    this.destroyRef.onDestroy(() => this.finishSheetPrint());
  }

  currentScaleDenominator(): number | undefined {
    return this.mapInfo().scaleDenominator;
  }

  formatScale(value: number | undefined): string {
    if (!value || !Number.isFinite(value)) return '—';
    return Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  formatResolution(value: number | undefined): string {
    return value === undefined ? '—' : `${value.toPrecision(5)} u/px`;
  }

  formatCenter(value: number[] | undefined): string {
    return value ? `${value[0].toFixed(2)}, ${value[1].toFixed(2)}` : '—';
  }

  sheetOrientationLabel(): string {
    return this.orientation() === 'landscape' ? 'A4 horizontal' : 'A4 vertical';
  }

  setOrientation(value: SheetOrientation): void {
    if (value !== 'portrait' && value !== 'landscape') return;
    this.orientation.set(value);
    this.invalidatePreview();
  }

  setScaleSelection(value: string): void {
    this.scaleSelection.set(value);
    this.invalidatePreview();
  }

  setManualScale(value: number | string): void {
    const parsed = Number(value);
    this.manualScaleDenominator.set(Number.isFinite(parsed) ? parsed : 0);
    this.invalidatePreview();
  }

  setBindingMargin(value: number | string): void {
    const parsed = Number(value);
    if (parsed !== 20 && parsed !== 25) return;
    this.bindingMarginMm.set(parsed);
    this.invalidatePreview();
  }

  setTitle(value: string): void {
    this.title.set(value);
    this.invalidatePreview();
  }

  setDocumentCode(value: string): void {
    this.documentCode.set(value);
    this.invalidatePreview();
  }

  setRevision(value: string): void {
    this.revision.set(value);
    this.invalidatePreview();
  }

  setAuthor(value: string): void {
    this.author.set(value);
    this.invalidatePreview();
  }

  async generateSheet(): Promise<void> {
    const map = this.mapService.map();
    const currentInfo = this.mapInfo();
    if (!map || !currentInfo.center || !currentInfo.resolution) {
      this.errorMessage.set('El mapa todavía no está disponible para generar la lámina.');
      return;
    }

    const scaleDenominator = this.requestedScale();
    if (!Number.isFinite(scaleDenominator) || scaleDenominator <= 0) {
      this.errorMessage.set('Ingresa un denominador de escala válido mayor que cero.');
      return;
    }

    this.generating.set(true);
    this.generated.set(false);
    this.errorMessage.set(null);

    try {
      const spec = this.createSheetSpec();
      const capturedMap = await this.captureMap(map, spec, scaleDenominator);
      const sheet = this.composeSheet(spec, capturedMap);
      const preview = this.previewCanvas.nativeElement;
      preview.width = sheet.width;
      preview.height = sheet.height;
      const previewContext = preview.getContext('2d');
      if (!previewContext) throw new Error('No se pudo preparar la vista previa de la lámina.');
      previewContext.drawImage(sheet, 0, 0);

      this.generatedScaleDenominator.set(capturedMap.scaleDenominator);
      this.generated.set(true);
    } catch (error) {
      console.error('No se pudo generar la lámina cartográfica A4.', error);
      this.errorMessage.set(error instanceof Error ? error.message : 'No se pudo generar la lámina cartográfica.');
    } finally {
      this.generating.set(false);
    }
  }

  exportPng(): void {
    if (!this.generated()) return;
    try {
      const link = document.createElement('a');
      link.href = this.previewCanvas.nativeElement.toDataURL('image/png');
      link.download = `${this.fileName()}-A4.png`;
      link.click();
    } catch (error) {
      console.error('No se pudo exportar la lámina a PNG.', error);
      this.errorMessage.set('No se pudo exportar la lámina a PNG.');
    }
  }

  async exportPdf(): Promise<void> {
    if (!this.generated() || this.exportingPdf()) return;
    const orientation = this.orientation();
    const widthMm = orientation === 'landscape' ? A4_HEIGHT_MM : A4_WIDTH_MM;
    const heightMm = orientation === 'landscape' ? A4_WIDTH_MM : A4_HEIGHT_MM;
    this.exportingPdf.set(true);
    try {
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4', compress: true });
      pdf.addImage(this.previewCanvas.nativeElement, 'PNG', 0, 0, widthMm, heightMm);
      pdf.save(`${this.fileName()}-A4.pdf`);
    } catch (error) {
      console.error('No se pudo exportar la lámina a PDF.', error);
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.errorMessage.set(`No se pudo exportar la lámina a PDF.${detail}`);
    } finally {
      this.exportingPdf.set(false);
    }
  }

  printSheet(): void {
    if (!this.generated() || this.printingSheet()) return;
    const orientation = this.orientation();
    this.previewStyle = this.previewCanvas.nativeElement.style.cssText;
    this.previewCanvas.nativeElement.style.setProperty(
      'width',
      orientation === 'landscape' ? '297mm' : '210mm',
      'important',
    );
    this.previewCanvas.nativeElement.style.setProperty(
      'height',
      orientation === 'landscape' ? '210mm' : '297mm',
      'important',
    );

    this.pageStyle = document.createElement('style');
    this.pageStyle.textContent = `@page { size: A4 ${orientation}; margin: 0; }`;
    document.head.append(this.pageStyle);
    document.body.classList.add('iso-sheet-print');
    this.printingSheet.set(true);
    window.addEventListener('afterprint', this.handleAfterPrint, { once: true });

    try {
      window.print();
    } catch (error) {
      console.error('No se pudo iniciar la impresión de la lámina.', error);
      this.errorMessage.set('No se pudo iniciar la impresión de la lámina.');
      this.finishSheetPrint();
    }
  }

  private refreshMapInfo(map: OlMap): void {
    const view = map.getView();
    const center = view.getCenter();
    const resolution = view.getResolution();
    const projection = view.getProjection();
    const scaleDenominator = center && resolution
      ? this.scaleFromResolution(projection, resolution, center)
      : undefined;

    this.mapInfo.set({
      zoom: view.getZoom(),
      resolution,
      center: center ? [...center] : undefined,
      projection: projection.getCode(),
      unit: projection.getUnits(),
      scaleDenominator,
    });
  }

  private requestedScale(): number {
    const selected = this.scaleSelection();
    if (selected === 'current') return this.currentScaleDenominator() ?? 0;
    if (selected === 'manual') return this.manualScaleDenominator();
    return Number(selected);
  }

  private createSheetSpec(): SheetSpec {
    const orientation = this.orientation();
    const widthMm = orientation === 'landscape' ? A4_HEIGHT_MM : A4_WIDTH_MM;
    const heightMm = orientation === 'landscape' ? A4_WIDTH_MM : A4_HEIGHT_MM;
    const bindingMarginMm = this.bindingMarginMm();
    const mapWidthMm = widthMm - bindingMarginMm - FRAME_MARGIN_MM;
    const mapHeightMm = heightMm - (FRAME_MARGIN_MM * 2) - TITLE_BLOCK_HEIGHT_MM;
    return {
      widthMm,
      heightMm,
      bindingMarginMm,
      mapWidthPx: this.mmToPx(mapWidthMm),
      mapHeightPx: this.mmToPx(mapHeightMm),
    };
  }

  private async captureMap(
    map: OlMap,
    spec: SheetSpec,
    scaleDenominator: number,
  ): Promise<CapturedMap> {
    const target = map.getTargetElement();
    if (!target) throw new Error('No se encontró el contenedor del mapa OpenLayers.');

    const view = map.getView();
    const projection = view.getProjection();
    const center = view.getCenter();
    const resolution = view.getResolution();
    if (!center || !resolution) throw new Error('La vista del mapa no tiene centro o resolución válidos.');

    const targetStyle = target.style.cssText;
    const originalSize = map.getSize();
    const originalCenter = [...center];
    const originalResolution = resolution;
    const originalRotation = view.getRotation();
    const metersPerMapUnit = getPointResolution(projection, 1, center, 'm');
    if (!Number.isFinite(metersPerMapUnit) || metersPerMapUnit <= 0) {
      throw new Error(`No se pudo calcular la resolución terrestre para ${projection.getCode()}.`);
    }

    // View resolution is map units per output pixel; getPointResolution accounts for projection and latitude.
    const requestedResolution = (scaleDenominator * 0.0254 / EXPORT_DPI) / metersPerMapUnit;
    const mapCanvas = document.createElement('canvas');
    mapCanvas.width = spec.mapWidthPx;
    mapCanvas.height = spec.mapHeightPx;

    try {
      Object.assign(target.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        width: `${spec.mapWidthPx}px`,
        height: `${spec.mapHeightPx}px`,
        overflow: 'hidden',
        opacity: '0',
        pointerEvents: 'none',
        zIndex: '-1',
      });

      view.setResolution(requestedResolution);
      await this.waitForMapRender(map);
      this.composeMapLayers(map, mapCanvas);

      const actualResolution = view.getResolution();
      if (!actualResolution) throw new Error('OpenLayers no devolvió una resolución para la vista de impresión.');
      return {
        canvas: mapCanvas,
        scaleDenominator: this.scaleFromResolution(projection, actualResolution, center),
        projection: projection.getCode(),
        unit: projection.getUnits(),
      };
    } finally {
      target.style.cssText = targetStyle;
      view.setCenter(originalCenter);
      view.setResolution(originalResolution);
      view.setRotation(originalRotation);
      if (originalSize) map.setSize(originalSize);
      map.updateSize();
    }
  }

  private waitForMapRender(map: OlMap): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let key: EventsKey;
      const timeout = window.setTimeout(() => {
        unByKey(key);
        reject(new Error('El mapa tardó demasiado en renderizar las capas para la exportación.'));
      }, 30000);

      key = map.once('rendercomplete', () => {
        window.clearTimeout(timeout);
        resolve();
      });
      map.updateSize();
    });
  }

  private composeMapLayers(
    map: OlMap,
    canvas: HTMLCanvasElement,
  ): void {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('El navegador no pudo crear el lienzo de exportación del mapa.');

    const layerCanvases = map.getViewport().querySelectorAll<HTMLCanvasElement>('.ol-layer canvas');
    if (!layerCanvases.length) throw new Error('El mapa no contiene capas renderizadas para exportar.');

    for (const layerCanvas of layerCanvases) {
      if (!layerCanvas.width || !layerCanvas.height) continue;
      const transformText = layerCanvas.style.transform || getComputedStyle(layerCanvas).transform;
      const transform = this.canvasTransform(transformText);
      const layerElement = layerCanvas.closest<HTMLElement>('.ol-layer');
      const opacity = layerElement ? Number.parseFloat(getComputedStyle(layerElement).opacity) : 1;

      context.globalAlpha = Number.isFinite(opacity) ? opacity : 1;
      context.setTransform(...transform);
      context.drawImage(layerCanvas, 0, 0);
    }
    context.globalAlpha = 1;
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  private canvasTransform(value: string): [number, number, number, number, number, number] {
    const match = value.match(/^matrix\(([^)]+)\)$/);
    if (!match) return [1, 0, 0, 1, 0, 0];
    const values = match[1].split(',').map((part) => Number(part.trim()));
    return values.length === 6 && values.every(Number.isFinite)
      ? values as [number, number, number, number, number, number]
      : [1, 0, 0, 1, 0, 0];
  }

  private composeSheet(spec: SheetSpec, capturedMap: CapturedMap): HTMLCanvasElement {
    const sheet = document.createElement('canvas');
    sheet.width = this.mmToPx(spec.widthMm);
    sheet.height = this.mmToPx(spec.heightMm);
    const context = sheet.getContext('2d');
    if (!context) throw new Error('El navegador no pudo crear el lienzo de la lámina ISO A4.');

    context.fillStyle = '#fff';
    context.fillRect(0, 0, sheet.width, sheet.height);

    const frameXmm = spec.bindingMarginMm;
    const frameYmm = FRAME_MARGIN_MM;
    const frameWidthMm = spec.widthMm - spec.bindingMarginMm - FRAME_MARGIN_MM;
    const frameHeightMm = spec.heightMm - (FRAME_MARGIN_MM * 2);
    const frameX = this.mmToPx(frameXmm);
    const frameY = this.mmToPx(frameYmm);
    const frameWidth = this.mmToPx(frameWidthMm);
    const frameHeight = this.mmToPx(frameHeightMm);
    const mapHeight = spec.mapHeightPx;

    context.drawImage(capturedMap.canvas, frameX, frameY);
    context.strokeStyle = '#111827';
    context.lineWidth = this.mmToPx(0.25);
    context.strokeRect(frameX, frameY, spec.mapWidthPx, mapHeight);
    context.strokeRect(frameX, frameY, frameWidth, frameHeight);
    this.drawCenterMarks(context, frameX, frameY, frameWidth, frameHeight);
    this.drawNorthArrow(context, frameX + frameWidth - this.mmToPx(14), frameY + this.mmToPx(8));
    this.drawScaleBar(
      context,
      frameX + this.mmToPx(7),
      frameY + mapHeight - this.mmToPx(15),
      capturedMap.scaleDenominator,
    );
    this.drawTitleBlock(context, {
      x: frameX + frameWidth - this.mmToPx(TITLE_BLOCK_WIDTH_MM),
      y: frameY + frameHeight - this.mmToPx(TITLE_BLOCK_HEIGHT_MM),
      width: this.mmToPx(TITLE_BLOCK_WIDTH_MM),
      height: this.mmToPx(TITLE_BLOCK_HEIGHT_MM),
      scale: capturedMap.scaleDenominator,
      projection: capturedMap.projection,
      unit: capturedMap.unit,
    });

    return sheet;
  }

  private drawCenterMarks(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const halfMark = this.mmToPx(2.5);
    const centerX = x + width / 2;
    const centerY = y + height / 2;
    context.beginPath();
    context.moveTo(centerX, y - halfMark);
    context.lineTo(centerX, y + halfMark);
    context.moveTo(centerX, y + height - halfMark);
    context.lineTo(centerX, y + height + halfMark);
    context.moveTo(x - halfMark, centerY);
    context.lineTo(x + halfMark, centerY);
    context.moveTo(x + width - halfMark, centerY);
    context.lineTo(x + width + halfMark, centerY);
    context.stroke();
  }

  private drawNorthArrow(context: CanvasRenderingContext2D, x: number, y: number): void {
    const size = this.mmToPx(8);
    context.save();
    context.fillStyle = '#111827';
    context.strokeStyle = '#111827';
    context.lineWidth = this.mmToPx(0.3);
    context.font = `bold ${this.mmToPx(3)}px Arial`;
    context.textAlign = 'center';
    context.textBaseline = 'bottom';
    context.fillText('N', x, y);
    context.beginPath();
    context.moveTo(x, y + this.mmToPx(1));
    context.lineTo(x - size / 3, y + size);
    context.lineTo(x, y + size * 0.72);
    context.lineTo(x + size / 3, y + size);
    context.closePath();
    context.fill();
    context.restore();
  }

  private drawScaleBar(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    scaleDenominator: number,
  ): void {
    const distanceMeters = this.niceDistance(scaleDenominator * 0.04);
    const lengthMm = distanceMeters * 1000 / scaleDenominator;
    const segmentWidth = this.mmToPx(lengthMm / 4);
    const barHeight = this.mmToPx(2);
    const distanceLabel = distanceMeters >= 1000 ? `${distanceMeters / 1000} km` : `${distanceMeters} m`;
    const boxWidth = this.mmToPx(lengthMm + 8);
    const boxHeight = this.mmToPx(9);

    context.save();
    context.globalAlpha = 0.9;
    context.fillStyle = '#fff';
    context.fillRect(x - this.mmToPx(2), y - this.mmToPx(4), boxWidth, boxHeight);
    context.globalAlpha = 1;
    context.strokeStyle = '#111827';
    context.fillStyle = '#111827';
    context.lineWidth = this.mmToPx(0.2);
    for (let index = 0; index < 4; index++) {
      context.fillStyle = index % 2 === 0 ? '#111827' : '#fff';
      context.fillRect(x + segmentWidth * index, y, segmentWidth, barHeight);
      context.strokeRect(x + segmentWidth * index, y, segmentWidth, barHeight);
    }

    context.fillStyle = '#111827';
    context.font = `${this.mmToPx(2)}px Arial`;
    context.textBaseline = 'top';
    context.textAlign = 'left';
    context.fillText('0', x, y + barHeight + this.mmToPx(0.5));
    context.textAlign = 'right';
    context.fillText(distanceLabel, x + segmentWidth * 4, y + barHeight + this.mmToPx(0.5));
    context.restore();
  }

  private drawTitleBlock(
    context: CanvasRenderingContext2D,
    data: {
      x: number;
      y: number;
      width: number;
      height: number;
      scale: number;
      projection: string;
      unit: Units;
    },
  ): void {
    const { x, y, width, height, scale, projection, unit } = data;
    const rowHeight = height / 3;
    const pxPerMm = EXPORT_DPI / 25.4;
    const codeWidth = width * (50 / TITLE_BLOCK_WIDTH_MM);
    const revisionWidth = width * (20 / TITLE_BLOCK_WIDTH_MM);
    const authorWidth = width * (50 / TITLE_BLOCK_WIDTH_MM);
    const crsWidth = width * (70 / TITLE_BLOCK_WIDTH_MM);
    const unitWidth = width * (25 / TITLE_BLOCK_WIDTH_MM);

    context.save();
    context.strokeStyle = '#111827';
    context.fillStyle = '#111827';
    context.lineWidth = this.mmToPx(0.2);
    context.strokeRect(x, y, width, height);
    context.beginPath();
    context.moveTo(x, y + rowHeight);
    context.lineTo(x + width, y + rowHeight);
    context.moveTo(x, y + rowHeight * 2);
    context.lineTo(x + width, y + rowHeight * 2);
    context.moveTo(x + codeWidth, y + rowHeight);
    context.lineTo(x + codeWidth, y + rowHeight * 2);
    context.moveTo(x + codeWidth + revisionWidth, y + rowHeight);
    context.lineTo(x + codeWidth + revisionWidth, y + rowHeight * 2);
    context.moveTo(x + codeWidth + revisionWidth + authorWidth, y + rowHeight);
    context.lineTo(x + codeWidth + revisionWidth + authorWidth, y + rowHeight * 2);
    context.moveTo(x + crsWidth, y + rowHeight * 2);
    context.lineTo(x + crsWidth, y + height);
    context.moveTo(x + crsWidth + unitWidth, y + rowHeight * 2);
    context.lineTo(x + crsWidth + unitWidth, y + height);
    context.stroke();

    this.drawTitleBlockCell(context, 'TÍTULO', this.title() || 'Plano cartográfico', x, y, width, rowHeight, pxPerMm);
    this.drawTitleBlockCell(context, 'CÓDIGO', this.documentCode() || '—', x, y + rowHeight, codeWidth, rowHeight, pxPerMm);
    this.drawTitleBlockCell(context, 'REV.', this.revision() || '—', x + codeWidth, y + rowHeight, revisionWidth, rowHeight, pxPerMm);
    this.drawTitleBlockCell(context, 'AUTOR', this.author() || 'No especificado', x + codeWidth + revisionWidth, y + rowHeight, authorWidth, rowHeight, pxPerMm);
    this.drawTitleBlockCell(
      context,
      'FECHA',
      new Date().toLocaleDateString('es-PE'),
      x + codeWidth + revisionWidth + authorWidth,
      y + rowHeight,
      width - codeWidth - revisionWidth - authorWidth,
      rowHeight,
      pxPerMm,
    );
    this.drawTitleBlockCell(context, 'SISTEMA DE REFERENCIA', projection, x, y + rowHeight * 2, crsWidth, rowHeight, pxPerMm);
    this.drawTitleBlockCell(context, 'UNIDAD', unit, x + crsWidth, y + rowHeight * 2, unitWidth, rowHeight, pxPerMm);
    this.drawTitleBlockCell(
      context,
      'ESCALA',
      `1:${this.formatScale(scale)}`,
      x + crsWidth + unitWidth,
      y + rowHeight * 2,
      width - crsWidth - unitWidth,
      rowHeight,
      pxPerMm,
    );
    context.restore();
  }

  private drawTitleBlockCell(
    context: CanvasRenderingContext2D,
    label: string,
    value: string,
    x: number,
    y: number,
    width: number,
    height: number,
    pxPerMm: number,
  ): void {
    const padding = this.mmToPx(1.5);
    context.textAlign = 'left';
    context.textBaseline = 'top';
    context.fillStyle = '#4b5563';
    context.font = `bold ${pxPerMm * 1.7}px Arial`;
    context.fillText(label, x + padding, y + this.mmToPx(1.2), width - padding * 2);
    context.fillStyle = '#111827';
    context.font = `bold ${pxPerMm * 2.4}px Arial`;
    context.fillText(value, x + padding, y + this.mmToPx(4.3), width - padding * 2);
  }

  private niceDistance(targetMeters: number): number {
    const power = Math.pow(10, Math.floor(Math.log10(targetMeters)));
    const normalized = targetMeters / power;
    const factor = normalized >= 5 ? 5 : normalized >= 2 ? 2 : 1;
    return factor * power;
  }

  private scaleFromResolution(
    projection: Projection,
    resolution: number,
    center: number[],
  ): number {
    return getPointResolution(projection, resolution, center, 'm') * EXPORT_DPI / 0.0254;
  }

  private mmToPx(value: number): number {
    return Math.round(value * EXPORT_DPI / 25.4);
  }

  private fileName(): string {
    const safeTitle = this.title()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .toLocaleLowerCase('es');
    return safeTitle || 'plano-cartografico';
  }

  private invalidatePreview(): void {
    this.generated.set(false);
    this.errorMessage.set(null);
  }

  private finishSheetPrint(): void {
    window.removeEventListener('afterprint', this.handleAfterPrint);
    document.body.classList.remove('iso-sheet-print');
    this.pageStyle?.remove();
    this.pageStyle = null;
    if (this.previewCanvas) this.previewCanvas.nativeElement.style.cssText = this.previewStyle;
    this.printingSheet.set(false);
  }
}
