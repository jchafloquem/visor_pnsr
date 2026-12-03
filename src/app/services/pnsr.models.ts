export interface PnsrLoginResponse {
  success: boolean;
  data: {
    token: string;
    expiresAt: string;
    nombre?: string;
    cargo?: string;
  };
  errors?: string[];
}

export interface PnsrProject {
  idProyecto: number | string;
  nomProyecto?: string;
  codSnip?: string;
  codigoUnificado?: string;
  unidadEjecutora?: string;
  depa?: string;
  prov?: string;
  dist?: string;
  ccpp?: string;
  anio?: number | string;
  poblacionSnip?: number | string;
  tipoProyecto?: string;
  ambito?: string;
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
}
