import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EquipoBulkRow, SspV25FeaturesService } from '../../../core/api/ssp-v25-features.service';
import { Usuario } from '../../../core/auth/auth.models';
import { SspAuthService } from '../../../core/auth/auth.service';
import { XlsxImportService } from '../../../core/export/xlsx-import.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { SspDialogService } from '../../../core/layout/ssp-dialog.service';
import { SspDomainStore } from '../../cartera/data-access/ssp-domain.store';
import { ProyectoSsp } from '../../cartera/models/ssp.models';
import { IconComponent } from '../../shared/icons/icon.component';

interface DeptGroup {
  dep: string;
  projects: ProyectoSsp[];
  unassignedCount: number;
}

@Component({
  selector: 'app-equipo-page',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './equipo-page.component.html',
})
export class EquipoPageComponent {
  readonly auth = inject(SspAuthService);
  readonly store = inject(SspDomainStore);
  readonly v25 = inject(SspV25FeaturesService);
  private readonly xlsxImport = inject(XlsxImportService);
  private readonly layout = inject(LayoutStore);
  private readonly dialog = inject(SspDialogService);

  readonly activeTab = signal<'zona' | 'eqp' | 'xl'>('zona');
  readonly search = signal<string>('');
  readonly filterUo = signal<string>('');
  readonly filterEstado = signal<string>('all');
  readonly selectedUserId = signal<string>('');
  readonly collapsedDepts = signal<Record<string, boolean>>({});
  readonly groupBulkReg = signal<Record<string, string>>({});

  readonly bulkFileName = signal<string>('');
  readonly bulkRows = signal<EquipoBulkRow[]>([]);
  readonly bulkError = signal<string>('');

  readonly scopedProjects = computed<ProyectoSsp[]>(() => {
    const me = this.auth.currentUser();
    const list = this.v25.projectsEnriched();
    if (this.auth.isCoordUser(me)) return list.filter((p) => this.v25.coordCovers(me, p));
    if (me.rol === 'jefe') return list.filter((p) => p.uo === me.area);
    return list;
  });

  readonly teamUsers = computed<Usuario[]>(() => {
    const me = this.auth.currentUser();
    const pool = this.v25.teamUsers().length ? this.v25.teamUsers() : [me];
    const all = pool.filter((u) => u.activo !== false);
    if (this.auth.isCoordUser(me) || me.rol === 'jefe') {
      return all.filter((u) => u.area === me.area && u.rol === 'reg');
    }
    return all.filter((u) => u.rol === 'reg');
  });

  readonly validatorUsers = computed<Usuario[]>(() =>
    this.teamUsers().filter((u) => this.v25.canValUser(u)),
  );

  readonly filteredProjects = computed<ProyectoSsp[]>(() => {
    const q = this.search().trim().toLowerCase();
    const uo = this.filterUo();
    const est = this.filterEstado();
    const uid = this.selectedUserId();

    return this.scopedProjects().filter((p) => {
      if (uo && p.uo !== uo) return false;
      if (est === 'unassigned' && p.asig) return false;
      if (est === 'assigned' && !p.asig) return false;
      if (est === 'noVal' && p.asigV) return false;
      if (uid && p.asig !== uid && this.v25.vldOf(p) !== uid) return false;
      if (q) {
        const hay = `${p.cui} ${p.corto} ${p.nombre} ${p.dep} ${p.prov}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly groupedByDept = computed<DeptGroup[]>(() => {
    const map = new Map<string, ProyectoSsp[]>();
    for (const p of this.filteredProjects()) {
      const dep = p.dep || 'Sin departamento';
      const arr = map.get(dep) ?? [];
      arr.push(p);
      map.set(dep, arr);
    }
    return Array.from(map.entries())
      .map(([dep, projects]) => ({
        dep,
        projects,
        unassignedCount: projects.filter((x) => !x.asig).length,
      }))
      .sort((a, b) => a.dep.localeCompare(b.dep));
  });

  readonly userLoad = computed(() => {
    const projs = this.scopedProjects();
    const users = this.teamUsers();
    const avg = users.length > 0 ? projs.length / users.length : 0;
    return users.map((user) => {
      const regCount = projs.filter((p) => p.asig === user.id).length;
      const valCount = projs.filter((p) => this.v25.vldOf(p) === user.id).length;
      return {
        user,
        regCount,
        valCount,
        cargaAlta: avg > 0 && regCount > avg * 2,
      };
    });
  });

  readonly validBulkCount = computed<number>(() => this.bulkRows().filter((r) => r.ok).length);

  toggleDept(dep: string): void {
    this.collapsedDepts.update((curr) => ({ ...curr, [dep]: !curr[dep] }));
  }

  setGroupBulkReg(dep: string, userId: string): void {
    this.groupBulkReg.update((curr) => ({ ...curr, [dep]: userId }));
  }

  assignGroupDept(group: DeptGroup, onlyUnassigned: boolean): void {
    const regId = this.groupBulkReg()[group.dep];
    if (!regId) {
      this.layout.showToast('Selecciona un registrador para asignar al grupo.');
      return;
    }
    const targets = onlyUnassigned ? group.projects.filter((p) => !p.asig) : group.projects;
    for (const p of targets) {
      const val = p.asigV === regId ? '' : p.asigV || '';
      this.v25.assignProject(p.cui, regId, val, `Asignación grupal ${group.dep}`);
    }
    this.layout.showToast(`Se asignaron ${targets.length} proyectos en ${group.dep}.`);
  }

  updateAssignment(project: ProyectoSsp, newAsig: string, newAsigV: string): void {
    if (!this.auth.canManageEquipo()) return;
    if (newAsig && newAsigV && newAsig === newAsigV) {
      this.layout.showToast('El registrador y el validador deben ser personas distintas.');
      return;
    }
    this.v25.assignProject(project.cui, newAsig, newAsigV);
    this.layout.showToast(`Asignación actualizada para CUI ${project.cui}.`);
  }

  async toggleValidatorRole(user: Usuario): Promise<void> {
    const nextVal = !user.valida;
    const motivo = await this.dialog.prompt({
      title: nextVal ? 'Habilitar como Validador' : 'Cambiar a Registrador',
      message: nextVal
        ? `¿Deseas habilitar a ${user.nombre} como Validador en tu subunidad?`
        : `Al pasar a ${user.nombre} a Registrador se liberarán sus validaciones asignadas (pasarán al coordinador).`,
      placeholder: 'Ingresa el motivo del cambio de perfil...',
      confirmLabel: nextVal ? 'Habilitar Validador' : 'Confirmar cambio',
      tone: nextVal ? 'primary' : 'danger',
    });
    if (!motivo) return;
    this.v25.toggleTeamUserValidator(user.id, nextVal, motivo);
    this.layout.showToast(`Perfil actualizado para ${user.nombre}.`);
  }

  toggleUserFilter(userId: string): void {
    this.selectedUserId.update((curr) => (curr === userId ? '' : userId));
  }

  downloadTemplate(): void {
    const usersById = new Map(this.teamUsers().map((u) => [u.id, u.nombre]));
    const lines = ['CUI;Proyecto;Departamento;Provincia;Registrador;Validador'];
    for (const p of this.scopedProjects()) {
      const regName = p.asig ? usersById.get(p.asig) ?? p.asig : '';
      const valName = p.asigV ? usersById.get(p.asigV) ?? p.asigV : '';
      lines.push(`${p.cui};"${(p.nombre || p.corto).replace(/"/g, '""')}";${p.dep};${p.prov};${regName};${valName}`);
    }
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla_asignacion_equipo.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async onBulkFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.bulkError.set('');
    this.bulkFileName.set(file.name);
    try {
      const wb = await this.xlsxImport.parseFile(file);
      const rows = wb.sheets[0]?.rows ?? [];
      const parsed = this.v25.parseEquipoRows(rows);
      this.bulkRows.set(parsed);
      if (!parsed.length) {
        this.bulkError.set('No se encontraron filas válidas con columna CUI.');
      }
    } catch (err) {
      this.bulkError.set(err instanceof Error ? err.message : 'No se pudo leer el archivo.');
      this.bulkRows.set([]);
    }
    input.value = '';
  }

  applyBulk(): void {
    const applied = this.v25.applyEquipoBatch(this.bulkRows());
    if (applied > 0) {
      this.layout.showToast(`Se aplicaron ${applied} asignaciones al equipo.`);
      this.bulkRows.set([]);
      this.bulkFileName.set('');
      this.activeTab.set('zona');
    }
  }
}
