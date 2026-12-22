import { CurvaSWeeklyPoint } from '../../shared/visualizations/curva-s/curva-s.models';
import { SparklinePoint } from '../../shared/visualizations/sparkline/sparkline.component';

export type UnidadOperativa = 'UTP' | 'PIASAR' | 'AMAZONÍA RURAL';

export const UNIDADES_OPERATIVAS: readonly UnidadOperativa[] = [
  'UTP',
  'PIASAR',
  'AMAZONÍA RURAL',
];

export type EtapaProyecto =
  | 'Ficha técnica'
  | 'Expediente técnico'
  | 'Ejecución de obra'
  | 'Destrabe'
  | 'Cierre';

export const ETAPAS_PROYECTO: readonly EtapaProyecto[] = [
  'Ficha técnica',
  'Expediente técnico',
  'Ejecución de obra',
  'Destrabe',
  'Cierre',
];

export type ModalidadProyecto = 'Contrata' | 'Núcleo ejecutor';

export type EstadoProyecto =
  | 'En ejecución'
  | 'En elaboración'
  | 'Suspendida'
  | 'Paralizada';

export type Culmina2026 = 'Sí' | 'Duda' | 'No';

export type TipoHito = 'T' | 'P';
export type EstadoHito = 'Pendiente' | 'Cumplido';

export interface HitoSsp {
  id: string;
  t: TipoHito;
  h: string;
  f: string;
  est: EstadoHito;
  real: string;
  version?: number;
  estadoValidacion?: string;
}

export interface SeaceOeceProcesoItem {
  cui: string;
  codigoContrato: string;
  ejecutor: string;
  rucEjecutor?: string | null;
  montoContratado: number;
  fechaInicio?: string | null;
  fechaTermino?: string | null;
  nomenclatura?: string | null;
  estadoProceso?: string | null;
  fechaConvocatoria?: string | null;
  fechaBuenaPro?: string | null;
  urlProceso?: string | null;
}

export interface SeaceOeceInfo {
  fuente: string;
  fechaActualizacion?: string | null;
  fechaPaquete?: string | null;
  procesos: SeaceOeceProcesoItem[];
}

export interface SigaOgeiProcesoItem {
  cui: string;
  anioEje: number;
  tipoDocumento: string;
  numeroDocumento: string;
  nomenclaturaProceso?: string | null;
  proveedor?: string | null;
  rucProveedor?: string | null;
  montoContratado: number;
  estado: string;
  fechaInicio?: string | null;
  fechaFin?: string | null;
}

export interface SigaOgeiInfo {
  fuente: string;
  fechaActualizacion?: string | null;
  procesos: SigaOgeiProcesoItem[];
}

export interface ContratoSsp {
  ejecutor: string;
  supervisor: string;
  monto: number;
  montoSupervision?: number;
  nroContrato?: string;
  nroContratoSupervisor?: string;
  tipoEjecucion?: string;
  integrantes?: string;
  integrantesSupervisor?: string;
  convenioNE?: string;
  inicio: string;
  fin: string;
  adic: number;
  garantia: string;
  seaceOece?: SeaceOeceInfo | null;
  sigaOgei?: SigaOgeiInfo | null;
}

export interface SspAdelantoItem {
  fechaAdelanto?: string | null;
  tipoAdelanto?: string | null;
  nroAdelanto?: string | null;
  monto?: number | null;
}

export interface SspCartaFianzaItem {
  entidadFinanciera?: string | null;
  nroCf?: string | null;
  tipoCf?: string | null;
  fechaInicio?: string | null;
  fechaFin?: string | null;
  monto?: number | null;
  porcentaje?: number | null;
  flagVerificado?: boolean | null;
  tipoAccion?: string | null;
  diasRestante?: number | null;
  fechaRenovacion?: string | null;
}

export interface SspLiquidacionInfo {
  resolucion?: string | null;
  fechaAprobacionLiquidacion?: string | null;
  montoLiquidacion?: number | null;
  resolucionSupervision?: string | null;
  fechaAprobacionLiqSupervision?: string | null;
  montoLiqSupervision?: number | null;
  tipoReceptora?: string | null;
  unidadReceptora?: string | null;
  fechaFinalEntregaObraOperacion?: string | null;
  fechaFormatoSNIP14?: string | null;
  formato?: string | null;
}

export interface SspAmpliacionesInfo {
  numeroSuspensiones?: number | null;
  numeroAmpliaciones?: number | null;
  diasPlazoAmpliado?: number | null;
  numeroPresupuestosAdicionales?: number | null;
  montoPresupuestoAmpliado?: number | null;
  numeroPresupuestosDeductivos?: number | null;
  montoPresupuestoDeductivo?: number | null;
}

export interface SspMetasSaneamientoInfo {
  nuevasConexionesDomiciliariasAgua?: number | null;
  rehabilitadasConexionesDomiciliariasAgua?: number | null;
  nuevasUbsYAlcantarillado?: number | null;
  rehabilitadaUbsYAlcantarillado?: number | null;
  nuevasPtapAlcantarillado?: number | null;
  rehabilitadasPtapAlcantarillado?: number | null;
  nuevasPtach?: number | null;
  rehabilitadasPtach?: number | null;
}

export interface SspDetalleOficial {
  idProyecto?: number | null;
  codSnip?: number | null;
  subsector?: string | null;
  subprograma?: string | null;
  anio?: number | null;
  unidadEjecutora?: string | null;
  ubigeoCcpp?: string | null;
  centroPoblado?: string | null;
  modalidadFinanciamiento?: string | null;
  tipoProyecto?: string | null;
  ambito?: string | null;
  residenteObra?: string | null;
  supervisorDesignado?: string | null;
  plazoEjecucion?: number | null;
  totalAmpliacionDias?: number | null;
  estadoEjecucion?: string | null;
  estadoSituacional?: string | null;
  acciones?: string | null;
  monitores?: string | null;
  fechaEntregaTerreno?: string | null;
  fechaFinReal?: string | null;
  fechaRecepcion?: string | null;
  fechaUltimoCambioEstado?: string | null;
  montoConvenio?: number | null;
  devengadoAcumulado?: number | null;
  transferenciaOEEE?: number | null;
  nroConvenio?: string | null;
  nroSegunDecretos?: string | null;
  fechaSegunDecretos?: string | null;
  estadoPIP?: string | null;
  liquidacion?: SspLiquidacionInfo | null;
  adelantos?: SspAdelantoItem[];
  cartasFianza?: SspCartaFianzaItem[];
  ampliaciones?: SspAmpliacionesInfo | null;
  metasSaneamiento?: SspMetasSaneamientoInfo | null;
}

export interface PresupuestoSsp {
  pia: number;
  pim: number;
  cert: number;
  comp: number;
  dev: number;
  gir?: number;
}

export type PriorizadoTipo = 'Compromiso' | 'Contingencia';

export interface PriorizadoInfo {
  tipo: PriorizadoTipo;
  meta: string;
  fm: string;
  sust: string;
  desde: string;
  u: string;
}

export interface PriorizadoHistItem {
  f: string;
  cui: string;
  acc: 'Inclusión' | 'Retiro' | 'Cambio de tipo' | 'Cambio de meta';
  de: string;
  a: string;
  mot: string;
  u: string;
}

export interface ProyectoSsp {
  cui: string;
  syn?: boolean;
  zona?: 'Costa' | 'Sierra' | 'Selva';
  fin2027?: boolean;
  ritmo: number | null;
  devMes: number;
  corto: string;
  nombre: string;
  uo: UnidadOperativa;
  sub?: 'E' | 'EP' | '*';
  etapa: EtapaProyecto;
  etc?: string;
  mod: ModalidadProyecto;
  dep: string;
  prov: string;
  dist: string;
  lat: number | null;
  lng: number | null;
  riesgoNivel?: string | null;
  alertasCriticasCount?: number;
  pim: number;
  dev: number;
  fis: number | null;
  prog: number | null;
  culm: Culmina2026;
  estado: EstadoProyecto;
  benef: number;
  hitos: HitoSsp[];
  asig: string;
  asigV?: string;
  emp?: [string, string];
  contrato: ContratoSsp;
  pres: PresupuestoSsp;
  finObra: string;
  prev: number;
  deficit: number;
  inv: number;
  conex: number;
  finPct?: number;
  cv: CurvaSWeeklyPoint[] | null;
  hist: Array<SparklinePoint & { f: string }>;
  pri: PriorizadoTipo | '';
  priX: PriorizadoInfo | null;
  saldo?: boolean;
  react?: boolean;
  par?: boolean;
  eo?: string;
  eoSub?: string;
  cp?: { doc: string } | null;
  ssp?: SspDetalleOficial | null;
  fuentePresupuesto?: string | null;
  fechaActualizacionPresupuesto?: string | null;
  fuenteCurvaS?: string | null;
  fechaActualizacionCurvaS?: string | null;
}

export interface CartaFianzaSsp {
  id: string;
  tipo: 'Fiel cumplimiento' | 'Adelanto directo' | 'Adelanto de materiales';
  de: 'Contratista' | 'Supervisión';
  emp: string;
  monto: number;
  vence: string;
  upd?: boolean;
}

export interface ValorizacionSsp {
  n: number;
  per: string;
  monto: number;
  pago: string;
  est: 'Pagada' | 'En trámite';
}

export interface CorteVentanaCerrada {
  ab: string;
  ve?: string;
  abH?: string;
  veH?: string;
  dl?: string;
  dlH?: string;
  mes?: string;
  mesY?: string;
}

export interface CalendarioCortesConfig {
  semA: number;
  semAH: string;
  semV: number;
  semVH: string;
  menN: number;
  menH: string;
  cerr: {
    sem: Record<string, CorteVentanaCerrada>;
    men: Record<string, CorteVentanaCerrada>;
  };
}

export interface ProyeccionMensualSemana {
  c: string;
  fis: number | null;
  h: string;
}

export interface ProyeccionMensualRegistro {
  fis: number | null;
  dev: number;
  sem: ProyeccionMensualSemana[];
  u: string;
  f: string;
}

export type ProbabilidadLabel = 'Muy Alta' | 'Alta' | 'Moderada' | 'Baja' | 'Muy Baja';
export type ImpactoLabel = 'Muy Bajo' | 'Bajo' | 'Moderado' | 'Alto' | 'Muy Alto';
export type NivelRiesgoBase = 'ALTA' | 'MODERADA' | 'BAJA';
export type NivelRiesgo = 'CRÍTICO' | NivelRiesgoBase;

export type EstadoRiesgo =
  | 'Identificado'
  | 'En tratamiento'
  | 'Materializado'
  | 'Cerrado'
  | 'Propuesto'
  | 'Rechazado';

export type EstrategiaRiesgo = 'Mitigar' | 'Evitar' | 'Transferir' | 'Aceptar' | '';

export type EstadoValidacionRiesgo = 'Validado' | 'Por validar' | 'Observado' | '';

export type EstadoAccionRiesgo = 'Pendiente' | 'En curso' | 'Atendida';

export interface AccionRiesgoSsp {
  t: string;
  r: string;
  f: string;
  av: number;
  est: EstadoAccionRiesgo;
  ev: string;
  archivoEvidenciaId?: number | null;
}

export interface HistorialRiesgoSsp {
  f: string;
  p: ProbabilidadLabel;
  i: ImpactoLabel;
  n: string;
  u: string;
}

export interface RechazoRiesgoSsp {
  u: string;
  f: string;
  mot: string;
}

export interface RiesgoSsp {
  id: string;
  codigo?: string;
  version?: number;
  cui: string;
  hito: string;
  comp: string;
  cats: string[];
  origen: string;
  mitigable: boolean;
  causa: string;
  evento: string;
  consec: string;
  p: ProbabilidadLabel;
  i: ImpactoLabel;
  estado: EstadoRiesgo;
  estrategia: EstrategiaRiesgo;
  resp: string;
  flim: string;
  acc: AccionRiesgoSsp[];
  hist: HistorialRiesgoSsp[];
  creado: string;
  por: string;
  act: string;
  actF: string;
  val: EstadoValidacionRiesgo;
  valBy: string;
  valF: string;
  obs: string;
  rech?: RechazoRiesgoSsp;
}

export interface SugerenciaRiesgoSsp {
  k?: number;
  e: EtapaProyecto[];
  z: Array<'Sierra' | 'Selva'>;
  cats: string[];
  causa: string;
  evento: string;
  consec: string;
  p: ProbabilidadLabel;
  i: ImpactoLabel;
}

export type EstadoCompromiso = 'Pendiente' | 'En curso' | 'Cumplido';
export type TipoCompromiso = 'Compromiso' | 'Contingencia';

export interface CompromisoSsp {
  id: string;
  codigo?: string;
  version?: number;
  tipo?: TipoCompromiso;
  cui: string;
  prob: string;
  dec: string;
  resp: string;
  f: string;
  est: EstadoCompromiso;
  ev: string;
  por: string;
  fr: string;
}

export interface SeguimientoSemanal {
  f: string;
  u: string;
  fis?: number | null;
  det: string;
  ev?: string;
  valEstado?: 'pendiente' | 'validado' | 'observado';
  valUsuario?: string;
  valFecha?: string;
  valObs?: string;
}

export interface DestrabeProcesoEtapa {
  etapa: 'Convocatoria' | 'Buena pro' | 'Consentimiento' | 'Contrato';
  prog?: string;
  real?: string;
}

export interface DestrabeRegistro {
  cui: string;
  es: 'Paralizada' | 'Reactivada' | 'Destrabada' | string;
  sub?: string;
  mot?: string;
  hito?: string;
  det?: string;
  estSit?: string;
  fPar?: string;
  fEst?: string;
  acc?: string;
  accR?: string;
  resp?: string;
  pres2027?: number | null;
  apm2027?: number | null;
  procesoSeleccion?: DestrabeProcesoEtapa[];
  motivoInclusionRetiro?: string;
  fUpd?: string;
}

export interface DestrabeColMap {
  cui: number;
  es: number;
  mot?: number;
  fPar?: number;
  fEst?: number;
  acc?: number;
  resp?: number;
  sub?: number;
  det?: number;
}

export interface DestrabeCargaLog {
  id: string;
  fecha: string;
  archivo: string;
  hoja: string;
  usuario: string;
  totalFilas: number;
  aplicadas: number;
  omitidas: number;
}

export interface AnticipacionDias {
  hito: number;
  accion: number;
}

export interface ParametrosSsp {
  P: Record<ProbabilidadLabel, number>;
  I: Record<ImpactoLabel, number>;
  cBaja: number;
  cAlta: number;
  atrPct?: number;
  dfPct?: number;
  dias: Record<UnidadOperativa, AnticipacionDias>;
  exc: Record<string, AnticipacionDias>;
  cats: string[];
}

export type SeveridadAlerta = 'Crítica' | 'Alta' | 'Media';

export interface AlertaSsp {
  sev: SeveridadAlerta;
  k: string;
  rn: string;
  p: ProyectoSsp;
  txt: string;
  f: string;
  sit: string;
  rk: RiesgoSsp | null;
  hid?: string;
}

export type ExportKindCode = 'AME' | 'AMR' | 'CAR' | 'MRZ' | 'MIR';

export interface ExportTraceItem {
  cod: string;
  kind: ExportKindCode;
  label: string;
  fmt: string;
  u: string;
  fecha: string;
  hora: string;
  corte: string;
}
