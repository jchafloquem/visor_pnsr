import { HttpResponse } from '@angular/common/http';
import {
  AlertasResumenApiResponse,
  CatalogosLoteApiDto,
  CompromisosBandejaApiResponse,
  ExportacionBitacoraApiDto,
  PagedApiResult,
  ParametrosConfigApiDto,
  PriorizadosEstadoApiResponse,
  ProyectoResumenApiDto,
  RiesgoResumenApiDto,
  SeguimientoBandejaApiResponse,
} from '../../../core/api/sscpi-api.models';
import {
  CompromisoSsp,
  EstadoProyecto,
  EtapaProyecto,
  ExportKindCode,
  ExportTraceItem,
  ImpactoLabel,
  ModalidadProyecto,
  ParametrosSsp,
  PriorizadoHistItem,
  PriorizadoInfo,
  ProbabilidadLabel,
  ProyectoSsp,
  RiesgoSsp,
  SeguimientoSemanal,
  SspDetalleOficial,
  UnidadOperativa,
} from '../models/ssp.models';
import { SspRepositorySnapshot } from './ssp-domain.store';

export interface DownloadedReportFile {
  blob: Blob;
  codigoVerificacion: string;
  hashSha256: string;
  fileName: string;
}

export interface HydratedApiBundle {
  proyectos: PagedApiResult<ProyectoResumenApiDto> | null;
  riesgos: RiesgoResumenApiDto[] | null;
  compromisos: CompromisosBandejaApiResponse | null;
  seguimiento: SeguimientoBandejaApiResponse | null;
  priorizados: PriorizadosEstadoApiResponse | null;
  catalogos: CatalogosLoteApiDto | null;
  parametros: ParametrosConfigApiDto | null;
  bitacora: PagedApiResult<ExportacionBitacoraApiDto> | null;
  alertas: AlertasResumenApiResponse | null;
}

export interface MapperSessionContext {
  userId: string;
  fechaCorte: string;
  baseParams: ParametrosSsp;
}

export function mapBackendUoToUi(raw: string): UnidadOperativa {
  const up = (raw || '').trim().toUpperCase();
  if (up === 'AMAZONIA_RURAL' || up === 'AMAZONÍA RURAL') return 'AMAZONÍA RURAL';
  if (up === 'PIASAR') return 'PIASAR';
  return 'UTP';
}

export function toBackendUoCode(raw: string): string {
  const up = (raw || '').trim().toUpperCase();
  if (up === 'AMAZONÍA RURAL' || up === 'AMAZONIA_RURAL') return 'AMAZONIA_RURAL';
  return up;
}

export function parseContratoJson(
  contratoJson?: string | null,
  fallbackFin?: string | null
): ProyectoSsp['contrato'] {
  const empty: ProyectoSsp['contrato'] = {
    ejecutor: '—',
    supervisor: '—',
    monto: 0,
    inicio: '',
    fin: fallbackFin ?? '',
    adic: 0,
    garantia: '',
  };
  if (!contratoJson) return empty;
  try {
    const obj = JSON.parse(contratoJson) as Record<string, unknown>;
    return {
      ejecutor: String(obj['ejecutor'] ?? '—'),
      supervisor: String(obj['supervisor'] ?? '—'),
      monto: Number(obj['montoContratado'] ?? obj['monto'] ?? 0),
      montoSupervision: obj['montoSupervision'] != null ? Number(obj['montoSupervision']) : undefined,
      nroContrato: obj['nroContrato'] ? String(obj['nroContrato']) : undefined,
      nroContratoSupervisor: obj['nroContratoSupervisor'] ? String(obj['nroContratoSupervisor']) : undefined,
      tipoEjecucion: obj['tipoEjecucion'] ? String(obj['tipoEjecucion']) : undefined,
      integrantes: obj['integrantes'] ? String(obj['integrantes']) : undefined,
      integrantesSupervisor: obj['integrantesSupervisor'] ? String(obj['integrantesSupervisor']) : undefined,
      convenioNE: obj['convenioNE'] ? String(obj['convenioNE']) : undefined,
      inicio: String(obj['fechaInicio'] ?? obj['inicio'] ?? ''),
      fin: String(obj['fechaTermino'] ?? obj['fin'] ?? fallbackFin ?? ''),
      adic: Number(obj['montoAdicionales'] ?? obj['adic'] ?? 0),
      garantia: String(obj['cartaFianzaVencimiento'] ?? obj['garantia'] ?? ''),
      seaceOece: parseSeaceOeceNode(obj['seaceOece']),
      sigaOgei: parseSigaOgeiNode(obj['sigaOgei']),
    };
  } catch {
    return empty;
  }
}

function parseSigaOgeiNode(raw: unknown): ProyectoSsp['contrato']['sigaOgei'] {
  if (!raw || typeof raw !== 'object') return null;
  const node = raw as Record<string, unknown>;
  const procesosRaw = Array.isArray(node['procesos']) ? node['procesos'] : [];
  if (procesosRaw.length === 0) return null;
  const procesos = procesosRaw
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((p) => ({
      cui: String(p['cui'] ?? ''),
      anioEje: Number(p['anioEje'] ?? 0),
      tipoDocumento: String(p['tipoDocumento'] ?? 'CONTRATO'),
      numeroDocumento: String(p['numeroDocumento'] ?? ''),
      nomenclaturaProceso: p['nomenclaturaProceso'] ? String(p['nomenclaturaProceso']) : null,
      proveedor: p['proveedor'] ? String(p['proveedor']) : null,
      rucProveedor: p['rucProveedor'] ? String(p['rucProveedor']) : null,
      montoContratado: Number(p['montoContratado'] ?? 0),
      estado: String(p['estado'] ?? 'VIGENTE'),
      fechaInicio: p['fechaInicio'] ? String(p['fechaInicio']) : null,
      fechaFin: p['fechaFin'] ? String(p['fechaFin']) : null,
    }));
  if (procesos.length === 0) return null;
  return {
    fuente: String(node['fuente'] ?? 'SIGA_OGEI'),
    fechaActualizacion: node['fechaActualizacion'] ? String(node['fechaActualizacion']) : null,
    procesos,
  };
}

function parseSeaceOeceNode(raw: unknown): ProyectoSsp['contrato']['seaceOece'] {
  if (!raw || typeof raw !== 'object') return null;
  const node = raw as Record<string, unknown>;
  const procesosRaw = Array.isArray(node['procesos']) ? node['procesos'] : [];
  if (procesosRaw.length === 0) return null;
  const procesos = procesosRaw
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((p) => ({
      cui: String(p['cui'] ?? ''),
      codigoContrato: String(p['codigoContrato'] ?? ''),
      ejecutor: String(p['ejecutor'] ?? ''),
      rucEjecutor: p['rucEjecutor'] ? String(p['rucEjecutor']) : null,
      montoContratado: Number(p['montoContratado'] ?? 0),
      fechaInicio: p['fechaInicio'] ? String(p['fechaInicio']) : null,
      fechaTermino: p['fechaTermino'] ? String(p['fechaTermino']) : null,
      nomenclatura: p['nomenclatura'] ? String(p['nomenclatura']) : null,
      estadoProceso: p['estadoProceso'] ? String(p['estadoProceso']) : null,
      fechaConvocatoria: p['fechaConvocatoria'] ? String(p['fechaConvocatoria']) : null,
      fechaBuenaPro: p['fechaBuenaPro'] ? String(p['fechaBuenaPro']) : null,
      urlProceso: p['urlProceso'] ? String(p['urlProceso']) : null,
    }));
  if (procesos.length === 0) return null;
  return {
    fuente: String(node['fuente'] ?? 'SEACE_OECE'),
    fechaActualizacion: node['fechaActualizacion'] ? String(node['fechaActualizacion']) : null,
    fechaPaquete: node['fechaPaquete'] ? String(node['fechaPaquete']) : null,
    procesos,
  };
}

export function parseSspDetalleFromContratoJson(
  contratoJson?: string | null
): SspDetalleOficial | null {
  if (!contratoJson) return null;
  try {
    const obj = JSON.parse(contratoJson) as { ssp?: SspDetalleOficial | null };
    return obj.ssp ?? null;
  } catch {
    return null;
  }
}

export function mapBitacoraItem(b: ExportacionBitacoraApiDto): ExportTraceItem {
  const dt = new Date(b.fechaCreacion);
  const pad = (n: number): string => String(n).padStart(2, '0');
  const fecha = Number.isNaN(dt.getTime())
    ? b.fechaCorte
    : `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()}`;
  const hora = Number.isNaN(dt.getTime())
    ? '00:00'
    : `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;

  const kind: ExportKindCode = b.codigoVerificacion.includes('-AMR-')
    ? 'AMR'
    : b.codigoVerificacion.includes('-MRZ-')
      ? 'MRZ'
      : b.codigoVerificacion.includes('-MIR-')
        ? 'MIR'
        : b.codigoVerificacion.includes('-CAR-')
          ? 'CAR'
          : 'AME';

  return {
    cod: b.codigoVerificacion,
    kind,
    label: b.etiqueta,
    fmt: b.formato,
    u: b.usuario,
    fecha,
    hora,
    corte: b.fechaCorte,
  };
}

export function extractDownloadedFile(
  resp: HttpResponse<Blob>,
  fallbackName: string
): DownloadedReportFile | null {
  if (!resp.body) return null;
  const disp = resp.headers.get('Content-Disposition') ?? '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";\n]+)"?/i.exec(disp);
  return {
    blob: resp.body,
    codigoVerificacion: resp.headers.get('X-Verification-Code') ?? '',
    hashSha256: resp.headers.get('X-Content-Sha256') ?? '',
    fileName: match?.[1] ?? fallbackName,
  };
}

export function mapHydratedBundleToSnapshot(
  bundle: HydratedApiBundle,
  ctx: MapperSessionContext
): Partial<SspRepositorySnapshot> {
  const partial: Partial<SspRepositorySnapshot> = {};

  const escalas = bundle.parametros?.escalasRiesgo ?? bundle.catalogos?.escalasRiesgo;
  const cats =
    bundle.parametros?.categoriasRiesgo ?? bundle.catalogos?.maestras?.['categorias-riesgo'];

  if (escalas || cats) {
    const P = { ...ctx.baseParams.P };
    const I = { ...ctx.baseParams.I };
    if (escalas?.probabilidad?.length) {
      for (const p of escalas.probabilidad) {
        P[p.etiqueta as ProbabilidadLabel] = p.valorNumerico;
      }
    }
    if (escalas?.impacto?.length) {
      for (const imp of escalas.impacto) {
        I[imp.etiqueta as ImpactoLabel] = imp.valorNumerico;
      }
    }
    const dias = { ...ctx.baseParams.dias };
    const exc = { ...ctx.baseParams.exc };
    if (bundle.parametros?.anticipaciones?.length) {
      for (const ant of bundle.parametros.anticipaciones) {
        if (ant.unidadCodigo) {
          dias[mapBackendUoToUi(ant.unidadCodigo)] = {
            hito: ant.diasHito,
            accion: ant.diasAccion,
          };
        } else if (ant.cui) {
          exc[ant.cui] = { hito: ant.diasHito, accion: ant.diasAccion };
        }
      }
    }
    const globales = bundle.parametros?.parametrosGlobales ?? [];
    const findGlobalNum = (clave: string, fallback: number): number => {
      const found = globales.find((g) => g.clave.toLowerCase() === clave.toLowerCase());
      if (!found) return fallback;
      const parsed = Number(found.valor);
      return Number.isFinite(parsed) ? parsed : fallback;
    };

    partial.parametros = {
      P,
      I,
      cBaja: escalas?.umbralVigente?.corteBajaMax ?? ctx.baseParams.cBaja,
      cAlta: escalas?.umbralVigente?.corteAltaMin ?? ctx.baseParams.cAlta,
      atrPct: findGlobalNum('proyeccion.umbral_obra_atrasada_pct', ctx.baseParams.atrPct ?? 80),
      dfPct: findGlobalNum('seguimiento.desfase_fis_fin_pct', ctx.baseParams.dfPct ?? 15),
      dias,
      exc,
      cats: cats?.length ? cats.map((c) => c.descripcion) : ctx.baseParams.cats,
    };
  }

  const priMap: Record<string, PriorizadoInfo> = {};
  if (bundle.priorizados) {
    for (const pr of bundle.priorizados.priorizados) {
      priMap[pr.cui] = {
        tipo: pr.tipo,
        meta: pr.meta,
        fm: pr.fechaMeta,
        sust: pr.sustento,
        desde: pr.fechaInicioVigencia,
        u: pr.usuarioRegistro ?? '',
      };
    }
    partial.priorizados = priMap;
    partial.priorizadosHist = bundle.priorizados.historial.map(
      (h): PriorizadoHistItem => ({
        f: h.fechaEvento,
        cui: h.cui,
        acc: (h.accion as PriorizadoHistItem['acc']) || 'Inclusión',
        de: h.valorAnterior ?? '',
        a: h.valorNuevo ?? '',
        mot: h.motivo,
        u: h.usuario,
      })
    );
  }

  if (bundle.proyectos) {
    partial.projects = bundle.proyectos.items.map((p): ProyectoSsp => {
      const uo = mapBackendUoToUi(p.uo);
      const px = priMap[p.cui] ?? null;
      const contrato = parseContratoJson(p.contratoJson, p.finObra);
      const ssp = parseSspDetalleFromContratoJson(p.contratoJson);
      const cv = p.curvaS?.length
        ? p.curvaS.map((pt) => ({ f: pt.fecha, prog: pt.prog, fis: pt.fis, fin: pt.fin }))
        : null;
      const hist = cv ? cv.slice(-11).map((pt) => ({ f: pt.f, fis: pt.fis, prog: pt.prog })) : [];
      const hitos = p.hitos?.length
        ? p.hitos.map((h) => ({
            id: String(h.id),
            t: h.tipo,
            h: h.descripcion,
            f: h.fechaProgramada,
            est: h.estado,
            real: h.fechaReal ?? '',
            version: h.version,
            estadoValidacion: h.estadoValidacion ?? 'VALIDADO',
          }))
        : [];

      return {
        cui: p.cui,
        zona:
          p.zona === 'Costa'
            ? 'Costa'
            : p.zona === 'Selva'
              ? 'Selva'
              : 'Sierra',
        ritmo: p.ritmo ?? null,
        devMes: p.devMes ?? 0,
        corto: p.corto || p.nombre,
        nombre: p.nombre,
        uo,
        sub:
          (p.subunidad === 'E' || p.subunidad === 'EP' || p.subunidad === '*'
            ? p.subunidad
            : uo !== 'UTP'
              ? '*'
              : p.etapa === 'Ficha técnica' || p.etapa === 'Expediente técnico'
                ? 'E'
                : 'EP'),
        etapa: (p.etapa as EtapaProyecto) || 'Ejecución de obra',
        etc: p.etapa || 'Ejecución de obra',
        mod: (p.mod as ModalidadProyecto) || 'Contrata',
        dep: p.dep ?? '',
        prov: p.prov ?? '',
        dist: p.dist ?? '',
        lat: p.lat != null && p.lat !== 0 ? p.lat : null,
        lng: p.lng != null && p.lng !== 0 ? p.lng : null,
        riesgoNivel: p.riesgoNivel ?? null,
        alertasCriticasCount: p.alertasCriticas ?? 0,
        pim: p.pim,
        dev: p.dev,
        fis: p.fis ?? null,
        prog: p.prog ?? null,
        culm: p.culm,
        estado: (p.estado as EstadoProyecto) || 'En ejecución',
        par: Boolean(p.paralizada) || /paralizada/i.test(p.estadoObra || p.estado || ''),
        eo: p.estadoObra || (/paralizada/i.test(p.estado || '') ? 'Paralizada' : ''),
        benef: p.benef ?? 0,
        hitos,
        asig: p.asig ?? '',
        asigV: p.asigV ?? '',
        ssp,
        contrato,
        pres: {
          pia: p.pia ?? 0,
          pim: p.pim,
          cert: p.certificado ?? 0,
          comp: p.comprometido ?? 0,
          dev: p.dev,
        },
        finObra: p.finObra ?? contrato.fin ?? '',
        prev: p.proyeccionFinAnio ?? 0,
        saldo: Boolean(p.esSaldoObra),
        deficit: p.deficitEstimado ?? 0,
        inv: p.costoInversion ?? 0,
        conex: p.conex ?? 0,
        cv,
        hist,
        pri: px ? px.tipo : p.pri,
        priX: px,
        fuentePresupuesto: p.fuentePresupuesto ?? null,
        fechaActualizacionPresupuesto: p.fechaActualizacionPresupuesto ?? null,
        fuenteCurvaS: p.fuenteCurvaS ?? null,
        fechaActualizacionCurvaS: p.fechaActualizacionCurvaS ?? null,
      };
    });
  }

  if (bundle.seguimiento) {
    const segMap: Record<string, SeguimientoSemanal> = {};
    for (const s of bundle.seguimiento.items) {
      if (s.ultimaFecha) {
        segMap[s.cui] = {
          f: s.ultimaFecha,
          u: s.usuario ?? '',
          fis: s.fisRegistrado ?? s.fisSsp ?? null,
          det: s.detalle ?? '',
          ev: s.evidencia ?? '',
          valEstado:
            s.valEstado === 'validado' || s.valEstado === 'observado' || s.valEstado === 'pendiente'
              ? s.valEstado
              : undefined,
          valUsuario: s.valUsuario ?? undefined,
          valFecha: s.valFecha ?? undefined,
          valObs: s.valObs ?? undefined,
        };
      }
    }
    partial.seguimientos = segMap;
  }

  if (bundle.riesgos) {
    partial.risks = bundle.riesgos.map(
      (r): RiesgoSsp => ({
        id: String(r.id),
        codigo: r.codigo,
        version: r.version,
        cui: r.cui,
        hito: r.hito ?? '',
        comp: 'General',
        cats: r.cats,
        origen: 'Seguimiento semanal',
        mitigable: r.mitigable,
        causa: '',
        evento: r.evento,
        consec: '',
        p: r.p as ProbabilidadLabel,
        i: r.i as ImpactoLabel,
        estado: (r.estado as RiesgoSsp['estado']) || 'Identificado',
        estrategia: 'Mitigar',
        resp: r.resp ?? '',
        flim: r.flim ?? '',
        acc: [],
        hist: [],
        creado: '',
        por: r.usuarioRegistro ?? '',
        act: '',
        actF: '',
        val: (r.val as RiesgoSsp['val']) ?? '',
        valBy: r.valUsuario ?? '',
        valF: r.valFecha ?? '',
        obs: '',
      })
    );
  }

  if (bundle.compromisos) {
    partial.commitments = bundle.compromisos.items.map(
      (c): CompromisoSsp => ({
        id: String(c.id),
        codigo: c.codigo,
        version: c.version,
        tipo: c.tipo === 'Contingencia' ? 'Contingencia' : 'Compromiso',
        cui: c.cui,
        prob: c.prob,
        dec: c.dec,
        resp: c.resp,
        f: c.f,
        est: c.est,
        ev: c.archivoIds.length ? `Archivo #${c.archivoIds[0]}` : '',
        por: c.usuarioRegistro ?? '',
        fr: c.fechaRegistro,
      })
    );
  }

  if (bundle.bitacora) {
    partial.exportTraces = bundle.bitacora.items.map((b) => mapBitacoraItem(b));
  }

  return partial;
}
