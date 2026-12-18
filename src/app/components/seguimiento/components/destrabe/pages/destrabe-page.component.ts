import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import {
  DEFAULT_PROCESO_SELECCION,
  DestrabePreviewRow,
  SspV25FeaturesService,
} from '../../../core/api/ssp-v25-features.service';
import { SspAuthService } from '../../../core/auth/auth.service';
import { ParsedWorkbook, XlsxImportService } from '../../../core/export/xlsx-import.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { SspDialogService } from '../../../core/layout/ssp-dialog.service';
import {
  DestrabeColMap,
  DestrabeProcesoEtapa,
  DestrabeRegistro,
  ProyectoSsp,
} from '../../cartera/models/ssp.models';
import { IconComponent } from '../../shared/icons/icon.component';
import { SspAlertBannerComponent } from '../../shared/ui/alert-banner/ssp-alert-banner.component';
import { ExternalSourceBadgeComponent } from '../../shared/ui/external-source-badge/external-source-badge.component';

const EO_HITOS: readonly string[] = [
  'Resolución / constatación física',
  'Elaboración de expediente de saldo',
  'Aprobación de expediente de saldo',
  'Proceso de selección de saldo',
  'Firma de contrato y entrega de terreno',
  'Reinicio / ejecución de obra',
];

@Component({
  selector: 'app-destrabe-page',
  standalone: true,
  imports: [FormsModule, IconComponent, SspAlertBannerComponent, ExternalSourceBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './destrabe-page.component.html',
})
export class DestrabePageComponent {
  readonly auth = inject(SspAuthService);
  readonly v25 = inject(SspV25FeaturesService);
  private readonly xlsxImport = inject(XlsxImportService);
  private readonly layout = inject(LayoutStore);
  private readonly dialog = inject(SspDialogService);
  private readonly http = inject(HttpClient);
  private readonly apiBase = (environment.sscpiApiUrl || '/api/v1').replace(/\/+$/, '');

  readonly seaceUploading = signal<boolean>(false);
  readonly seaceSuccess = signal<string>('');
  readonly seaceUpdatedAt = signal<string>('');

  readonly hitosOpciones = EO_HITOS;
  readonly search = signal<string>('');
  readonly filterEstado = signal<string>('all');
  readonly showImportPanel = signal<boolean>(false);
  readonly showIncludePanel = signal<boolean>(false);
  readonly includeCui = signal<string>('');
  readonly includeMotivo = signal<string>('');

  readonly editingCui = signal<string | null>(null);
  readonly editForm = signal<DestrabeRegistro>({
    cui: '',
    es: 'Paralizada',
    sub: '',
    mot: '',
    hito: '',
    fPar: '',
    fEst: '',
    estSit: '',
    acc: '',
    accR: '',
    resp: '',
    pres2027: null,
    apm2027: null,
    procesoSeleccion: DEFAULT_PROCESO_SELECCION.map((x) => ({ ...x })),
    det: '',
  });
  readonly dateValidationError = signal<string>('');

  readonly workbook = signal<ParsedWorkbook | null>(null);
  readonly selectedSheetIdx = signal<number>(0);
  readonly colMap = signal<DestrabeColMap>({ cui: 0, es: 1 });
  readonly previewRows = signal<DestrabePreviewRow[]>([]);
  readonly importError = signal<string>('');

  readonly paralizadasProjects = computed<ProyectoSsp[]>(() => {
    const dtb = this.v25.destrabeMap();
    return this.v25.projectsEnriched().filter(
      (p) => p.par || Boolean(dtb[p.cui]) || p.eo === 'Reactivada' || p.eo === 'Destrabada',
    );
  });

  readonly includableProjects = computed<ProyectoSsp[]>(() => {
    const existing = new Set(this.paralizadasProjects().map((p) => p.cui));
    return this.v25.projectsEnriched().filter((p) => !existing.has(p.cui));
  });

  readonly kpis = computed(() => {
    const list = this.paralizadasProjects();
    const dtb = this.v25.destrabeMap();
    const todayMs = Date.now();
    const staleCount = list.filter((p) => {
      const fUpd = dtb[p.cui]?.fUpd;
      if (!fUpd) return true;
      const ms = Date.parse(fUpd);
      return Number.isFinite(ms) && (todayMs - ms) / 86400000 > 7;
    }).length;
    return {
      paralizadas: list.filter((p) => (dtb[p.cui]?.es || p.eo || 'Paralizada') === 'Paralizada').length,
      reactivadas: list.filter((p) => (dtb[p.cui]?.es || p.eo) === 'Reactivada').length,
      destrabadas: list.filter((p) => (dtb[p.cui]?.es || p.eo) === 'Destrabada').length,
      sinActualizar: staleCount,
    };
  });

  readonly filteredList = computed(() => {
    const q = this.search().trim().toLowerCase();
    const est = this.filterEstado();
    const dtb = this.v25.destrabeMap();
    const todayMs = Date.now();
    return this.paralizadasProjects()
      .map((p) => {
        const ficha = dtb[p.cui] ?? null;
        const stale = !ficha?.fUpd || (todayMs - Date.parse(ficha.fUpd)) / 86400000 > 7;
        return {
          project: p,
          ficha,
          stale,
          estadoDestrabe: ficha?.es || p.eo || 'Paralizada',
        };
      })
      .filter((row) => {
        if (est !== 'all' && row.estadoDestrabe !== est) return false;
        if (q) {
          const hay = `${row.project.cui} ${row.project.nombre} ${row.project.corto} ${row.project.dep} ${row.ficha?.mot ?? ''} ${row.ficha?.hito ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  });

  readonly sheetHeaders = computed<string[]>(() => {
    const wb = this.workbook();
    if (!wb) return [];
    return wb.sheets[this.selectedSheetIdx()]?.rows[0] ?? [];
  });

  readonly validPreviewCount = computed<number>(() => this.previewRows().filter((r) => r.ok).length);

  openEdit(project: ProyectoSsp): void {
    const existing = this.v25.destrabeMap()[project.cui];
    const proceso: DestrabeProcesoEtapa[] = existing?.procesoSeleccion?.length
      ? existing.procesoSeleccion.map((x) => ({ ...x }))
      : DEFAULT_PROCESO_SELECCION.map((x) => ({ ...x }));

    this.dateValidationError.set('');
    this.editingCui.set(project.cui);
    this.editForm.set({
      cui: project.cui,
      es: existing?.es || project.eo || 'Paralizada',
      sub: existing?.sub || '',
      mot: existing?.mot || '',
      hito: existing?.hito || '',
      fPar: existing?.fPar || '',
      fEst: existing?.fEst || '',
      estSit: existing?.estSit || existing?.det || '',
      acc: existing?.acc || '',
      accR: existing?.accR || '',
      resp: existing?.resp || '',
      pres2027: existing?.pres2027 ?? null,
      apm2027: existing?.apm2027 ?? null,
      procesoSeleccion: proceso,
      det: existing?.det || '',
    });
  }

  saveEdit(): void {
    const form = this.editForm();
    if (!form.cui) return;
    const proc = form.procesoSeleccion ?? [];
    for (let i = 1; i < proc.length; i++) {
      if (proc[i - 1].prog && proc[i].prog && proc[i].prog! < proc[i - 1].prog!) {
        this.dateValidationError.set(
          `La fecha programada de "${proc[i].etapa}" no puede ser anterior a "${proc[i - 1].etapa}".`,
        );
        return;
      }
    }
    this.dateValidationError.set('');
    this.v25.saveDestrabe(form);
    this.editingCui.set(null);
    this.layout.showToast(`Ficha de destrabe actualizada para CUI ${form.cui}.`);
  }

  includeProject(): void {
    const cui = this.includeCui().trim();
    const motivo = this.includeMotivo().trim();
    if (!cui || !motivo) {
      this.layout.showToast('Selecciona un proyecto e ingresa el motivo de inclusión.');
      return;
    }
    this.v25.saveDestrabe({
      cui,
      es: 'Paralizada',
      mot: motivo,
      motivoInclusionRetiro: motivo,
      procesoSeleccion: DEFAULT_PROCESO_SELECCION.map((x) => ({ ...x })),
    });
    this.includeCui.set('');
    this.includeMotivo.set('');
    this.showIncludePanel.set(false);
    this.layout.showToast(`Proyecto CUI ${cui} incluido en seguimiento de destrabe.`);
  }

  async retireProject(cui: string): Promise<void> {
    const motivo = await this.dialog.prompt({
      title: `Retirar CUI ${cui} de destrabe`,
      message: 'Registra el motivo del retiro del seguimiento de obras paralizadas.',
      placeholder: 'Ej. Obra reactivada formalmente o retirada de matriz VMCS...',
      confirmLabel: 'Confirmar retiro',
      tone: 'danger',
    });
    if (!motivo) return;
    this.v25.retireDestrabe(cui, motivo);
    this.layout.showToast(`Proyecto CUI ${cui} retirado del seguimiento de destrabe.`);
  }

  async onOeceFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.importError.set('');
    this.seaceSuccess.set('');
    this.seaceUploading.set(true);
    try {
      const formData = new FormData();
      formData.append('csvFile', file, file.name);
      const res = await firstValueFrom(
        this.http.post<{ registrosLeidos?: number; registrosAplicados?: number; detalle?: string }>(
          `${this.apiBase}/sincronizacion/SEACE_OECE/ejecutar`,
          formData
        )
      );
      this.seaceUpdatedAt.set(new Date().toISOString().slice(0, 10));
      this.seaceSuccess.set(
        res?.detalle ||
          `Archivo OECE/SEACE procesado: ${res?.registrosAplicados ?? 0} fichas actualizadas (${res?.registrosLeidos ?? 0} procesos encontrados).`
      );
      this.v25.hydrateFromBackend();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo procesar el archivo OECE/SEACE.';
      this.importError.set(msg);
    } finally {
      this.seaceUploading.set(false);
    }
  }

  downloadTemplate(): void {
    const headers = ['CUI', 'Estado', 'SubEstado', 'Motivo', 'FechaParalizacion', 'FechaEstimada', 'AccionDestrabe', 'Responsable', 'Observacion'];
    const csv = `\uFEFF${headers.join(';')}\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla_obras_paralizadas_vmcs.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  openProject(cui: string): void {
    this.layout.openDrawer({ kind: 'proj', key: cui, label: `Proyecto ${cui}`, cui });
  }

  async onExcelSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.importError.set('');
    try {
      const wb = await this.xlsxImport.parseFile(file);
      this.workbook.set(wb);
      this.selectedSheetIdx.set(0);
      this.recomputeAutoMap(0);
      this.showImportPanel.set(true);
    } catch (err) {
      this.importError.set(err instanceof Error ? err.message : 'No se pudo procesar el archivo.');
    }
    input.value = '';
  }

  onSheetChange(idx: number): void {
    this.selectedSheetIdx.set(idx);
    this.recomputeAutoMap(idx);
  }

  private recomputeAutoMap(idx: number): void {
    const wb = this.workbook();
    const sheet = wb?.sheets[idx];
    if (!sheet?.rows.length) {
      this.previewRows.set([]);
      return;
    }
    const auto = this.v25.autoDetectDestrabeColumns(sheet.rows[0]);
    this.colMap.set(auto);
    this.previewRows.set(this.v25.previewDestrabeRows(sheet.rows, auto));
  }

  updateColMapping(key: keyof DestrabeColMap, colIndex: number): void {
    const next = { ...this.colMap(), [key]: colIndex };
    this.colMap.set(next);
    const sheet = this.workbook()?.sheets[this.selectedSheetIdx()];
    if (sheet) {
      this.previewRows.set(this.v25.previewDestrabeRows(sheet.rows, next));
    }
  }

  applyExcelImport(): void {
    const wb = this.workbook();
    const sheet = wb?.sheets[this.selectedSheetIdx()];
    if (!wb || !sheet) return;
    const log = this.v25.applyDestrabeCarga(wb.fileName, sheet.name, this.previewRows());
    this.layout.showToast(`Carga aplicada: ${log.aplicadas} obras actualizadas.`);
    this.workbook.set(null);
    this.previewRows.set([]);
    this.showImportPanel.set(false);
  }
}
