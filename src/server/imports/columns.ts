// Columnas de la plantilla oficial de importación (maqueta viewImportar: «hc, nombre, madre, sexo,
// fecha_nacimiento, eg_sem, eg_dias, peso_g, nivel_cuidados»). Se agregan columnas opcionales del ingreso
// que la maqueta actualizaba en su lote de ejemplo (temperatura y edad materna) y la fecha de ingreso.

export type ImportColumn = {
  /** Encabezado en la planilla. */
  header: string;
  /** Clave del esquema clínico; null para nombre y nivel de cuidados, que no son campos de la ficha. */
  key: string | null;
  /** Etiqueta para la pantalla y los mensajes. */
  label: string;
  required: boolean;
  help: string;
  example: string;
};

export const IMPORT_COLUMNS: readonly ImportColumn[] = [
  {
    header: "hc",
    key: "hc",
    label: "HC",
    required: true,
    help: "Número de historia clínica. Identifica al paciente.",
    example: "HC-90001",
  },
  {
    header: "nombre",
    key: null,
    label: "Nombre",
    required: true,
    help: "Nombre o «RN de …». Obligatorio para un ingreso nuevo; en una actualización no cambia el nombre.",
    example: "RN de Prueba Ficticia",
  },
  {
    header: "madre",
    key: "motherName",
    label: "Nombre de la madre",
    required: false,
    help: "Nombre y apellido de la madre.",
    example: "Prueba Ficticia",
  },
  {
    header: "sexo",
    key: "sex",
    label: "Sexo",
    required: true,
    help: "F, M o I (indeterminado). Es uno de los 3 identificadores.",
    example: "F",
  },
  {
    header: "fecha_nacimiento",
    key: "birthDate",
    label: "Fecha de nacimiento",
    required: true,
    help: "dd/mm/aaaa o celda de fecha. Es uno de los 3 identificadores.",
    example: "20/11/2026",
  },
  {
    header: "eg_sem",
    key: "gaWeeks",
    label: "EG semanas",
    required: false,
    help: "Número entero de 22 a 43.",
    example: "36",
  },
  {
    header: "eg_dias",
    key: "gaDays",
    label: "EG días",
    required: false,
    help: "Número entero de 0 a 6.",
    example: "4",
  },
  {
    header: "peso_g",
    key: "birthWeight",
    label: "Peso al nacer (g)",
    required: false,
    help: "Gramos, de 300 a 6000, sin separador de miles.",
    example: "2640",
  },
  {
    header: "nivel_cuidados",
    key: null,
    label: "Nivel de cuidados",
    required: false,
    help: "UCI, UTI1, UTI2 o CE (o el nombre del nivel). Se aceptan planillas viejas con la columna «sector» y UCIN, Intermedios o Pre-alta. Solo se usa en un ingreso nuevo.",
    example: "UTI2",
  },
  {
    header: "fecha_ingreso",
    key: "admitDate",
    label: "Fecha de ingreso",
    required: false,
    help: "dd/mm/aaaa. Vacía: queda sin responder.",
    example: "21/11/2026",
  },
  {
    header: "temp_ingreso",
    key: "tempC",
    label: "Temperatura al ingreso (°C)",
    required: false,
    help: "Con coma o punto decimal.",
    example: "36,7",
  },
  {
    header: "edad_materna",
    key: "maternalAge",
    label: "Edad materna (años)",
    required: false,
    help: "Número entero de 10 a 60.",
    example: "30",
  },
];

export const COLUMN_BY_HEADER: ReadonlyMap<string, ImportColumn> = new Map(
  IMPORT_COLUMNS.map((c) => [c.header, c]),
);

/** Hoja de datos de la plantilla. */
export const DATA_SHEET = "Pacientes";
export const MAX_ROWS = 500;
export const MAX_BYTES = 2 * 1024 * 1024;
