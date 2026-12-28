export interface PnsrProject {
  idProyecto: number | string;
  nomProyecto?: string;
  colorHex?: string;
  codSnip?: string;
  codigoUnificado?: number | string;
  subprograma?: string | null;
  unidadEjecutora?: string;
  depa?: string;
  prov?: string;
  dist?: string;
  ubigeo?: string | number | null;
  ccpp?: string;
  anio?: number | string;
  poblacionSnip?: number | string;
  tipoProyecto?: string;
  ambito?: string;
  riesgo?: { colorHex?: string | null; nivelRiesgo?: string | null } | null;
  modalidadFinanciamiento?: string;
  vTipoUbicacion?: string;
  dCoordenada1?: number | string | null;
  dCoordenada2?: number | string | null;
  vCuadrante?: number | string | null;
  [key: string]: unknown;
}

export interface PnsrApiResponse {
  success: boolean;
  data: PnsrProject[];
  errors?: string[];
}

export interface PnsrPositionedProject {
  project: PnsrProject;
  lon: number;
  lat: number;
  corrected: boolean;
  locationSource?: 'district-centroid';
}
