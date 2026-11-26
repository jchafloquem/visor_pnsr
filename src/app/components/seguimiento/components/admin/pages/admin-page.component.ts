import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AUDIT_EVENT_TYPES,
  PERFIL_DESCRIPTIONS,
  PERFIL_LABELS,
  perfilKeyOf,
  SspV12FeaturesService,
} from '../../../core/api/ssp-v12-features.service';
import {
  AreaUsuario,
  AuditEventTipo,
  PerfilBaseKey,
  UnidadOperativa,
  Usuario,
} from '../../../core/auth/auth.models';
import { SspAuthService } from '../../../core/auth/auth.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { UNIDADES_OPERATIVAS } from '../../cartera/models/ssp.models';
import { IconComponent } from '../../shared/icons/icon.component';

interface UserEditDraft {
  id?: string;
  nombre: string;
  cargo: string;
  area: AreaUsuario;
  sub: string;
  perfil: PerfilBaseKey;
  admin: boolean;
  extra: UnidadOperativa[];
  hasta: string;
  activo: boolean;
  motivo: string;
}

@Component({
  selector: 'app-admin-page',
  standalone: true,
  imports: [RouterLink, CdkTrapFocus, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4.5 w-full min-w-0' },
  templateUrl: './admin-page.component.html',
  styleUrl: './admin-page.component.css',
})
export class AdminPageComponent implements OnInit {
  readonly auth = inject(SspAuthService);
  readonly v12 = inject(SspV12FeaturesService);
  readonly layout = inject(LayoutStore);

  readonly activeTab = signal<'usr' | 'aud'>('usr');
  readonly userQuery = signal<string>('');
  readonly userUo = signal<string>('');
  readonly userPerfil = signal<'' | PerfilBaseKey>('');
  readonly userEstado = signal<'' | 'act' | 'off'>('');

  readonly audQuery = signal<string>('');
  readonly audTipo = signal<'' | AuditEventTipo>('');
  readonly audUser = signal<string>('');
  readonly audFrom = signal<string>('');
  readonly audTo = signal<string>('');

  readonly editingUser = signal<UserEditDraft | null>(null);
  readonly formError = signal<string | null>(null);

  readonly perfilKeys: readonly PerfilBaseKey[] = ['reg', 'regv', 'upp', 'jefe', 'dir', 'lec'];
  readonly perfilLabels = PERFIL_LABELS;
  readonly perfilDescriptions = PERFIL_DESCRIPTIONS;
  readonly auditTypes = AUDIT_EVENT_TYPES;
  readonly areas: readonly AreaUsuario[] = ['UTP', 'PIASAR', 'AMAZONÍA RURAL', 'UPP', 'DE'];
  readonly unidades: readonly UnidadOperativa[] = UNIDADES_OPERATIVAS;

  ngOnInit(): void {
    this.v12.hydrateAdminFromApi();
  }

  readonly profileCounts = computed(() => {
    const users = this.v12.adminUsers();
    return this.perfilKeys.map((k) => ({
      key: k,
      label: PERFIL_LABELS[k],
      count: users.filter((u) => perfilKeyOf(u) === k).length,
    }));
  });

  readonly activeUsersCount = computed(
    () => this.v12.adminUsers().filter((u) => u.activo !== false).length,
  );

  readonly filteredUsers = computed<Usuario[]>(() => {
    const q = this.userQuery().trim().toLowerCase();
    const uo = this.userUo();
    const perf = this.userPerfil();
    const est = this.userEstado();

    return this.v12.adminUsers().filter((u) => {
      if (uo && u.area !== uo) return false;
      if (perf && perfilKeyOf(u) !== perf) return false;
      if (est === 'act' && u.activo === false) return false;
      if (est === 'off' && u.activo !== false) return false;
      if (q) {
        const hay = `${u.nombre} ${u.cargo} ${u.sub} ${u.area}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly auditUsersList = computed(() => {
    const map = new Map<string, string>();
    for (const item of this.v12.auditLog()) {
      map.set(item.u, item.un);
    }
    return Array.from(map.entries())
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });

  readonly filteredAudit = computed(() => {
    const q = this.audQuery().trim().toLowerCase();
    const tipo = this.audTipo();
    const usr = this.audUser();
    const d1 = this.audFrom();
    const d2 = this.audTo();

    return this.v12.auditLog().filter((item) => {
      if (tipo && item.tipo !== tipo) return false;
      if (usr && item.u !== usr) return false;
      const day = item.ts.slice(0, 10);
      if (d1 && day < d1) return false;
      if (d2 && day > d2) return false;
      if (q) {
        const hay = `${item.un} ${item.acc} ${item.det} ${item.cui || ''} ${item.ref || ''} ${item.mot || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly auditKpis = computed(() => {
    const list = this.filteredAudit();
    const today = this.v12.todayIso();
    return {
      total: list.length,
      accesos: list.filter((x) => x.tipo === 'Acceso').length,
      usuarios: list.filter((x) => x.tipo === 'Usuarios y permisos').length,
      exportaciones: list.filter((x) => x.tipo === 'Exportaciones').length,
      hoy: this.v12.auditLog().filter((x) => x.ts.slice(0, 10) === today).length,
    };
  });

  readonly editSummary = computed(() => {
    const d = this.editingUser();
    if (!d) return { ve: '', podra: '' };
    const isAll = d.perfil === 'upp' || d.perfil === 'dir' || d.area === 'UPP' || d.area === 'DE';
    const units = isAll
      ? 'toda la cartera del PNSR'
      : [d.area, ...d.extra.filter((x) => x !== d.area)]
          .map((u) => this.auth.formatAreaLabel(u))
          .join(', ');

    const baseCan: Record<PerfilBaseKey, string> = {
      reg: 'registrar avances semanales, proyecciones y riesgos (quedan por validar)',
      regv: 'registrar y validar los riesgos de su unidad',
      upp: 'notificar riesgos, gestionar compromisos 2026, fijar parámetros y exportar MIRA',
      jefe: 'supervisar alertas, planes de acción y descargar reportes de su unidad',
      dir: 'ver reportes y registrar compromisos y decisiones ejecutivas',
      lec: 'consultar información en modo solo lectura',
    };
    const podra =
      baseCan[d.perfil] +
      (d.admin ? ', y además administrar usuarios, permisos y la bitácora de auditoría' : '');
    return { ve: units, podra };
  });

  getPerfilKey(u: Usuario): PerfilBaseKey {
    return perfilKeyOf(u);
  }

  togglePerfilCard(k: PerfilBaseKey): void {
    this.userPerfil.set(this.userPerfil() === k ? '' : k);
  }

  clearUserFilters(): void {
    this.userQuery.set('');
    this.userUo.set('');
    this.userPerfil.set('');
    this.userEstado.set('');
  }

  clearAuditFilters(): void {
    this.audQuery.set('');
    this.audTipo.set('');
    this.audUser.set('');
    this.audFrom.set('');
    this.audTo.set('');
  }

  viewUserHistory(userId: string): void {
    this.activeTab.set('aud');
    this.audUser.set(userId);
    this.audQuery.set('');
    this.audTipo.set('');
  }

  openNewUser(): void {
    this.formError.set(null);
    this.editingUser.set({
      nombre: '',
      cargo: '',
      area: 'UTP',
      sub: '',
      perfil: 'lec',
      admin: false,
      extra: [],
      hasta: '',
      activo: true,
      motivo: '',
    });
  }

  openEditUser(u: Usuario): void {
    this.formError.set(null);
    this.editingUser.set({
      id: u.id,
      nombre: u.nombre,
      cargo: u.cargo,
      area: u.area,
      sub: u.sub,
      perfil: perfilKeyOf(u),
      admin: Boolean(u.perms?.admin || u.rol === 'admin'),
      extra: [...(u.perms?.extra || [])],
      hasta: u.perms?.hasta || '',
      activo: u.activo !== false,
      motivo: '',
    });
  }

  closeModal(): void {
    this.editingUser.set(null);
    this.formError.set(null);
  }

  updateDraftField<K extends keyof UserEditDraft>(key: K, event: Event): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    const value =
      target.type === 'checkbox' ? (target as HTMLInputElement).checked : target.value;
    this.editingUser.update((curr) => {
      if (!curr) return curr;
      const next = { ...curr, [key]: value } as UserEditDraft;
      if (key === 'area') {
        next.extra = next.extra.filter((u) => u !== next.area);
      }
      return next;
    });
  }

  setDraftPerfil(perfil: PerfilBaseKey): void {
    this.editingUser.update((curr) => (curr ? { ...curr, perfil } : curr));
  }

  toggleExtraUnit(unit: UnidadOperativa, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.editingUser.update((curr) => {
      if (!curr) return curr;
      const set = new Set(curr.extra);
      if (checked) set.add(unit);
      else set.delete(unit);
      return { ...curr, extra: Array.from(set) };
    });
  }

  saveUser(): void {
    const d = this.editingUser();
    if (!d) return;
    const res = this.v12.saveAdminUser(d, d.motivo);
    if (!res.ok) {
      this.formError.set(res.error || 'Verifica los datos ingresados.');
      return;
    }
    this.closeModal();
    this.layout.showToast(res.message || 'Usuario guardado');
  }

  async exportAuditExcel(): Promise<void> {
    const rows = this.filteredAudit();
    const { downloadXlsxReport } = await import('../../../core/export/xlsx-export.service');
    const me = this.auth.currentUser();
    const tr = {
      cod: `PNSR-AUD-${Date.now().toString(36).slice(-6).toUpperCase()}`,
      kind: 'CAR' as const,
      label: 'Reporte de auditoría',
      fmt: 'Excel',
      u: me.id,
      fecha: this.v12.todayIso(),
      hora: this.v12.nowIso().slice(11, 16),
      corte: this.auth.fechaCorte(),
    };
    downloadXlsxReport(
      {
        sheet: 'Auditoría',
        title: 'Reporte de auditoría – Sistema de Seguimiento de Proyectos PNSR',
        file: `Reporte_auditoria_PNSR_${this.v12.todayIso()}.xlsx`,
        widths: [18, 22, 16, 20, 18, 24, 42, 20, 20, 32],
        head: [
          'Fecha y hora',
          'Usuario',
          'Unidad',
          'Perfil',
          'Tipo',
          'Acción',
          'Detalle',
          'Antes',
          'Después',
          'Motivo',
        ],
        rows: rows.map((x) => [
          x.ts.replace('T', ' '),
          x.un,
          this.auth.formatAreaLabel(x.area),
          PERFIL_LABELS[x.perf] || x.perf,
          x.tipo,
          x.acc,
          x.det,
          x.antes || '',
          x.despues || '',
          x.mot || '',
        ]),
      },
      me.nombre,
      this.auth.formatAreaLabel(me.area),
      tr,
    );
    this.layout.showToast(`Reporte de auditoría descargado (${rows.length} registros)`);
  }

  onInputSignal(sig: { set(v: string): void }, event: Event): void {
    sig.set((event.target as HTMLInputElement | HTMLSelectElement).value);
  }
}
