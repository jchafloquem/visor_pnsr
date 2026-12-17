export type UnidadOperativa = 'UTP' | 'PIASAR' | 'AMAZONÍA RURAL';

export type AreaUsuario = UnidadOperativa | 'UPP' | 'DE';

export type RolUsuario = 'reg' | 'upp' | 'dir' | 'admin' | 'jefe' | 'lec';

export type PerfilBaseKey = 'reg' | 'regv' | 'upp' | 'jefe' | 'dir' | 'lec';

export interface PermisosAdicionalesUsuario {
  admin?: boolean;
  extra?: UnidadOperativa[];
  hasta?: string;
}

export interface Usuario {
  id: string;
  nombre: string;
  cargo: string;
  area: AreaUsuario;
  sub: string;
  rol: RolUsuario;
  valida?: boolean;
  coord?: boolean;
  oculto?: boolean;
  activo?: boolean;
  perms?: PermisosAdicionalesUsuario;
}

export type AuditEventTipo =
  | 'Acceso'
  | 'Usuarios y permisos'
  | 'Riesgos'
  | 'Seguimiento'
  | 'Compromisos'
  | 'Priorización'
  | 'Parámetros'
  | 'Exportaciones'
  | 'Evidencias'
  | 'Asignación de proyectos';

export interface AuditLogEntry {
  id: string;
  ts: string;
  u: string;
  un: string;
  area: AreaUsuario | string;
  perf: PerfilBaseKey;
  tipo: AuditEventTipo;
  acc: string;
  det: string;
  ref?: string;
  cui?: string;
  antes?: string;
  despues?: string;
  mot?: string;
}
