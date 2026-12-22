export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  traceId?: string;
  errors?: Record<string, string[]>;
}

export interface UsuarioPerfilApiDto {
  id: number;
  correo: string;
  nombre: string;
  cargo: string;
  area: string;
  sub?: string | null;
  rol: 'reg' | 'upp' | 'dir' | 'admin';
  valida: boolean;
  preferenciaNav: 'fijo' | 'iconos' | 'oculto';
  coord?: boolean;
}

export interface AlcanceUnidadApiDto {
  unidadOrganicaId: number;
  unidadCodigo: string;
  alcance: 'PROPIO' | 'UNIDAD' | 'TODO';
  puedeValidar: boolean;
}

export interface MenuItemApiDto {
  codigo: string;
  seccion: string;
  etiqueta: string;
  ruta: string;
  icono: string;
  claseIcono?: string | null;
  tipoBadge?: 'seg' | 'alertas' | 'validar' | 'equipo' | null;
  orden: number;
}

export interface FuenteEstadoApiDto {
  codigo: string;
  nombre: string;
  queAporta: string;
  ultimaFecha?: string | null;
  diasAntiguedad?: number | null;
  umbralAmbar: number;
  umbralRojo: number;
  estado: 'AL_DIA' | 'AMBAR' | 'ROJO' | 'SIN_DATOS' | string;
}

export interface MeApiResponse {
  usuario: UsuarioPerfilApiDto;
  roles: string[];
  permisos: string[];
  alcanceUnidades: AlcanceUnidadApiDto[];
  menu: MenuItemApiDto[];
  fechaCorte: string;
  sspUltimaActualizacion?: string | null;
  sspProximaActualizacion?: string | null;
  fuentesEstado?: FuenteEstadoApiDto[] | null;
}

export interface LoginApiResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  perfil: MeApiResponse;
}

export interface ArchivoMetadataDto {
  id: number;
  driveFileId: string;
  nombreOriginal: string;
  mimeType: string;
  tamanoBytes: number;
  hashSha256: string;
  estadoEscaneo: string;
  estadoVerificacion: string;
}

export interface PagedApiResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  facets?: Record<string, number>;
}

export interface ProyectoResumenApiDto {
  cui: string;
  corto: string;
  nombre: string;
  uo: string;
  tipoCartera: string;
  etapa: string;
  mod: string;
  estado: string;
  dep?: string | null;
  prov?: string | null;
  dist?: string | null;
  pim: number;
  dev: number;
  fis?: number | null;
  prog?: number | null;
  culm: 'Sí' | 'Duda' | 'No';
  pri: '' | 'Compromiso' | 'Contingencia';
  riesgoNivel?: string | null;
  alertasCriticas: number;
  tieneDiscrepanciaAvance: boolean;
  version: number;
  lat?: number | null;
  lng?: number | null;
  zona?: 'Costa' | 'Sierra' | 'Selva' | string | null;
  benef?: number;
  conex?: number;
  costoInversion?: number;
  deficitEstimado?: number;
  ritmo?: number | null;
  devMes?: number;
  finObra?: string | null;
  pia?: number;
  certificado?: number;
  comprometido?: number;
  contratoJson?: string | null;
  asig?: string | null;
  asigV?: string | null;
  subunidad?: string | null;
  estadoObra?: string | null;
  paralizada?: boolean;
  esSaldoObra?: boolean;
  proyeccionFinAnio?: number | null;
  fuentePresupuesto?: string | null;
  fechaActualizacionPresupuesto?: string | null;
  fuenteCurvaS?: string | null;
  fechaActualizacionCurvaS?: string | null;
  hitos?: HitoApiDto[] | null;
  curvaS?: CurvaSPuntoApiDto[] | null;
}

export interface RiesgoResumenApiDto {
  id: number;
  codigo: string;
  cui: string;
  proyectoCorto: string;
  uo: string;
  p: string;
  i: string;
  puntaje: number;
  nivel: string;
  mitigable: boolean;
  estado: string;
  val?: string | null;
  evento: string;
  cats: string[];
  accionesCount: number;
  version: number;
  hito?: string | null;
  resp?: string | null;
  flim?: string | null;
  accionesAtendidasCount?: number;
  usuarioRegistro?: string | null;
  valUsuario?: string | null;
  valFecha?: string | null;
}

export interface CompromisoApiDto {
  id: number;
  codigo: string;
  cui: string;
  proyectoCorto: string;
  uo: string;
  prob: string;
  dec: string;
  resp: string;
  f: string;
  est: 'Pendiente' | 'En curso' | 'Cumplido';
  fechaRegistro: string;
  archivoIds: number[];
  version: number;
  tipo?: 'Compromiso' | 'Contingencia';
  usuarioRegistro?: string | null;
}

export interface CompromisosBandejaApiResponse {
  pendientes: number;
  enCurso: number;
  vencidos: number;
  cumplidos: number;
  items: CompromisoApiDto[];
  compromisoCount?: number;
  contingenciaCount?: number;
}

export interface SeguimientoBandejaItemApiDto {
  cui: string;
  corto: string;
  uo: string;
  etapa: string;
  fisSsp?: number | null;
  fisRegistrado?: number | null;
  ultimaFecha?: string | null;
  alDia: boolean;
  detalle?: string | null;
  revisoRiesgos: boolean;
  tieneDiscrepancia: boolean;
  usuario?: string | null;
  evidencia?: string | null;
  valEstado?: 'pendiente' | 'validado' | 'observado' | string | null;
  valUsuario?: string | null;
  valFecha?: string | null;
  valObs?: string | null;
}

export interface SeguimientoBandejaApiResponse {
  fechaCorte: string;
  totalProyectos: number;
  alDiaCount: number;
  cumplimientoPct: number;
  items: SeguimientoBandejaItemApiDto[];
}

export interface PriorizadoItemApiDto {
  priorizacionId: number;
  cui: string;
  corto: string;
  uo: string;
  tipo: 'Compromiso' | 'Contingencia';
  meta: string;
  fechaMeta: string;
  sustento: string;
  fechaInicioVigencia: string;
  version: number;
  usuarioRegistro?: string | null;
}

export interface PriorizacionHistorialApiDto {
  id: number;
  cui: string;
  fechaEvento: string;
  accion: string;
  valorAnterior?: string | null;
  valorNuevo?: string | null;
  motivo: string;
  usuario: string;
}

export interface PriorizadosEstadoApiResponse {
  totalPriorizados: number;
  compromisoCount: number;
  contingenciaCount: number;
  noPriorizadosCount: number;
  priorizados: PriorizadoItemApiDto[];
  historial: PriorizacionHistorialApiDto[];
  noPriorizados: ProyectoResumenApiDto[];
}

export interface CatalogoItemApiDto {
  id: number;
  codigo: string;
  descripcion: string;
  ordenVisual: number;
}

export interface UnidadOrganicaApiDto {
  id: number;
  codigo: string;
  nombre: string;
  sigla: string;
  tipoUnidadCodigo: string;
  unidadPadreId?: number | null;
  esUnidadConsulta: boolean;
}

export interface EscalaValorApiDto {
  id: number;
  codigo: string;
  etiqueta: string;
  valorNumerico: number;
  valorOeceBase: number;
  ordenVisual: number;
}

export interface UmbralRiesgoApiDto {
  id: number;
  codigo: string;
  corteBajaMax: number;
  corteAltaMin: number;
  fechaInicioVigencia: string;
}

export interface EscalasRiesgoApiDto {
  probabilidad: EscalaValorApiDto[];
  impacto: EscalaValorApiDto[];
  umbralVigente: UmbralRiesgoApiDto;
}

export interface TipoAlertaApiDto {
  id: number;
  codigo: string;
  titulo: string;
  descripcion: string;
  severidad: string;
  habilitada: boolean;
  implementadaFront: boolean;
}

export interface CatalogosLoteApiDto {
  maestras: Record<string, CatalogoItemApiDto[]>;
  unidadesOrganicas: UnidadOrganicaApiDto[];
  escalasRiesgo: EscalasRiesgoApiDto;
  tiposAlerta: TipoAlertaApiDto[];
}

export interface AnticipacionAlertaApiDto {
  id: number;
  unidadOrganicaId?: number | null;
  unidadCodigo?: string | null;
  proyectoGestionId?: number | null;
  cui?: string | null;
  diasHito: number;
  diasAccion: number;
}

export interface ParametrosConfigApiDto {
  parametrosGlobales: Array<{
    id: number;
    clave: string;
    valor: string;
    tipoValor: string;
    ambito: string;
    descripcion: string;
    version: number;
  }>;
  escalasRiesgo: EscalasRiesgoApiDto;
  anticipaciones: AnticipacionAlertaApiDto[];
  categoriasRiesgo: CatalogoItemApiDto[];
}

export interface HitoApiDto {
  id: number;
  codigo: string;
  tipo: 'T' | 'P';
  descripcion: string;
  fechaProgramada: string;
  fechaReal?: string | null;
  estado: 'Pendiente' | 'Cumplido';
  version: number;
  estadoValidacion?: string;
}

export interface PresupuestoApiDto {
  anio: number;
  pia: number;
  pim: number;
  certificado: number;
  comprometido: number;
  devengado: number;
  girado: number;
  estadoSsi?: string | null;
}

export interface CurvaSPuntoApiDto {
  fecha: string;
  prog: number;
  fis: number;
  fin: number;
}

export interface ContrasteFuenteApiDto {
  id: number;
  metricaCodigo: string;
  fechaCorte: string;
  fuentePrimaria: string;
  valorPrimario: number;
  fuenteSecundaria: string;
  valorSecundaria?: number;
  valorSecundario: number;
  diferenciaAbs: number;
  umbralAplicado: number;
  superaUmbral: boolean;
  estadoConciliacion: string;
  comentarioConciliacion?: string | null;
}

export interface ProyectoFicha360ApiDto {
  resumen: ProyectoResumenApiDto;
  presupuesto?: PresupuestoApiDto | null;
  proyeccion: {
    devengadoProyectadoFinAnio: number;
    devengadoProyectadoPct: number;
    fisicoProyectadoFinAnio?: number | null;
    fechaTerminoProyectada?: string | null;
    llegaAMeta?: boolean | null;
    ritmoSemanalNecesario?: number | null;
  };
  lecturaIa: {
    resumen: string;
    accionesSugeridas: string[];
  };
  cpi?: number | null;
  spi?: number | null;
  contratoJson?: string | null;
  beneficiarios?: number | null;
  conexiones?: number | null;
  costoInversion: number;
  deficitEstimado: number;
  fechaTerminoVigente?: string | null;
  curvaS: CurvaSPuntoApiDto[];
  hitos: HitoApiDto[];
  riesgos: RiesgoResumenApiDto[];
  compromisos: CompromisoApiDto[];
  contrastes: ContrasteFuenteApiDto[];
}

export interface PlanAccionApiDto {
  id: number;
  orden: number;
  t: string;
  r: string;
  f?: string | null;
  av: number;
  est: 'Pendiente' | 'En curso' | 'Atendida';
  archivoIds: number[];
}

export interface RiesgoHistorialApiDto {
  id: number;
  fechaEvento: string;
  p: string;
  i: string;
  puntaje: number;
  nota: string;
  usuario: string;
}

export interface RiesgoDetalleApiDto {
  resumen: RiesgoResumenApiDto;
  hitoId?: number | null;
  comp: string;
  origen: string;
  causa: string;
  consec: string;
  estrategia?: string | null;
  resp?: string | null;
  flim?: string | null;
  obs?: string | null;
  rech?: string | null;
  fechaRegistro: string;
  acc: PlanAccionApiDto[];
  historial: RiesgoHistorialApiDto[];
}

export interface AlertaApiDto {
  id: number;
  codigo: string;
  titulo: string;
  severidad: 'Crítica' | 'Alta' | 'Media';
  cui: string;
  proyectoCorto: string;
  uo: string;
  texto: string;
  situacion: string;
  fechaReferencia?: string | null;
  riesgoId?: number | null;
  planAccionId?: number | null;
  hitoId?: number | null;
  contrasteFuenteId?: number | null;
}

export interface AlertasResumenApiResponse {
  total: number;
  criticas: number;
  altas: number;
  medias: number;
  items: AlertaApiDto[];
}

export interface VerificacionDocumentoApiDto {
  codigoVerificacion: string;
  tipoExportacion: string;
  formato: string;
  hashSha256: string;
  fechaCorte: string;
  generadoEn: string;
  usuario: string;
  etiqueta?: string | null;
}

export interface ExportacionBitacoraApiDto {
  id: number;
  codigoVerificacion: string;
  tipo: string;
  formato: string;
  etiqueta: string;
  filasExportadas?: number | null;
  fechaCorte: string;
  usuario: string;
  fechaCreacion: string;
}

export interface BusquedaGlobalApiResponse {
  query: string;
  resultados: Array<{
    tipo: 'proj' | 'risk' | 'comp';
    id: string;
    cui: string;
    titulo: string;
    subtitulo: string;
  }>;
}

export interface LoteCargaApiDto {
  id: number;
  fuenteCodigo: string;
  tipoEjecucion: string;
  fechaCorte: string;
  fechaInicio: string;
  fechaFin?: string | null;
  estado?: string;
  estadoCodigo?: string;
  registrosLeidos: number;
  registrosAplicados: number;
  registrosError: number;
  detalle?: string | null;
}

export interface CorteCerradoApiDto {
  id: number;
  tipoCorte: 'SEMANAL' | 'MENSUAL' | string;
  periodoClave: string;
  fechaApertura: string;
  fechaCierre: string;
  cerradoAutomatico: boolean;
}

export interface CalendarioCortesApiDto {
  semA: number;
  semAH: string;
  semV: number;
  semVH: string;
  menN: number;
  menH: string;
  feriados: string[];
  cortesCerrados?: CorteCerradoApiDto[] | null;
}

export interface ProyeccionMensualApiDto {
  id: number;
  cui: string;
  ym: string;
  fis?: number | null;
  dev: number;
  fechaRegistro: string;
  semanas: Array<{ fecha: string; fis?: number | null; hito: string }>;
}

export interface CartaFianzaApiDto {
  id: number;
  tipo: string;
  origen: string;
  empresa: string;
  monto: number;
  fechaVencimiento: string;
}

export interface ValorizacionApiDto {
  id: number;
  numero: number;
  periodo: string;
  monto: number;
  estado: string;
  fechaPago?: string | null;
}
