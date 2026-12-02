import { num } from "./format";
import { fieldText, valOrMissing, type ClinicalRecord } from "./record";
import { igVeryPreterm, sizeForGestationalAge, type GrowthResult } from "./growth";
import type { GrowthMetric } from "@/reference-data/intergrowth";

// Scores de ingreso: CRIB II, Neocosur, trastornos hipertensivos y tamaño al nacer.
// Portado de maqueta/engine.js. Donde la maqueta usaba tablas aproximadas, el producto dice
// «pendiente de datos oficiales» hasta tenerlas (odd/tasks/producto-etapa-1.md, TASK-002 y 003).

export const SCORE_RULES = {
  crib2: { text: "EG de 22 a 32 semanas" },
  neoMort: { text: "peso al nacer de 500 a 1.500 g", min: 500, max: 1500 },
  neoHic: { text: "peso al nacer de 500 a 1.249 g", min: 500, max: 1249 },
} as const;

export const PENDING_OFFICIAL = "pendiente de datos oficiales";

// ---------------------------------------------------------------------------------------------
// CRIB II (Parry 2003). Aplica de 22 a 32 semanas (médico, 01/12/2026).

export function crib2Applies(gaWeeks: unknown): boolean {
  const ga = num(gaWeeks);
  return ga !== null && ga >= 22 && ga <= 32;
}

export type Crib2Result =
  | { applicable: false }
  | { applicable: true; ready: false; missing: string[]; pending?: undefined }
  | { applicable: true; ready: false; missing: []; pending: string };

/** Valida los datos; el puntaje queda pendiente hasta tener la tabla publicada de Parry 2003. */
export function calcCrib2(rec: ClinicalRecord): Crib2Result {
  const v = rec.values;
  if (!crib2Applies(v.gaWeeks)) return { applicable: false };
  const missing: string[] = [];
  if (num(v.gaWeeks) === null) missing.push("edad gestacional");
  if (num(v.birthWeight) === null) missing.push("peso al nacer");
  if (v.sex !== "F" && v.sex !== "M") missing.push("sexo");
  if (num(v.tempC) === null) missing.push("temperatura de ingreso");
  if (num(v.gasBe) === null) missing.push("exceso de base (Gases en sangre)");
  if (missing.length) return { applicable: true, ready: false, missing };
  return {
    applicable: true,
    ready: false,
    missing: [],
    pending: `tabla oficial de Parry 2003 ${PENDING_OFFICIAL}`,
  };
}

// ---------------------------------------------------------------------------------------------
// Neocosur: el modelo no está publicado para reproducirlo. Se reúnen los datos que pide cada
// predictor oficial y se registra el resultado obtenido en neocosur.org.

const NEOCOSUR = {
  mort: {
    title: "Neocosur · riesgo de muerte",
    url: "https://neocosur.org/predictor-muerte",
    rule: SCORE_RULES.neoMort,
    ref: "Marshall G, et al. J Perinatol 2005",
  },
  hic: {
    title: "Neocosur · riesgo de HIC grave (III–IV)",
    url: "https://neocosur.org/predictor-hic",
    rule: SCORE_RULES.neoHic,
    ref: "Luque MJ, et al. J Perinatol 2014;34(1):43-8",
  },
} as const;

export type NeocosurKind = keyof typeof NEOCOSUR;
export type NeocosurInput = { label: string; value: string; from: string };

export function neocosurInputs(rec: ClinicalRecord, kind: NeocosurKind): NeocosurInput[] {
  const v = rec.values;
  const s = (x: unknown) => (x === "" || x === undefined || x === null ? "" : String(x));
  const sex = v.sex === "M" ? "Hombre" : v.sex === "F" ? "Mujer" : "";
  const ster = s(v.antenatalSteroids);
  const rows: NeocosurInput[] = [];
  const add = (label: string, value: unknown, from: string) => rows.push({ label, value: s(value), from });
  add("Peso al nacer (g)", v.birthWeight, "Antropometría");
  add("Edad gestacional (semanas)", v.gaWeeks, "Antropometría");
  add("Apgar 1 minuto", v.apgar1, "Recepción");
  if (kind === "mort") {
    const mal = v.lifeThreateningMalformation;
    add(
      "Malformaciones congénitas con riesgo vital",
      mal === "Sí" ? "Si" : mal === "No" ? "No" : "",
      "Recepción",
    );
    const map: Record<string, string> = {
      "Completo (2 dosis betametasona)": "Completo",
      "Completo + refuerzo": "Más de uno",
      "Incompleto (1 dosis)": "Incompleto",
      No: "Ninguno",
      "No aplica": "Ninguno",
    };
    add("Uso de corticoides prenatal", map[ster] ?? "", "Embarazo");
    add("Sexo del recién nacido", sex, "Antropometría");
  } else {
    add("Género", sex, "Antropometría");
    add(
      "Esteroides prenatales",
      !ster ? "" : ster === "No" || ster === "No aplica" ? "No" : "Al menos 1 dosis",
      "Embarazo",
    );
    const dt = s(v.deliveryType);
    add("Cesárea", dt ? (/Cesárea/.test(dt) ? "Si" : "No") : "", "Parto");
    // SDR: respuesta de Hospitalización o, si no se respondió, el diagnóstico P22.0 del ingreso.
    const sdr = v.sdr === "Sí" ? "Si" : v.sdr === "No" ? "No" : rec.diagnoses.includes("P22.0") ? "Si" : "";
    add(
      "Síndrome de dificultad respiratoria",
      sdr,
      v.sdr ? "Hospitalización · Respiratorio" : "Diagnósticos de ingreso",
    );
    const resp = rec.timelines.resp;
    const vm = resp.some((e) => e.modality === "VMC" || e.modality === "VAFO") || v.intubation === "Sí";
    const vmKnown = resp.length || v.resuscitation;
    add("Ventilación mecánica", vm ? "Si" : vmKnown ? "No" : "", "Cronología respiratoria / recepción");
  }
  return rows;
}

export type NeocosurResult =
  | { applicable: false }
  | {
      applicable: true;
      kind: NeocosurKind;
      title: string;
      url: string;
      ref: string;
      rule: string;
      inputs: NeocosurInput[];
      missing: string[];
      result: string;
    };

export function calcNeocosur(rec: ClinicalRecord, kind: NeocosurKind): NeocosurResult {
  const cfg = NEOCOSUR[kind];
  const wt = num(rec.values.birthWeight);
  if (wt === null || wt < cfg.rule.min || wt > cfg.rule.max) return { applicable: false };
  const inputs = neocosurInputs(rec, kind);
  return {
    applicable: true,
    kind,
    title: cfg.title,
    url: cfg.url,
    ref: cfg.ref,
    rule: cfg.rule.text,
    inputs,
    missing: inputs.filter((r) => r.value === "").map((r) => r.label),
    result: (kind === "mort" ? rec.neocosurMort : rec.neocosurHic) ?? "",
  };
}

// ---------------------------------------------------------------------------------------------
// Trastornos hipertensivos del embarazo: agrupa SHIE (con su tipo) y HTA crónica (médico, 01/12/2026).

export function hypertensiveDisorders(rec: ClinicalRecord): { value: "" | "Sí" | "No"; items: string[] } {
  const path = Array.isArray(rec.values.obPath) ? (rec.values.obPath as readonly string[]) : [];
  if (!path.length) return { value: "", items: [] };
  const items: string[] = [];
  if (path.includes("SHIE"))
    items.push(
      rec.values.hypertension ? `SHIE: ${String(rec.values.hypertension)}` : "SHIE (tipo sin responder)",
    );
  if (path.includes("HTA crónica")) items.push("HTA crónica");
  return { value: items.length ? "Sí" : "No", items };
}

// ---------------------------------------------------------------------------------------------
// Tamaño al nacer con las dos referencias.

const SIZE_LABEL = {
  PEG: "PEG (Pequeño para EG)",
  AEG: "AEG (Adecuado para EG)",
  GEG: "GEG (Grande para EG)",
};

function growthLine(label: string, g: GrowthResult): string {
  if (g.status === "ok")
    return `${label} Z ${(Math.round(g.z * 100) / 100).toLocaleString("es-AR")} (P${Math.round(g.percentile)})`;
  if (g.status === "missing") return `${label} sin datos (${g.missing.join(", ")})`;
  if (g.status === "out_of_range") return `${label} fuera de rango de la referencia (${g.range})`;
  return `${label} ${g.reason}`;
}

export function birthSizeLines(rec: ClinicalRecord): string[] {
  const v = rec.values;
  const ig = (m: GrowthMetric, value: unknown) => {
    const r = igVeryPreterm(m, v.gaWeeks, v.gaDays, v.sex, value);
    // ≥ 33 semanas: el estándar 2014 está pendiente de los parámetros oficiales.
    return r.status === "out_of_range" && (num(v.gaWeeks) ?? 0) >= 33
      ? ({ status: "unavailable", reason: `33 a 42 semanas ${PENDING_OFFICIAL}` } as GrowthResult)
      : r;
  };
  const w = ig("weight", v.birthWeight);
  return [
    `Fenton 2025: ${PENDING_OFFICIAL}.`,
    `Intergrowth-21st: ${w.status === "ok" ? SIZE_LABEL[sizeForGestationalAge(w.percentile)] : "no calculable"} · ${growthLine("peso", w)} · ${growthLine("talla", ig("length", v.birthLength))} · ${growthLine("PC", ig("hc", v.birthHc))}.`,
  ];
}

export { fieldText, valOrMissing };
