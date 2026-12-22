// Tipos del esquema declarativo (docs/10 §4, ADR-004). Evolución tipada de maqueta/schema.js.

export type FieldType =
  | "select" // una opción de la lista
  | "yesno" // Sí / No + «otra respuesta» (Desconocido, No aplica, No consignado)
  | "number"
  | "text"
  | "textarea"
  | "date" // aaaa-mm-dd
  | "time" // hh:mm
  | "checkgroup" // casillas: el valor es una lista
  | "combo"; // texto con lista sugerida de un catálogo

/** Opción: valor guardado, o [valor guardado, texto que se muestra]. */
export type Option = string | readonly [string, string];

/** Contexto calculado por el motor que algunas secciones o campos necesitan (no es un dato cargado). */
/** «neuroImaging»: la cronología tiene al menos una ecografía, RMN o TAC; un EEG no cuenta (docs/12 D20). */
export type ContextFlag = "kaiser" | "neocosur" | "lt36" | "preterm" | "neuroImaging";

/** Condición para que un campo exista. Si deja de cumplirse, su valor se descarta (cero huérfanos). */
export type Condition =
  | { key: string; eq: string }
  | { key: string; in: readonly string[] }
  | { key: string; notEq: string }
  | { key: string; has: string } // casilla marcada en un checkgroup
  | { anyOf: readonly Condition[] }
  | { context: ContextFlag };

/** Dónde se guarda: ficha de ingreso, hospitalización o egreso. */
export type Area = "admission" | "hospitalization" | "discharge";

/** Identidad del paciente («p» en la maqueta): además de la sección, se copia a columnas de la base. */
export type Scope = "patient" | "record";

export type Field = {
  key: string;
  label: string;
  /** Nombre anterior de la variable (misma clave): lo explica el diccionario de datos. */
  formerLabel?: string;
  type: FieldType;
  /** true = variable núcleo; false = propuesta «A confirmar» con el servicio. */
  core: boolean;
  scope: Scope;
  options?: readonly Option[];
  /**
   * Opciones discontinuadas (docs/13 D24): lo ya cargado se sigue aceptando y se muestra con este
   * rótulo, pero no se ofrece para cargas nuevas ni se puede elegir si el campo tenía otro valor.
   */
  legacy?: readonly (readonly [string, string])[];
  /** Catálogo administrable (financiadores, microorganismos…): las opciones salen de la base. */
  catalog?: "financiers" | "microorganisms" | "antibiotics";
  showIf?: Condition;
  /** Solo se pide si el motor dice que aplica (Kaiser, Neocosur). Si deja de aplicar, se descarta. */
  onlyWhen?: ContextFlag;
  /** En checkgroup: opción que desmarca las demás («Sin patología»). */
  exclusive?: string;
  /** Título del bloque que agrupa los subcampos de una casilla. */
  group?: string;
  min?: number;
  max?: number;
  step?: number;
  help?: string;
  placeholder?: string;
  /** No cuenta para «ingreso incompleto». */
  optional?: boolean;
  /** Presentación: texto en fuente monoespaciada, empezar fila nueva. */
  mono?: boolean;
  rowStart?: boolean;
};

export type Section = {
  id: string;
  area: Area;
  title: string;
  sub: string;
  /** Pestaña de Hospitalización y epicrisis. */
  tab?: string;
  /** La sección existe solo si el contexto aplica (p. ej., prematuros). */
  applies?: ContextFlag;
  /** Bloque calculado que se muestra después de la sección (growth, calculators…). */
  after?: string;
  fields: readonly Field[];
};

/** Valor de un campo. Vacío = null (nunca "" ni 0: no se inventan datos). */
export type FieldValue = string | number | readonly string[] | null;

/** Valores de todas las secciones de una internación, por clave de campo. */
export type Values = Readonly<Record<string, FieldValue | undefined>>;

export type Context = Partial<Record<ContextFlag, boolean>>;
