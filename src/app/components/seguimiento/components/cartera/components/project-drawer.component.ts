import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import { SspV12FeaturesService } from '../../../core/api/ssp-v12-features.service';
import { SspV25FeaturesService } from '../../../core/api/ssp-v25-features.service';
import { SspAuthService } from '../../../core/auth/auth.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { IconComponent } from '../../shared/icons/icon.component';
import { ExternalSourceBadgeComponent } from '../../shared/ui/external-source-badge/external-source-badge.component';
import { RiskTableComponent } from '../../shared/ui/risk-table.component';
import { CurvaSComponent } from '../../shared/visualizations/curva-s/curva-s.component';
import { CurvaSWeeklyPoint } from '../../shared/visualizations/curva-s/curva-s.models';
import { SparklineComponent } from '../../shared/visualizations/sparkline/sparkline.component';
import { AyudaMemoriaPreviewComponent } from '../../reportes/components/ayuda-memoria-preview.component';
import {
  buildAmEjecutiva,
  buildAmPlainText,
  buildAmRiesgos,
} from '../../reportes/domain/ayuda-memoria.builder';
import { HttpProyectosRepository } from '../data-access/http-proyectos.repository';
import { SspDomainStore } from '../data-access/ssp-domain.store';
import {
  buildIaTexto,
  computeProyeccion,
  diffDays,
  formatDateShort,
  formatSoles,
} from '../domain/project-projection.rules';
import { NivelRiesgo } from '../models/ssp.models';

type ProjectDrawerTab = 'res' | 'av' | 'hitos' | 'pc' | 'riesgos' | 'comp' | 'dtb' | 'am';

@Component({
  selector: 'app-project-drawer',
  standalone: true,
  imports: [
    RouterLink,
    IconComponent,
    ExternalSourceBadgeComponent,
    CurvaSComponent,
    SparklineComponent,
    RiskTableComponent,
    AyudaMemoriaPreviewComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col flex-auto min-h-0 overflow-hidden' },
  templateUrl: './project-drawer.component.html',
  styleUrl: './project-drawer.component.css',
})
export class ProjectDrawerComponent {
  readonly store = inject(SspDomainStore);
  readonly auth = inject(SspAuthService);
  readonly layout = inject(LayoutStore);
  readonly v12 = inject(SspV12FeaturesService);
  readonly v25 = inject(SspV25FeaturesService);
  private readonly httpRepo = inject(HttpProyectosRepository);
  private readonly http = inject(HttpClient);
  private readonly apiBase = (environment.sscpiApiUrl || '/api/v1').replace(/\/+$/, '');

  readonly iaBackend = signal<{
    cui: string;
    texto: string;
    acciones: string[];
    motor: string;
    modelo: string;
    usaIaGenerativa: boolean;
    generadoEn: string;
  } | null>(null);
  readonly iaLoading = signal<boolean>(false);

  readonly destrabeFicha = computed(() => this.v25.destrabeMap()[this.cui()] ?? null);

  readonly isSaldoObra = computed(() => {
    const p = this.project();
    return p ? this.v12.isSaldoObra(p) : false;
  });

  readonly cartasFianza = computed(() => {
    const p = this.project();
    return p ? this.v12.getCartasFianza(p) : [];
  });

  readonly sspAdelantos = computed(() => this.project()?.ssp?.adelantos ?? []);
  readonly sspLiquidacion = computed(() => this.project()?.ssp?.liquidacion ?? null);
  readonly sspAmpliaciones = computed(() => this.project()?.ssp?.ampliaciones ?? null);
  readonly sspMetas = computed(() => this.project()?.ssp?.metasSaneamiento ?? null);

  readonly valorizaciones = computed(() => {
    const p = this.project();
    return p ? this.v12.getValorizaciones(p) : [];
  });

  readonly googleMapsUrl = computed(() => {
    const p = this.project();
    return p && p.lat != null && p.lng != null
      ? `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`
      : '';
  });

  readonly cui = input.required<string>();
  readonly initialTab = input<string>('res');

  readonly activeTab = signal<ProjectDrawerTab>('res');
  readonly amType = signal<'ej' | 'rg'>('ej');
  readonly editingHitoId = signal<string | null>(null);
  readonly newHitoDate = signal<string>('');
  readonly newHitoReason = signal<string>('');
  readonly createHitoName = signal<string>('');
  readonly createHitoType = signal<'T' | 'P'>('T');
  readonly createHitoDate = signal<string>('');
  readonly savingNewHito = signal<boolean>(false);
  readonly conciliatingId = signal<number | null>(null);
  readonly conciliationComment = signal<string>('');

  readonly contrastes = computed(() => this.store.contrastesByCui()[this.cui()] ?? []);

  get corte(): string {
    return this.auth.fechaCorte();
  }

  readonly previousDrawer = this.layout.previousDrawer;

  private lastTabSyncKey = '';

  constructor() {
    effect(() => {
      const targetCui = this.cui();
      const tab = this.initialTab() as ProjectDrawerTab;
      const syncKey = `${targetCui}|${tab}`;
      if (syncKey !== this.lastTabSyncKey) {
        this.lastTabSyncKey = syncKey;
        if (['res', 'av', 'hitos', 'pc', 'riesgos', 'comp', 'dtb', 'am'].includes(tab)) {
          this.activeTab.set(tab);
        } else {
          this.activeTab.set('res');
        }
      }
      if (targetCui && this.auth.hasBackendSession()) {
        this.store.loadFicha360(targetCui);
        this.v12.loadCartasFianza(targetCui);
        this.v12.loadValorizaciones(targetCui);
        void this.loadLecturaIa(targetCui, false);
      }
    });
  }

  devPctOf(dev: number, pim: number): number {
    if (!pim || pim <= 0) return 0;
    return Math.min(100, Math.max(0, (dev / pim) * 100));
  }

  readonly project = computed(() => this.store.getProject(this.cui()));

  readonly riskLevel = computed(() => this.store.getProjectLevel(this.cui()));

  readonly projectRisks = computed(() => this.store.getProjectRisks(this.cui()));

  readonly activeProjectRisks = computed(() => this.store.getProjectActiveRisks(this.cui()));

  readonly projectCommitments = computed(() =>
    this.store.compromisos().filter((c) => c.cui === this.cui())
  );

  readonly currentSeg = computed(() => this.store.seguimientos()[this.cui()]);

  readonly canEditProject = computed(() => {
    const p = this.project();
    return p ? this.auth.canEditUnit(p.uo) : false;
  });

  readonly tabs = computed<ReadonlyArray<{ key: ProjectDrawerTab; label: string }>>(() => {
    const p = this.project();
    const hitosCount = p ? p.hitos.length : 0;
    const activeRisksCount = this.activeProjectRisks().length;
    const compCount = this.projectCommitments().length;
    return [
      { key: 'res', label: 'Resumen' },
      { key: 'av', label: 'Avance' },
      { key: 'hitos', label: `Hitos (${hitosCount})` },
      { key: 'pc', label: 'Presupuesto y contrato' },
      { key: 'riesgos', label: `Riesgos (${activeRisksCount})` },
      { key: 'comp', label: `Compromisos (${compCount})` },
      { key: 'dtb', label: 'Destrabe' },
      { key: 'am', label: 'Ayuda memoria' },
    ];
  });

  readonly summaryKpis = computed(() => {
    const p = this.project();
    if (!p) return [];
    const anio = (this.auth.fechaCorte() || '').slice(0, 4) || String(new Date().getFullYear());
    const execPct = p.pim ? ((p.dev / p.pim) * 100).toFixed(1) : '0.0';
    const items = [
      { label: `PIM ${anio}`, value: formatSoles(p.pim) },
      { label: 'Devengado', value: `${formatSoles(p.dev)} · ${execPct} %` },
      {
        label: 'Avance físico',
        value: p.fis != null ? `${p.fis} % (prog. ${p.prog} %)` : '—',
      },
      { label: `¿Culmina en ${anio}?`, value: p.culm },
    ];
    if (p.priX) {
      items.push({
        label: 'Meta priorizada',
        value: `${p.priX.meta} · ${formatDateShort(p.priX.fm)}`,
      });
    }
    items.push({
      label: 'Beneficiarios',
      value: `${p.benef.toLocaleString('es-PE')} hab.`,
    });
    return items;
  });

  readonly proyeccion = computed(() => {
    const p = this.project();
    return p ? computeProyeccion(p, this.auth.fechaCorte()) : null;
  });

  readonly iaLectura = computed(() => {
    const p = this.project();
    const o = this.proyeccion();
    if (!p || !o) return null;
    const remote = this.iaBackend();
    if (remote && remote.cui === p.cui && remote.texto) {
      return {
        t: remote.texto,
        acc: remote.acciones ?? [],
        usaIa: remote.usaIaGenerativa,
        badge: remote.usaIaGenerativa ? `IA · ${remote.modelo}` : 'Motor de reglas · SIGEPIR',
      };
    }
    const local = buildIaTexto(p, o, this.projectRisks(), this.store.parametros(), this.auth.fechaCorte());
    return {
      ...local,
      usaIa: false,
      badge: 'Motor de reglas · SIGEPIR',
    };
  });

  async loadLecturaIa(cui: string, refresh: boolean): Promise<void> {
    this.iaLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{
          cui: string;
          texto: string;
          acciones: string[];
          motor: string;
          modelo: string;
          usaIaGenerativa: boolean;
          generadoEn: string;
        }>(`${this.apiBase}/proyectos/${encodeURIComponent(cui)}/lectura-ia`, {
          params: { refresh: String(refresh) },
        })
      );
      if (res && res.cui === this.cui()) {
        this.iaBackend.set(res);
      }
    } catch {
      // Fallback silencioso a motor de reglas local si el servicio IA no responde
    } finally {
      this.iaLoading.set(false);
    }
  }

  readonly assignedUserName = computed(() => {
    const p = this.project();
    return p ? this.auth.getUserById(p.asig).nombre : '—';
  });

  readonly curvaSPoints = computed<readonly CurvaSWeeklyPoint[] | null>(() => {
    const p = this.project();
    if (!p || !p.cv) return null;
    const corte = this.auth.fechaCorte();
    const sg = this.store.seguimientos()[p.cui];
    const hasRecentSeg = !!sg && diffDays(corte, sg.f) <= 6;
    return p.cv.map((pt) => {
      if (pt.f === corte && hasRecentSeg && sg) {
        return {
          ...pt,
          recordedBy: this.auth.getUserById(sg.u).nombre,
          detail: sg.det,
        };
      }
      return pt;
    });
  });

  readonly enrichedHitos = computed(() => {
    const p = this.project();
    if (!p) return [];
    const corte = this.auth.fechaCorte();
    const rs = this.projectRisks();
    const params = this.store.parametros();
    const anticip =
      params.exc[p.cui]?.hito ?? params.dias[p.uo]?.hito ?? 15;

    return p.hitos.map((h) => {
      const d = diffDays(h.f, corte);
      const done = h.est === 'Cumplido' || !!h.real;
      const linkedRisk = rs.find((r) => r.hito === h.id) || null;
      const dotBeforeClass = done
        ? 'before:bg-verde-eficiencia'
        : d < 0
          ? 'before:bg-rojo-nacional'
          : d <= anticip
            ? 'before:bg-risk-mid'
            : 'before:bg-ink-muted';
      const badgeClass = done
        ? 'bg-risk-low-bg text-risk-low-text'
        : d < 0
          ? 'bg-risk-high-bg text-risk-high-text'
          : d <= anticip
            ? 'bg-risk-mid-bg text-risk-mid-text'
            : 'bg-surface-subtle text-ink-muted';
      const badgeText = done
        ? 'CUMPLIDO'
        : d < 0
          ? `VENCIDO HACE ${Math.abs(d)} D`
          : d <= anticip
            ? `VENCE EN ${d} D`
            : 'PENDIENTE';

      return { h, done, linkedRisk, dotBeforeClass, badgeClass, badgeText };
    });
  });

  readonly budgetRows = computed(() => {
    const p = this.project();
    if (!p) return [];
    const pr = p.pres;
    const rows = [
      { label: 'PIA', amount: pr.pia },
      { label: 'PIM', amount: pr.pim },
      { label: 'Certificado', amount: pr.cert },
      { label: 'Comprometido', amount: pr.comp },
      { label: 'Devengado', amount: pr.dev },
      { label: 'Girado', amount: pr.gir ?? 0 },
    ];
    return rows.map((r) => ({
      ...r,
      pct: pr.pim ? Math.min(100, (r.amount / pr.pim) * 100) : 0,
    }));
  });

  /** Calidad del dato V1: fechas con año fuera de rango (ej. 2109) se marcan como «dato observado» y no entran en cálculos de plazo. */
  isObservedDate(iso: string | null | undefined): boolean {
    if (!iso || iso.length < 4) return false;
    const year = Number(iso.slice(0, 4));
    if (Number.isNaN(year)) return false;
    return year < 1990 || year > new Date().getFullYear() + 15;
  }

  readonly contractDueDays = computed(() => {
    const p = this.project();
    if (!p || !p.contrato.fin || this.isObservedDate(p.contrato.fin)) return null;
    const d = diffDays(p.contrato.fin, this.auth.fechaCorte());
    return d >= 0 && d <= 30 ? d : null;
  });

  readonly garantiaDueSoon = computed(() => {
    const p = this.project();
    if (!p || !p.contrato.garantia || this.isObservedDate(p.contrato.garantia)) return false;
    return diffDays(p.contrato.garantia, this.auth.fechaCorte()) <= 30;
  });

  /** Antigüedad del paquete mensual OECE / SEACE: ámbar >= 35 días, rojo >= 50 días (regla funcional V1). */
  readonly seaceFreshness = computed<{
    label: string;
    cls: string;
    tooltip: string;
  } | null>(() => {
    const seace = this.project()?.contrato.seaceOece;
    const rawDate = seace?.fechaPaquete || seace?.fechaActualizacion;
    if (!rawDate) return null;

    const todayIso = new Date().toISOString().slice(0, 10);
    const days = Math.max(0, -diffDays(rawDate, todayIso));
    const ym = rawDate.length >= 7 ? `${rawDate.slice(5, 7)}/${rawDate.slice(0, 4)}` : rawDate;

    if (days >= 50) {
      return {
        label: `Paquete OECE ${ym} · ${days} d`,
        cls: 'bg-risk-high-bg text-risk-high-text border-risk-high/30',
        tooltip: `Paquete mensual OECE (${rawDate}) con ${days} días de antigüedad (umbral rojo ≥ 50 días).`,
      };
    }
    if (days >= 35) {
      return {
        label: `Paquete OECE ${ym} · ${days} d`,
        cls: 'bg-risk-mid-bg text-risk-mid-text border-risk-mid/30',
        tooltip: `Paquete mensual OECE (${rawDate}) con ${days} días de antigüedad (umbral ámbar ≥ 35 días).`,
      };
    }
    return {
      label: `Paquete OECE ${ym}`,
      cls: 'bg-risk-low-bg text-risk-low-text border-risk-low/30',
      tooltip: `Paquete mensual OECE (${rawDate}) al día (${days} días; ámbar a los 35 d, rojo a los 50 d).`,
    };
  });

  readonly frequentSuggestions = computed(() => {
    return this.store.getSuggestionsForProject(this.cui());
  });

  readonly projectZona = computed(() => {
    const p = this.project();
    return p?.zona || 'Sierra';
  });

  readonly amDocument = computed(() => {
    const p = this.project();
    if (!p) return null;
    const corte = this.auth.fechaCorte();
    if (this.amType() === 'ej') {
      return buildAmEjecutiva(
        p,
        this.store.riesgos(),
        this.store.compromisos(),
        this.store.seguimientos(),
        this.store.parametros(),
        corte
      );
    }
    return buildAmRiesgos(
      p,
      this.store.riesgos(),
      this.store.revisiones(),
      this.store.parametros(),
      corte
    );
  });

  formatDate(iso: string | undefined | null): string {
    return formatDateShort(iso);
  }

  formatSoles(amount: number): string {
    return formatSoles(amount);
  }

  getRiskBadgeClass(level: NivelRiesgo | null): string {
    switch (level) {
      case 'CRÍTICO':
        return 'bg-risk-crit text-white';
      case 'ALTA':
        return 'bg-risk-high-bg text-risk-high-text';
      case 'MODERADA':
        return 'bg-risk-mid-bg text-risk-mid-text';
      case 'BAJA':
        return 'bg-risk-low-bg text-risk-low-text';
      default:
        return 'bg-surface-subtle text-ink-muted';
    }
  }

  getSuggestionLevel(pLab: string, iLab: string): NivelRiesgo {
    return this.store.getRiskLevel({
      p: pLab as 'Moderada',
      i: iLab as 'Moderado',
      mitigable: true,
    });
  }

  getCommitmentDotClass(est: string, f: string): string {
    if (est === 'Cumplido') return 'bg-verde-eficiencia';
    if (diffDays(f, this.auth.fechaCorte()) < 0) return 'bg-rojo-nacional';
    return 'bg-risk-mid';
  }

  openSeguimientoDrawer(): void {
    const p = this.project();
    if (!p) return;
    this.layout.openDrawer({
      kind: 'seg',
      key: p.cui,
      cui: p.cui,
      label: 'Volver al registro semanal',
    });
  }

  openRiskDrawer(id: string): void {
    this.layout.openDrawer({
      kind: 'risk',
      key: id,
      id,
      label: `Volver al riesgo ${id}`,
    });
  }

  openNewRiskForHito(hitoId: string): void {
    const p = this.project();
    if (!p) return;
    this.layout.openDrawer({
      kind: 'risk',
      key: `n-${p.cui}-${hitoId}`,
      cui: p.cui,
      hitoId,
      label: 'Volver al nuevo riesgo',
    });
  }

  openNewRiskWithSuggestion(sugIdx: number): void {
    const p = this.project();
    if (!p) return;
    this.layout.openDrawer({
      kind: 'risk',
      key: `n-${p.cui}-sug-${sugIdx}`,
      cui: p.cui,
      hitoId: `sug:${sugIdx}`,
      label: 'Volver al nuevo riesgo',
    });
  }

  openCommitmentDrawer(id: string): void {
    this.layout.openDrawer({
      kind: 'comp',
      key: id,
      id,
      cui: this.cui(),
      label: `Volver al compromiso ${id}`,
    });
  }

  openNewCommitment(): void {
    this.layout.openDrawer({
      kind: 'comp',
      key: 'n-' + this.cui(),
      cui: this.cui(),
      label: 'Volver al nuevo compromiso',
    });
  }

  markRisksReviewed(): void {
    this.store.recordWeeklyRiskReview(this.cui()).subscribe((ok) => {
      if (!ok) {
        this.layout.showToast('No se pudo registrar la revisión semanal en el servidor', 'error');
        return;
      }
      this.layout.showToast(
        `Revisión semanal registrada por ${this.auth.currentUser().nombre}`,
        'success'
      );
    });
  }

  startReprogramHito(hitoId: string, currentFecha: string): void {
    this.editingHitoId.set(hitoId);
    this.newHitoDate.set(currentFecha);
    this.newHitoReason.set('');
  }

  cancelReprogramHito(): void {
    this.editingHitoId.set(null);
    this.newHitoDate.set('');
    this.newHitoReason.set('');
  }

  onNewHitoDateChange(event: Event): void {
    this.newHitoDate.set((event.target as HTMLInputElement).value);
  }

  onNewHitoReasonInput(event: Event): void {
    this.newHitoReason.set((event.target as HTMLInputElement).value);
  }

  canValidateProject(): boolean {
    const p = this.project();
    if (!p) return false;
    const me = this.auth.currentUser();
    if (this.auth.isAdmin()) return true;
    if (p.asigV && p.asigV === me.id) return true;
    return !p.asigV && this.auth.isCoord() && p.uo === me.area;
  }

  onCreateHitoNameInput(event: Event): void {
    this.createHitoName.set((event.target as HTMLInputElement).value);
  }

  onCreateHitoTypeChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.createHitoType.set(val === 'P' ? 'P' : 'T');
  }

  onCreateHitoDateInput(event: Event): void {
    this.createHitoDate.set((event.target as HTMLInputElement).value);
  }

  submitNewHito(): void {
    const p = this.project();
    if (!p || !this.httpRepo || this.savingNewHito()) return;
    const desc = this.createHitoName().trim();
    const fecha = this.createHitoDate().trim();
    if (desc.length < 5) {
      this.layout.showToast('Escribe el nombre del hito (mínimo 5 letras)', 'warning');
      return;
    }
    if (!fecha) {
      this.layout.showToast('Indica la fecha programada del hito', 'warning');
      return;
    }
    this.savingNewHito.set(true);
    this.httpRepo
      .crearHito(p.cui, { descripcion: desc, tipo: this.createHitoType(), fechaProgramada: fecha })
      .subscribe((res) => {
        this.savingNewHito.set(false);
        if (!res) {
          this.layout.showToast('No se pudo registrar el hito en el servidor', 'error');
          return;
        }
        this.createHitoName.set('');
        this.createHitoDate.set('');
        this.store.hydrateFromBackend();
        this.store.loadFicha360(p.cui);
        this.layout.showToast('Hito registrado correctamente', 'success');
      });
  }

  onValidateHito(hitoId: string, aprobar: boolean): void {
    const p = this.project();
    if (!p || !this.httpRepo) return;
    let motivo: string | null = null;
    if (!aprobar) {
      motivo = window.prompt('Motivo para retirar el hito:')?.trim() ?? '';
      if (motivo.length < 3) {
        this.layout.showToast('Debes escribir un motivo para retirar el hito', 'warning');
        return;
      }
    }
    this.httpRepo.validarHito(p.cui, hitoId, { aprobar, motivo }).subscribe((ok) => {
      if (!ok) {
        this.layout.showToast('No se pudo procesar la validación del hito', 'error');
        return;
      }
      this.store.hydrateFromBackend();
      this.store.loadFicha360(p.cui);
      this.layout.showToast(aprobar ? 'Hito validado' : 'Hito retirado', 'success');
    });
  }

  saveReprogramHito(hitoId: string): void {
    const fechaNueva = this.newHitoDate().trim();
    const motivo = this.newHitoReason().trim();
    if (!fechaNueva || !motivo) {
      this.layout.showToast('Indica la nueva fecha programada y el motivo de reprogramación', 'warning');
      return;
    }

    const cui = this.cui();
    const applyLocal = (): void => {
      this.store.proyectos.update((list) =>
        list.map((p) => {
          if (p.cui !== cui) return p;
          return {
            ...p,
            hitos: p.hitos.map((h) => (h.id === hitoId ? { ...h, f: fechaNueva } : h)),
          };
        })
      );
      this.cancelReprogramHito();
      this.layout.showToast('Hito reprogramado', 'success');
    };

    const numId = Number(hitoId);
    if (!Number.isNaN(numId) && this.auth.hasBackendSession()) {
      const version = this.project()?.hitos.find((h) => h.id === hitoId)?.version;
      this.httpRepo.reprogramarHito(cui, numId, fechaNueva, motivo, version).subscribe((ok) => {
        if (!ok) {
          this.layout.showToast('No se pudo reprogramar el hito en el servidor', 'error');
          return;
        }
        applyLocal();
      });
      return;
    }

    applyLocal();
  }

  onConciliationCommentInput(event: Event): void {
    this.conciliationComment.set((event.target as HTMLInputElement).value);
  }

  resolverContraste(contrasteId: number, decision: 'ACEPTADA' | 'CORREGIDA'): void {
    const comentario =
      this.conciliationComment().trim() ||
      (decision === 'ACEPTADA'
        ? 'Validado y aceptado en revisión semanal'
        : 'Corregido según verificación física de campo');

    const cui = this.cui();
    this.httpRepo.conciliarContraste(cui, contrasteId, decision, comentario).subscribe((ok) => {
      if (!ok) {
        this.layout.showToast('No se pudo registrar la conciliación en el servidor', 'error');
        return;
      }
      this.conciliatingId.set(null);
      this.conciliationComment.set('');
      this.store.loadFicha360(cui);
      this.layout.showToast(`Discrepancia de avance marcada como ${decision.toLowerCase()}`, 'success');
    });
  }

  copyAyudaMemoriaText(): void {
    const doc = this.amDocument();
    if (!doc) return;
    const text = buildAmPlainText(doc);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard
        .writeText(text)
        .then(() =>
          this.layout.showToast('Texto copiado: pégalo en un correo o mensaje')
        )
        .catch(() => this.layout.showToast('No se pudo copiar'));
    } else {
      this.layout.showToast('No se pudo copiar');
    }
  }

  async exportOfficialTxt(): Promise<void> {
    const p = this.project();
    const doc = this.amDocument();
    if (!p || !doc) return;
    if (!this.auth.canExportProject(p.uo)) {
      this.layout.showToast(
        `Solo ${this.auth.formatAreaLabel(p.uo)}, UPP y la Dirección Ejecutiva pueden exportar este proyecto`
      );
      return;
    }
    try {
      if (this.auth.hasBackendSession()) {
        const file = await firstValueFrom(
          this.httpRepo.downloadAyudaMemoria(p.cui, this.amType(), 'txt')
        );
        if (file) {
          this.triggerBlobDownload(file.blob, file.fileName);
          this.store.refreshBitacora();
          this.layout.showToast(`Descargando ${file.fileName}`);
          return;
        }
      }
      const blob = new Blob([buildAmPlainText(doc)], { type: 'text/plain;charset=utf-8' });
      this.triggerBlobDownload(blob, `AyudaMemoria_${p.cui}.txt`);
      this.layout.showToast(`Descargando AyudaMemoria_${p.cui}.txt`);
    } catch {
      this.layout.showToast('No se pudo generar el TXT de la ayuda memoria');
    }
  }

  async exportWordDraft(): Promise<void> {
    const p = this.project();
    const doc = this.amDocument();
    if (!p || !doc) return;
    if (!this.auth.canExportWordDraft()) {
      this.layout.showToast('Tu perfil descarga la versión en PDF');
      return;
    }

    if (this.auth.hasBackendSession()) {
      const file = await firstValueFrom(
        this.httpRepo.downloadAyudaMemoria(p.cui, this.amType(), 'docx')
      );
      if (file) {
        this.triggerBlobDownload(file.blob, file.fileName);
        this.store.refreshBitacora();
        this.layout.showToast(`Descargando ${file.fileName}`);
        return;
      }
    }

    const me = this.auth.currentUser();
    const kind = this.amType() === 'rg' ? 'AMR' : 'AME';
    const tr = this.store.recordExportTrace(
      kind,
      `${p.nombre} (CUI ${p.cui})`,
      'Word (borrador)',
      buildAmPlainText(doc)
    );
    const clonedDoc = JSON.parse(JSON.stringify(doc)) as typeof doc;
    clonedDoc.blocks.push({
      k: 'note',
      t: `BORRADOR EDITABLE generado por ${me.nombre} (${this.auth.formatAreaLabel(me.area)}) el ${tr.fecha} a las ${tr.hora} · Código ${tr.cod}. No es la versión oficial: la oficial es el PDF que emite el sistema.`,
    });
    const { downloadDocxDraft } = await import('../../../core/export/docx-export.service');
    await downloadDocxDraft(clonedDoc);
    this.layout.showToast(`Descargando ${clonedDoc.file.replace('.docx', '_BORRADOR.docx')}`);
  }

  async exportOfficialPdf(): Promise<void> {
    const p = this.project();
    const doc = this.amDocument();
    if (!p || !doc) return;
    if (!this.auth.canExportProject(p.uo)) {
      this.layout.showToast(
        `Solo ${this.auth.formatAreaLabel(p.uo)}, UPP y la Dirección Ejecutiva pueden exportar este proyecto`
      );
      return;
    }
    this.layout.showToast('Preparando el PDF oficial en el servidor…');
    try {
      if (!this.auth.hasBackendSession()) {
        this.layout.showToast('Inicia sesión con el servidor para descargar el PDF oficial');
        return;
      }
      const file = await firstValueFrom(
        this.httpRepo.downloadAyudaMemoria(p.cui, this.amType(), 'pdf')
      );
      if (file) {
        this.triggerBlobDownload(file.blob, file.fileName);
        this.store.refreshBitacora();
        this.layout.showToast(`Descargando ${file.fileName}`);
        return;
      }
      this.layout.showToast('El servidor no devolvió el PDF. Inténtalo nuevamente.');
    } catch {
      this.layout.showToast('No se pudo generar el PDF desde el servidor');
    }
  }

  private triggerBlobDownload(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  goBack(): void {
    this.layout.goBackDrawer();
  }

  close(): void {
    this.layout.closeDrawer();
  }
}
