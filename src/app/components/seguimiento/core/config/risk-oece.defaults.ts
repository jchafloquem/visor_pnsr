import {
  ParametrosSsp,
  SugerenciaRiesgoSsp,
  UnidadOperativa,
} from '../../components/cartera/models/ssp.models';

/**
 * Etiquetas institucionales del rol validador por Unidad Operativa
 * (utilizadas como respaldo visual cuando aún no viene el usuario validador desde la API).
 */
export const VALIDATOR_ROLE_LABEL_BY_UO: Record<UnidadOperativa, string> = {
  UTP: 'Coordinación UTP',
  PIASAR: 'Coordinación PIASAR',
  'AMAZONÍA RURAL': 'Coordinación Amazonía Rural',
};

/**
 * Parámetros metodológicos por defecto basados en la matriz OECE (RD / directiva vigente)
 * utilizados únicamente como valores base antes de hidratar GET /api/v1/parametros.
 */
export const DEFAULT_OECE_PARAMS: ParametrosSsp = {
  P: {
    'Muy Alta': 0.9,
    Alta: 0.7,
    Moderada: 0.5,
    Baja: 0.3,
    'Muy Baja': 0.1,
  },
  I: {
    'Muy Bajo': 0.05,
    Bajo: 0.1,
    Moderado: 0.2,
    Alto: 0.4,
    'Muy Alto': 0.8,
  },
  cBaja: 0.05,
  cAlta: 0.18,
  dias: {
    UTP: { hito: 15, accion: 5 },
    PIASAR: { hito: 15, accion: 5 },
    'AMAZONÍA RURAL': { hito: 30, accion: 15 },
  },
  exc: {},
  cats: [
    'Diseño',
    'Climatológicos',
    'Sociales',
    'Legales y contractuales',
    'Constructivos',
    'Logísticos',
    'Arqueológicos',
    'Permisos y licencias',
    'Financieros',
    'Gestión y organización',
    'Interferencias',
    'Político',
    'Económico',
    'Ambiental',
  ],
};

/**
 * Catálogo base de sugerencias frecuentes por etapa y ámbito geográfico (respaldo local).
 */
export const DEFAULT_RISK_SUGGESTIONS: SugerenciaRiesgoSsp[] = [
  {
    e: ['Ejecución de obra'],
    z: ['Sierra'],
    cats: ['Climatológicos'],
    causa: 'la temporada de lluvias (diciembre a marzo)',
    evento: 'que se paralicen los frentes de trabajo y se dañen las obras de captación',
    consec: 'el plazo de ejecución',
    p: 'Alta',
    i: 'Moderado',
  },
  {
    e: ['Ejecución de obra'],
    z: ['Sierra'],
    cats: ['Climatológicos', 'Constructivos'],
    causa: 'las heladas en las zonas altoandinas',
    evento: 'que no se pueda vaciar concreto en las primeras horas del día',
    consec: 'el rendimiento y la calidad de las estructuras',
    p: 'Moderada',
    i: 'Bajo',
  },
  {
    e: ['Ejecución de obra'],
    z: ['Selva'],
    cats: ['Logísticos', 'Climatológicos'],
    causa: 'la vaciante o la creciente del río',
    evento: 'que no se puedan trasladar materiales por vía fluvial',
    consec: 'el abastecimiento de la obra y su plazo',
    p: 'Alta',
    i: 'Alto',
  },
  {
    e: ['Ejecución de obra'],
    z: ['Selva'],
    cats: ['Climatológicos'],
    causa: 'las lluvias intensas de la temporada',
    evento: 'que se inunden las zanjas y se retrase la instalación de redes',
    consec: 'el plazo de ejecución',
    p: 'Moderada',
    i: 'Moderado',
  },
  {
    e: ['Ejecución de obra', 'Destrabe'],
    z: [],
    cats: ['Sociales'],
    causa:
      'conflictos con la población o con propietarios por el uso de terrenos o de la fuente de agua',
    evento: 'que se paralicen los trabajos',
    consec: 'la continuidad de la obra',
    p: 'Moderada',
    i: 'Alto',
  },
  {
    e: ['Ejecución de obra'],
    z: [],
    cats: ['Constructivos', 'Legales y contractuales'],
    causa: 'el bajo rendimiento del contratista o del núcleo ejecutor',
    evento: 'que se acumule atraso frente al cronograma',
    consec: 'la fecha de culminación y posibles penalidades',
    p: 'Moderada',
    i: 'Alto',
  },
  {
    e: ['Ejecución de obra'],
    z: [],
    cats: ['Financieros'],
    causa: 'el cierre del año fiscal',
    evento: 'que no se devengue el PIM antes del 31/12',
    consec: 'la meta presupuestal y el saldo para el próximo año',
    p: 'Moderada',
    i: 'Moderado',
  },
  {
    e: ['Ejecución de obra'],
    z: [],
    cats: ['Legales y contractuales'],
    causa: 'adicionales o deductivos de obra sin aprobar',
    evento: 'que se detengan las partidas que dependen de ellos',
    consec: 'el plazo y el costo de la obra',
    p: 'Moderada',
    i: 'Alto',
  },
  {
    e: ['Ejecución de obra', 'Cierre'],
    z: [],
    cats: ['Gestión y organización'],
    causa: 'la falta de una JASS u operador capacitado en la localidad',
    evento: 'que la obra culminada no se pueda transferir ni operar',
    consec: 'la prestación del servicio y su sostenibilidad',
    p: 'Moderada',
    i: 'Alto',
  },
  {
    e: ['Expediente técnico', 'Ficha técnica'],
    z: [],
    cats: ['Permisos y licencias'],
    causa:
      'la falta de saneamiento físico-legal de los terrenos para captación, reservorio o PTAR',
    evento: 'que no se pueda aprobar el expediente ni iniciar la obra',
    consec: 'el cronograma de la inversión',
    p: 'Alta',
    i: 'Alto',
  },
  {
    e: ['Expediente técnico', 'Ficha técnica'],
    z: [],
    cats: ['Permisos y licencias', 'Ambiental'],
    causa:
      'la demora en acreditar la disponibilidad hídrica (ANA) o en el instrumento ambiental',
    evento: 'que se observe el expediente',
    consec: 'la aprobación y el inicio de la obra',
    p: 'Moderada',
    i: 'Alto',
  },
  {
    e: ['Expediente técnico', 'Ficha técnica'],
    z: [],
    cats: ['Diseño'],
    causa: 'observaciones técnicas al diseño (caudales, línea de conducción, PTAR)',
    evento: 'que el expediente requiera reformularse',
    consec: 'el plazo de aprobación',
    p: 'Moderada',
    i: 'Moderado',
  },
  {
    e: ['Expediente técnico', 'Ficha técnica'],
    z: ['Sierra'],
    cats: ['Arqueológicos'],
    causa: 'posibles restos arqueológicos en el área de intervención',
    evento: 'que se requiera CIRA o plan de monitoreo arqueológico',
    consec: 'el inicio de la obra',
    p: 'Baja',
    i: 'Moderado',
  },
  {
    e: ['Destrabe'],
    z: [],
    cats: ['Legales y contractuales'],
    causa: 'la resolución del contrato anterior y el saldo de obra por convocar',
    evento: 'que el proceso del saldo de obra se declare desierto',
    consec: 'el destrabe y la reanudación de la obra',
    p: 'Moderada',
    i: 'Alto',
  },
];
