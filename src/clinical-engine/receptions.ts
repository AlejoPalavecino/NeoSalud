import { num } from "./format";

// Libro de recepción de nacimientos (docs/11 PED-05; maqueta viewRecepciones y cohort.js REC_KEYS).
// Todo recién nacido recibido en sala de partos queda registrado, se interne o no. Al internarlo, estos
// datos pasan a la ficha una sola vez y se muestran leídos («tomados de Recepciones»): dato único.

/** Datos del paciente que se cargan en la recepción. */
export const REC_PATIENT_KEYS = [
  "motherName",
  "motherDni",
  "sex",
  "gaWeeks",
  "gaDays",
  "birthWeight",
] as const;

/** Datos del parto y la recepción (sección «Parto y recepción» de la ficha). */
export const REC_KEYS = [
  "deliveryType",
  "presentation",
  "amnioticFluid",
  "apgar1",
  "apgar5",
  "apgar10",
  "resuscitation",
  "vppi",
  "drCpap",
  "intubation",
  "chestCompressions",
  "adrenaline",
  "adrenalineDoses",
  "maxO2Delivery",
  "drSurfactant",
] as const;

/** Todos los campos del formulario de recepción, en el orden de la maqueta. */
export const RECEPTION_FIELD_KEYS: readonly string[] = [...REC_PATIENT_KEYS, ...REC_KEYS];

export const REC_DESTINATIONS = [
  "Internación conjunta",
  "Neonatología",
  "Derivado a otra institución",
  "Fallecido en sala de partos",
] as const;
export type ReceptionDestination = (typeof REC_DESTINATIONS)[number];

/** Solo lo que va a Neonatología se interna desde la recepción. */
export const ADMITTING_DESTINATION: ReceptionDestination = "Neonatología";

/** De dónde salen las fotos que se transcriben (médico, 30/12/2026; docs/17 PED-64). */
export const PHOTO_ORIGINS = [
  "Libro de partos",
  "Carnet perinatal online",
  "Cartilla de sala de partos",
] as const;
export const PHOTO_ORIGIN_HINT: Readonly<Record<string, string>> = {
  "Libro de partos":
    "Es el más completo. Ocupa dos páginas: sacá una foto de cada una. Al ampliar, buscá el mismo renglón en las dos: pueden estar un poco corridos.",
  "Carnet perinatal online": "Podés cargar una captura de pantalla.",
  "Cartilla de sala de partos": "Son dos hojas: sacá una foto de cada una.",
};
/** Planillas de dos hojas: hasta dos fotos por recepción. */
export const MAX_PHOTOS = 2;

export type ReceptionSummary = {
  destination: string;
  values: Readonly<Record<string, unknown>>;
};

export type ReceptionKpis = {
  total: number;
  resuscitation: number;
  resuscitationPct: number;
  toNeo: number;
  toNeoPct: number;
  preterm: number;
  lowWeight: number;
};

/**
 * Indicadores del libro (maqueta recKpi): nacimientos, % con reanimación, % internados en Neo,
 * prematuros (< 37 semanas) y con menos de 2.500 g. Lo no registrado no cuenta (no se supone).
 */
export function receptionKpis(list: readonly ReceptionSummary[]): ReceptionKpis {
  const total = list.length;
  const pct = (k: number) => (total ? Math.round((100 * k) / total) : 0);
  const resuscitation = list.filter((x) => x.values.resuscitation === "Sí").length;
  const toNeo = list.filter((x) => x.destination === ADMITTING_DESTINATION).length;
  const below = (key: string, limit: number) =>
    list.filter((x) => {
      const n = num(x.values[key]);
      return n !== null && n < limit;
    }).length;
  return {
    total,
    resuscitation,
    resuscitationPct: pct(resuscitation),
    toNeo,
    toNeoPct: pct(toNeo),
    preterm: below("gaWeeks", 37),
    lowWeight: below("birthWeight", 2500),
  };
}

/** Nombre del paciente al internarlo desde la recepción (maqueta admitFromReception). */
export function receptionPatientName(motherName: unknown): string {
  const m = typeof motherName === "string" ? motherName.trim() : "";
  return `RN de ${m || "madre sin consignar"}`;
}
