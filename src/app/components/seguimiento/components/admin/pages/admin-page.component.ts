import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SspAuthService } from '../../../core/auth/auth.service';
import { LayoutStore } from '../../../core/layout/layout.store';
import { IconComponent } from '../../shared/icons/icon.component';
import { SspModalComponent } from '../../shared/ui/modal/ssp-modal.component';
import {
  AdminSeguridadService,
  PermisoAdminApiDto,
  RolAdminApiDto,
  UsuarioAdminApiDto,
} from '../data-access/admin-seguridad.service';

interface UserDraft {
  id?: number;
  correo: string;
  nombreCompleto: string;
  cargo: string;
  unidadCodigo: string;
  subunidad: string;
  esValidador: boolean;
  esCoordinador: boolean;
  claveInicial: string;
  roles: string[];
  activo: boolean;
}

interface RoleDraft {
  id?: number;
  codigo: string;
  codigoFront: string;
  nombre: string;
  alcanceDefecto: string;
  permisos: string[];
}

@Component({
  selector: 'app-admin-page',
  standalone: true,
  imports: [RouterLink, IconComponent, SspModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-col gap-4.5 w-full min-w-0',
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './admin-page.component.html',
  styleUrl: './admin-page.component.css',
})
export class AdminPageComponent implements OnInit {
  readonly auth = inject(SspAuthService);
  readonly adminApi = inject(AdminSeguridadService);
  readonly layout = inject(LayoutStore);

  readonly activeTab = signal<'usr' | 'rol' | 'aud'>('usr');
  readonly userQuery = signal<string>('');
  readonly userUo = signal<string>('');
  readonly userEstado = signal<'' | 'act' | 'off'>('');
  readonly audQuery = signal<string>('');

  onEscape(): void {
    if (this.editingUser()) {
      this.closeUserModal();
    } else if (this.editingRole()) {
      this.closeRoleModal();
    }
  }

  readonly editingUser = signal<UserDraft | null>(null);
  readonly editingRole = signal<RoleDraft | null>(null);
  readonly formError = signal<string | null>(null);
  readonly saving = signal<boolean>(false);

  readonly unidadesCodigos: readonly { codigo: string; label: string }[] = [
    { codigo: 'UTP', label: 'UTP' },
    { codigo: 'PIASAR', label: 'PIASAR' },
    { codigo: 'AMAZONIA_RURAL', label: 'Amazonía Rural' },
    { codigo: 'UPP', label: 'UPP' },
    { codigo: 'DE', label: 'Dirección Ejecutiva' },
  ];

  readonly alcances: readonly string[] = ['TODO', 'UNIDAD', 'PROPIO'];
  readonly perfilesFront: readonly { codigo: string; label: string }[] = [
    { codigo: 'admin', label: 'Administrador' },
    { codigo: 'dir', label: 'Dirección Ejecutiva' },
    { codigo: 'upp', label: 'UPP' },
    { codigo: 'jefe', label: 'Jefe de Unidad' },
    { codigo: 'reg', label: 'Registrador / Coordinador' },
    { codigo: 'lec', label: 'Solo lectura' },
  ];

  readonly canManageAdmin = computed(
    () => this.auth.isAdmin() || this.auth.hasPermission('admin.usuarios_roles')
  );

  ngOnInit(): void {
    if (this.auth.hasBackendSession()) {
      this.adminApi.cargarTodo();
    }
  }

  readonly activeUsersCount = computed(
    () => this.adminApi.usuarios().filter((u) => u.activo).length
  );

  readonly filteredUsers = computed<UsuarioAdminApiDto[]>(() => {
    const q = this.userQuery().trim().toLowerCase();
    const uo = this.userUo();
    const est = this.userEstado();
    return this.adminApi.usuarios().filter((u) => {
      if (uo && u.unidadCodigo !== uo) return false;
      if (est === 'act' && !u.activo) return false;
      if (est === 'off' && u.activo) return false;
      if (q) {
        const hay = `${u.nombreCompleto} ${u.correo} ${u.cargo} ${u.unidadCodigo} ${u.roles.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly permisosByModulo = computed(() => {
    const map = new Map<string, PermisoAdminApiDto[]>();
    for (const p of this.adminApi.permisos()) {
      const mod = p.modulo || 'General';
      const arr = map.get(mod) ?? [];
      arr.push(p);
      map.set(mod, arr);
    }
    return Array.from(map.entries()).map(([modulo, items]) => ({ modulo, items }));
  });

  readonly filteredAudit = computed(() => {
    const q = this.audQuery().trim().toLowerCase();
    return this.adminApi.eventosAuditoria().filter((ev) => {
      if (!q) return true;
      const hay = `${ev.usuarioCorreo ?? ''} ${ev.nombreEntidad} ${ev.accion} ${ev.entidadId}`.toLowerCase();
      return hay.includes(q);
    });
  });

  formatUnidad(codigo: string): string {
    return this.unidadesCodigos.find((u) => u.codigo === codigo)?.label ?? codigo;
  }

  openNewUser(): void {
    this.formError.set(null);
    const defaultRole = this.adminApi.roles()[0]?.codigo ?? 'REGISTRADOR';
    this.editingUser.set({
      correo: '',
      nombreCompleto: '',
      cargo: '',
      unidadCodigo: 'UTP',
      subunidad: '',
      esValidador: false,
      esCoordinador: false,
      claveInicial: '',
      roles: [defaultRole],
      activo: true,
    });
  }

  openEditUser(u: UsuarioAdminApiDto): void {
    this.formError.set(null);
    this.editingUser.set({
      id: u.id,
      correo: u.correo,
      nombreCompleto: u.nombreCompleto,
      cargo: u.cargo,
      unidadCodigo: u.unidadCodigo || 'UTP',
      subunidad: u.subunidad ?? '',
      esValidador: u.esValidador,
      esCoordinador: Boolean(u.esCoordinador),
      claveInicial: '',
      roles: [...u.roles],
      activo: u.activo,
    });
  }

  closeUserModal(): void {
    this.editingUser.set(null);
    this.formError.set(null);
  }

  updateUserField<K extends keyof UserDraft>(key: K, event: Event): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    const value = target.type === 'checkbox' ? (target as HTMLInputElement).checked : target.value;
    this.editingUser.update((curr) => (curr ? ({ ...curr, [key]: value } as UserDraft) : curr));
  }

  toggleUserRole(roleCode: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.editingUser.update((curr) => {
      if (!curr) return curr;
      const set = new Set(curr.roles);
      if (checked) set.add(roleCode);
      else set.delete(roleCode);
      return { ...curr, roles: Array.from(set) };
    });
  }

  saveUser(): void {
    const d = this.editingUser();
    if (!d || this.saving()) return;
    if (!d.nombreCompleto.trim() || !d.cargo.trim()) {
      this.formError.set('Completa los nombres y el cargo del usuario.');
      return;
    }
    const email = d.correo.trim();
    if (!d.id && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      this.formError.set('Ingresa un correo institucional válido.');
      return;
    }
    const pwd = d.claveInicial.trim();
    const pwdValid =
      pwd.length >= 10 &&
      /[A-Z]/.test(pwd) &&
      /[a-z]/.test(pwd) &&
      /\d/.test(pwd) &&
      /[^A-Za-z0-9]/.test(pwd);
    if (!d.id && !pwdValid) {
      this.formError.set(
        'La contraseña inicial debe tener mínimo 10 caracteres, mayúscula, minúscula, número y símbolo.'
      );
      return;
    }
    if (d.id && pwd && !pwdValid) {
      this.formError.set(
        'La nueva contraseña debe tener mínimo 10 caracteres, mayúscula, minúscula, número y símbolo.'
      );
      return;
    }
    if (d.roles.length === 0) {
      this.formError.set('Selecciona al menos un rol para el usuario.');
      return;
    }

    this.saving.set(true);
    this.formError.set(null);
    this.adminApi
      .upsertUsuario({
        id: d.id ?? null,
        correo: d.correo.trim(),
        nombreCompleto: d.nombreCompleto.trim(),
        cargo: d.cargo.trim(),
        unidadCodigo: d.unidadCodigo,
        subunidad: d.subunidad.trim() || null,
        esValidador: d.esValidador,
        esCoordinador: d.esCoordinador,
        claveInicial: d.claveInicial.trim() || null,
        roles: d.roles,
        activo: d.activo,
      })
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.closeUserModal();
          this.layout.showToast(
            d.id ? `Usuario ${saved.nombreCompleto} actualizado` : `Usuario ${saved.nombreCompleto} creado`
          );
          this.adminApi.loadAuditoria().subscribe();
        },
        error: (err) => {
          this.saving.set(false);
          this.formError.set(err?.error?.detail || 'No se pudo guardar el usuario.');
        },
      });
  }

  toggleUserActive(u: UsuarioAdminApiDto): void {
    this.adminApi.setUsuarioEstado(u.id, !u.activo).subscribe({
      next: (saved) => {
        this.layout.showToast(
          saved.activo ? `Usuario ${saved.nombreCompleto} activado` : `Usuario ${saved.nombreCompleto} desactivado`
        );
      },
      error: () => this.layout.showToast('No se pudo actualizar el estado del usuario'),
    });
  }

  openNewRole(): void {
    this.formError.set(null);
    this.editingRole.set({
      codigo: '',
      codigoFront: 'reg',
      nombre: '',
      alcanceDefecto: 'UNIDAD',
      permisos: [],
    });
  }

  openEditRole(r: RolAdminApiDto): void {
    this.formError.set(null);
    this.editingRole.set({
      id: r.id,
      codigo: r.codigo,
      codigoFront: r.codigoFront,
      nombre: r.nombre,
      alcanceDefecto: r.alcanceDefecto,
      permisos: [...r.permisos],
    });
  }

  closeRoleModal(): void {
    this.editingRole.set(null);
    this.formError.set(null);
  }

  updateRoleField<K extends keyof RoleDraft>(key: K, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.editingRole.update((curr) => (curr ? ({ ...curr, [key]: value } as RoleDraft) : curr));
  }

  toggleRolePermission(permCode: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.editingRole.update((curr) => {
      if (!curr) return curr;
      const set = new Set(curr.permisos);
      if (checked) set.add(permCode);
      else set.delete(permCode);
      return { ...curr, permisos: Array.from(set) };
    });
  }

  saveRole(): void {
    const d = this.editingRole();
    if (!d || this.saving()) return;
    if (!d.codigo.trim() || !d.nombre.trim()) {
      this.formError.set('El código y el nombre del rol son obligatorios.');
      return;
    }

    this.saving.set(true);
    this.formError.set(null);
    this.adminApi
      .upsertRol({
        id: d.id ?? null,
        codigo: d.codigo.trim().toUpperCase(),
        codigoFront: d.codigoFront,
        nombre: d.nombre.trim(),
        alcanceDefecto: d.alcanceDefecto,
        permisos: d.permisos,
      })
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.closeRoleModal();
          this.layout.showToast(d.id ? `Rol ${saved.nombre} actualizado` : `Rol ${saved.nombre} creado`);
          this.adminApi.loadAuditoria().subscribe();
        },
        error: (err) => {
          this.saving.set(false);
          this.formError.set(err?.error?.detail || 'No se pudo guardar el rol.');
        },
      });
  }

  onInputSignal(sig: { set(v: string): void }, event: Event): void {
    sig.set((event.target as HTMLInputElement | HTMLSelectElement).value);
  }
}
