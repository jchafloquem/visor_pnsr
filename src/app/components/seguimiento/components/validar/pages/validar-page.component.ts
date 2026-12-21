import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SspV25FeaturesService } from '../../../core/api/ssp-v25-features.service';
import { SspAuthService } from '../../../core/auth/auth.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { SspDialogService } from '../../../core/layout/ssp-dialog.service';
import { SspDomainStore } from '../../cartera/data-access/ssp-domain.store';
import { ProyectoSsp, RiesgoSsp } from '../../cartera/models/ssp.models';
import { IconComponent } from '../../shared/icons/icon.component';

interface PendingSegItem {
  project: ProyectoSsp;
  fecha: string;
  fis: number | null;
  detalle: string;
  estadoVal: 'pendiente' | 'validado' | 'observado';
  obs: string;
}

@Component({
  selector: 'app-validar-page',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './validar-page.component.html',
})
export class ValidarPageComponent {
  readonly auth = inject(SspAuthService);
  readonly store = inject(SspDomainStore);
  readonly v25 = inject(SspV25FeaturesService);
  private readonly layout = inject(LayoutStore);
  private readonly dialog = inject(SspDialogService);

  readonly activeTab = signal<'avances' | 'riesgos'>('avances');

  readonly myValProjects = computed<ProyectoSsp[]>(() =>
    this.v25.projectsEnriched().filter((p) => this.v25.canValProject(p)),
  );

  readonly pendingAvances = computed<PendingSegItem[]>(() => {
    const me = this.auth.currentUser();
    const segs = this.store.seguimientos();
    const vals = this.v25.segValidaciones();
    const out: PendingSegItem[] = [];
    for (const project of this.myValProjects()) {
      const seg = segs[project.cui];
      if (!seg) continue;
      if (seg.u && (seg.u === me.id || seg.u === me.nombre)) continue;
      const val = vals[project.cui];
      const estadoVal = val?.valEstado ?? seg.valEstado ?? 'pendiente';
      if (estadoVal === 'validado') continue;
      out.push({
        project,
        fecha: seg.f,
        fis: seg.fis ?? project.fis ?? null,
        detalle: seg.det,
        estadoVal,
        obs: val?.valObs ?? seg.valObs ?? '',
      });
    }
    return out;
  });

  readonly pendingRiesgos = computed<Array<{ risk: RiesgoSsp; project: ProyectoSsp | undefined }>>(() => {
    const allowedCuis = new Set(this.myValProjects().map((p) => p.cui));
    const byCui = this.store.projectByCui();
    return this.store
      .riesgos()
      .filter((r) => allowedCuis.has(r.cui) && r.estado !== 'Cerrado' && r.val !== 'Validado')
      .map((risk) => ({ risk, project: byCui[risk.cui] }));
  });

  approveAvance(cui: string): void {
    this.v25.validateWeeklyProgress(cui, 'validado');
    this.layout.showToast(`Avance semanal del CUI ${cui} validado.`);
  }

  async openObsAvance(cui: string): Promise<void> {
    const txt = await this.dialog.prompt({
      title: `Observar avance · CUI ${cui}`,
      message: 'Describe qué debe subsanar o sustentar el registrador para validar este avance.',
      placeholder: 'Escribe el motivo de la observación...',
      confirmLabel: 'Enviar observación',
      tone: 'danger',
    });
    if (!txt) return;
    this.v25.validateWeeklyProgress(cui, 'observado', txt);
    this.layout.showToast(`Avance semanal del CUI ${cui} observado.`);
  }

  openProject(cui: string): void {
    this.layout.openDrawer({ kind: 'proj', key: cui, label: `Proyecto ${cui}`, cui });
  }

  openRisk(riskId: string): void {
    this.layout.openDrawer({ kind: 'risk', key: riskId, label: `Riesgo ${riskId}`, id: riskId });
  }
}
