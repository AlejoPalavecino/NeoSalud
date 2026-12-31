import {
  ADMISSION_SECTIONS,
  DISCHARGE_SECTIONS,
  FIELD_BY_KEY,
  fieldVisible,
  HOSPITALIZATION_SECTIONS,
  isEmpty,
  type FieldValue,
  type Section,
  type Values,
} from "@/clinical-schema";
import { DIAGNOSES } from "@/reference-data/diagnoses";
import { DX_SYSTEMS, ELECTRO_TYPES } from "@/clinical-schema/timelines";
import type { NormalizedRecord } from "./timelines";
import type { KaiserVersion } from "@/reference-data/kaiser";
import { fmtDate, fmtGa, fmtWeight, MISSING, num } from "./format";
import {
  deriveCatheters,
  deriveNutrition,
  deriveRespiratory,
  deriveRopWorst,
  diffDays,
  stayDays,
  type Coverage,
  type RespEvent,
  type StayInput,
} from "./hospitalization";
import { calcKaiser } from "./kaiser";
import { deriveCardio, deriveMetabolic, deriveNeuroImaging, priorAnswer } from "./event-systems";
import { clinicalContext, timelineContext } from "./context";
import { neuroLines } from "./neuro";
import { dec, fieldIs, fieldText, sexLabel, valOrMissing, type ClinicalRecord } from "./record";
import { birthSizeLines, calcCrib2, calcNeocosur, hypertensiveDisorders } from "./scores";

// Borradores de ingreso y epicrisis (portados de maqueta/engine.js generateAdmissionDraft,
// generateEpicrisisDraft). Nunca afirman normalidad: lo no registrado sale «Sin responder».
// El examen físico lleva «_____» para completar a mano; no se puede firmar con marcadores.

export type InstitutionParams = { kaiserVersion: KaiserVersion; eosIncidence: number | null };
/**
 * Plantilla de indicaciones: un modelo base por nivel (UCI / UTI / Básico), un complemento que se suma
 * (Respiratorio, Ictericia) o un bloque de «Respiratorio» por modalidad («resp-block»). Sin `kind` se
 * trata como complemento.
 */
export type IndicationTemplate = {
  id: string;
  name: string;
  text: string;
  kind?: "base" | "addon" | string;
  /** Niveles que proponen este modelo base cuando no se eligió otro. */
  levels?: readonly string[];
  /** «respSupport»: es el complemento «Respiratorio», que suma un bloque «resp-block» (docs/13 PED-23). */
  requires?: string | null;
  /** Bloques de «Respiratorio»: modalidades que cubren (VMC, CPAP, CNAF…). */
  modalities?: readonly string[];
  active?: boolean;
  example?: boolean;
};

/**
 * ¿Tiene soporte respiratorio? Lo dice la línea respiratoria (modalidad actual distinta de aire
 * ambiente) o, si todavía no hay línea, la recepción (CPAP, intubación u oxígeno > 21 %).
 * Portado de maqueta/engine.js hasRespiratorySupport.
 */
export function hasRespiratorySupport(rec: ClinicalRecord): boolean {
  const events = [...rec.timelines.resp].sort((x, y) => (num(x.day) ?? 0) - (num(y.day) ?? 0));
  if (events.length) return events[events.length - 1]!.modality !== "AA";
  const v = rec.values;
  const o2 = num(v.maxO2Delivery);
  return v.drCpap === "Sí" || v.intubation === "Sí" || (o2 !== null && o2 > 21);
}

/**
 * Indicaciones del ingreso: el modelo base elegido o, si no se eligió, el del nivel actual (es una
 * plantilla, no un dato clínico), más los complementos elegidos. «Respiratorio» ya no pide soporte
 * registrado (docs/13 PED-23) y va primero entre los complementos (6.5). Portado de
 * maqueta/engine.js resolveIndications.
 */
/** Plantillas que se eligen como complemento del ingreso: no los modelos base, ni los bloques de
 * «Respiratorio», ni la plantilla de indicaciones al alta (PED-18, kind «discharge»). */
export const isAddonKind = (kind: string | undefined) =>
  kind !== "base" && kind !== "resp-block" && kind !== "discharge";

export function resolveIndications(rec: ClinicalRecord, templates: readonly IndicationTemplate[]) {
  const tpls = templates.filter((t) => t.active !== false);
  const bases = tpls.filter((t) => t.kind === "base");
  const chosen = bases.find((t) => t.id === rec.indicationProfile);
  const byLevel = bases.find((t) => (t.levels ?? []).includes(rec.sector ?? ""));
  const base = chosen ?? byLevel ?? null;
  const respSupport = hasRespiratorySupport(rec);
  const modality = currentRespModality(rec);
  const chosenAddons = rec.indicationAddons ?? [];
  const addons = tpls
    .filter((t) => isAddonKind(t.kind) && chosenAddons.includes(t.id))
    .map((t) =>
      t.requires === "respSupport"
        ? respAddon(t, tpls, modality, rec.indicationRespBlock ?? null)
        : withHeading(t),
    )
    .sort((x, y) => Number(y.requires === "respSupport") - Number(x.requires === "respSupport"));
  return { base, fromLevel: !chosen && !!byLevel, addons, respSupport, modality };
}

/**
 * Modalidad respiratoria actual: la del último evento de la línea respiratoria o, si todavía no hay
 * línea, la de la recepción (intubación → VMC; CPAP en sala de partos → CPAP). Sin dato: null.
 */
export function currentRespModality(rec: ClinicalRecord): string | null {
  const events = [...rec.timelines.resp].sort((x, y) => (num(x.day) ?? 0) - (num(y.day) ?? 0));
  if (events.length) return (events[events.length - 1]!.modality as string | null) || null;
  if (rec.values.intubation === "Sí") return "VMC";
  if (rec.values.drCpap === "Sí") return "CPAP";
  return null;
}

const MODALITY_NAMES: Readonly<Record<string, string>> = {
  AA: "aire ambiente",
  O2: "oxígeno libre / halo",
  CN: "cánula nasal de bajo flujo",
  CNAF: "cánula nasal de alto flujo",
  CPAP: "CPAP",
  NIPPV: "NIPPV",
  BiPAP: "BiPAP",
  VMC: "ventilación mecánica convencional",
  VAFO: "alta frecuencia",
  ECMO: "ECMO",
};

/**
 * «Respiratorio» suma un bloque: el elegido a mano en «Soporte a indicar» (docs/13 D25) o, si no se
 * eligió, el de la modalidad actual. Sin ninguno (oxígeno libre, modalidad sin registrar), un
 * encabezado y una línea a completar, en vez de suponer una modalidad. Elegir el bloque no toca la
 * cronología respiratoria.
 */
function respAddon(
  t: IndicationTemplate,
  tpls: readonly IndicationTemplate[],
  modality: string | null,
  chosenId: string | null,
): IndicationTemplate & { block: string | null; chosenBlock: boolean } {
  const blocks = tpls.filter((b) => b.kind === "resp-block");
  const chosen = chosenId ? blocks.find((b) => b.id === chosenId) : undefined;
  const block = chosen ?? blocks.find((b) => (b.modalities ?? []).includes(modality ?? ""));
  const own = String(t.text || "").trim();
  const text = block
    ? [own, block.text].filter(Boolean).join("\n")
    : [
        own,
        "Soporte respiratorio:",
        `Modalidad a indicar (${modality ? (MODALITY_NAMES[modality] ?? modality) : "sin soporte registrado"}): _____`,
      ]
        .filter(Boolean)
        .join("\n");
  return { ...t, text, block: block ? block.id : null, chosenBlock: !!chosen };
}

/**
 * Un complemento sin encabezado propio (p. ej. Ictericia) lleva su nombre como encabezado, para que
 * sus líneas no queden debajo del bloque anterior.
 */
function withHeading(t: IndicationTemplate): IndicationTemplate {
  const lines = String(t.text || "")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  if (!lines.length || isIndicationHeading(lines[0]!)) return t;
  return { ...t, text: [`${t.name}:`, ...lines].join("\n") };
}

/** Encabezado de bloque de indicaciones: línea que termina en «:» sin datos a completar. */
export function isIndicationHeading(line: string): boolean {
  return /:$/.test(line) && !line.includes("_____");
}

/**
 * Sección 6 (docs/13 PED-24, D26): los encabezados de bloque se numeran 6.1, 6.2…; cada indicación
 * lleva un guion, sin número, para que no se confunda con la numeración del ingreso y no quede
 * salteada si se borra una línea.
 */
function numberIndications(lines: readonly string[]): string[] {
  let n = 0;
  return lines.map((t) =>
    isIndicationHeading(t) ? `6.${++n} ${t.replace(/^6\.\d+\s+/, "")}` : `- ${t.replace(/^[-•]\s*/, "")}`,
  );
}

export const PLACEHOLDER = "_____";

export function stayInput(rec: ClinicalRecord, asOf: string): StayInput {
  const v = rec.values;
  return {
    gaWeeks: v.gaWeeks,
    gaDays: v.gaDays,
    birthWeight: v.birthWeight,
    birthDate: (v.birthDate as string) || null,
    admitDate: (v.admitDate as string) || null,
    dischargeDate: rec.dischargeDate,
    deceased: rec.status === "fallecido",
    asOf,
  };
}

function compactLines(lines: string[]): string {
  return lines.filter((x, i) => x !== "" || (lines[i - 1] !== "" && lines[i - 1] !== undefined)).join("\n");
}

/** Tabla de texto a dos columnas alineadas (el borrador se ve en tipografía monoespaciada). */
export function twoColumnTable(pairs: [string, string][], colWidth = 48): string {
  const cells = pairs.map(([label, value]) => ` ${label}: ${value}`);
  const lines: string[] = [];
  for (let i = 0; i < cells.length; i += 2) {
    const left = cells[i]!;
    const right = cells[i + 1];
    if (right === undefined) lines.push(left);
    else if (left.length >= colWidth) lines.push(left, right);
    else lines.push(left.padEnd(colWidth) + right);
  }
  return lines.join("\n");
}

/** Variables visibles de un conjunto de secciones; las núcleo vacías salen «Sin responder». */
function schemaPairs(rec: ClinicalRecord, sections: readonly Section[]): [string, string][] {
  const pairs: [string, string][] = [];
  for (const sec of sections)
    for (const f of sec.fields) {
      if (
        !fieldVisible(rec.values, f, {
          kaiser: true,
          neocosur: true,
          lt36: true,
          preterm: true,
          ...timelineContext(rec.timelines),
        })
      )
        continue;
      if (isEmpty(rec.values[f.key]) && !f.core) continue;
      pairs.push([f.label, fieldText(rec, f.key)]);
    }
  return pairs;
}

// ---------------------------------------------------------------------------------------------
// Diagnósticos: SNOMED CT obligatorio, CIE-10 opcional (médico, 01/12/2026).

export function dxInfo(rec: ClinicalRecord, code: string) {
  if (code.startsWith("SCT:")) {
    const c = rec.dxCustom[code] ?? {};
    return { code, cie: "", label: c.term || "Concepto SNOMED CT", snomed: code.slice(4) };
  }
  const d = DIAGNOSES.find((x) => x.code === code);
  if (!d) return { code, cie: code, label: code, snomed: rec.dxSnomed[code] ?? "" };
  return { code, cie: d.code, label: d.label, snomed: d.snomed || rec.dxSnomed[code] || "" };
}

export function dxMissingSnomed(rec: ClinicalRecord): string[] {
  return rec.diagnoses.filter((c) => !dxInfo(rec, c).snomed);
}

/**
 * Diagnósticos por sistema (MEC-A), en el orden de las pestañas y sin repetidos: se omite lo que ya
 * figura por código en «skipCodes» (los del punto 11) y los textos iguales dentro del mismo sistema.
 */
export function systemDiagnoses(
  rec: ClinicalRecord,
  skipCodes: readonly (string | null | undefined)[] = [],
): { system: string; items: NormalizedRecord[] }[] {
  const fold = (t: unknown) =>
    String(t ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const skip = new Set(skipCodes.filter(Boolean));
  return DX_SYSTEMS.map(([id, system]) => {
    const seen = new Set<string>();
    const recs = [...rec.timelines[id]].sort((a, b) => (Number(a.day) || 0) - (Number(b.day) || 0));
    const items = recs.filter((r) => {
      if (!r.dx) return false;
      const k = r.cie ? String(r.cie) : `txt:${fold(r.dx)}`;
      if ((r.cie && skip.has(String(r.cie))) || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return { system, items };
  }).filter((g) => g.items.length);
}

export const sysDxText = (r: NormalizedRecord) => `${r.dx}${r.cie ? ` (CIE-10 ${r.cie})` : " (texto libre)"}`;

function lookupDx(rec: ClinicalRecord, code: string) {
  const d = dxInfo(rec, code);
  // El código va después del nombre y entre paréntesis (docs/17 PED-62).
  return d.cie ? `${d.label} (CIE-10 ${d.cie})` : `${d.label} (SNOMED CT ${d.snomed})`;
}

function dxLine(rec: ClinicalRecord, code: string) {
  const d = dxInfo(rec, code);
  return `${d.label} · SNOMED CT ${d.snomed || "sin asignar"} · CIE-10 ${d.cie || "no consignado"}`;
}

// ---------------------------------------------------------------------------------------------
// Textos parciales

function birthNarrative(rec: ClinicalRecord): string {
  const bits: string[] = [];
  if (fieldText(rec, "deliveryType", ""))
    bits.push("nacido por " + fieldText(rec, "deliveryType").toLowerCase());
  if (fieldText(rec, "presentation", ""))
    bits.push("presentación " + fieldText(rec, "presentation").toLowerCase());
  if (fieldText(rec, "amnioticFluid", ""))
    bits.push("líquido amniótico " + fieldText(rec, "amnioticFluid").toLowerCase());
  if (!bits.length) return "";
  const t = bits.join(", ");
  return t.charAt(0).toUpperCase() + t.slice(1) + ".";
}

function obstetricText(rec: ClinicalRecord): string {
  const list = Array.isArray(rec.values.obPath) ? (rec.values.obPath as readonly string[]) : [];
  if (!list.length) return MISSING;
  const v = (k: string) => fieldText(rec, k, "");
  const parts = list.map((item) => {
    const det: string[] = [];
    if (item === "SHIE" && v("hypertension")) det.push(v("hypertension"));
    if (item.startsWith("Diabetes")) {
      if (v("diabetesType")) det.push(v("diabetesType"));
      if (v("diabetesTx")) det.push(`tratamiento: ${v("diabetesTx").toLowerCase()}`);
      if (v("hba1c")) det.push(`HbA1c ${v("hba1c")} %`);
    }
    if (item === "Embarazo múltiple") {
      if (v("multiple")) det.push(v("multiple").toLowerCase());
      if (v("chorionicity")) det.push(v("chorionicity").toLowerCase());
      if (v("multipleCount")) det.push(`${v("multipleCount")} RN`);
      if (v("birthOrder")) det.push(`orden de nacimiento ${v("birthOrder")}`);
      if (v("weightDiscordance")) det.push(`discordancia de peso: ${v("weightDiscordance").toLowerCase()}`);
    }
    if (item === "Otros" && v("otherObPath")) det.push(v("otherObPath"));
    return det.length ? `${item} (${det.join(", ")})` : item;
  });
  const chorio =
    list.includes("RPO") || list.includes("Infección ovular")
      ? ` Corioamnionitis clínica: ${fieldText(rec, "chorioClinical").toLowerCase()}; histológica: ${fieldText(rec, "chorioHisto").toLowerCase()}.`
      : "";
  return parts.join("; ") + "." + chorio;
}

function serologyText(rec: ClinicalRecord): string {
  const items = (
    [
      ["VDRL", "vdrl"],
      ["HIV", "hivSerology"],
      ["Chagas", "chagas"],
      ["Toxoplasmosis", "toxo"],
      ["HBsAg", "hbsag"],
      ["HCV", "hcv"],
      ["CMV", "cmv"],
      ["EGB", "gbs"],
    ] as const
  ).map(([label, key]) => {
    let t = `${label}: ${fieldText(rec, key)}`;
    if (key === "vdrl" && fieldIs(rec, "vdrl", "Reactiva"))
      t += ` (tratamiento: ${fieldText(rec, "syphilisTx")})`;
    return t;
  });
  const other = fieldText(rec, "otherSerology", "");
  return items.join(" · ") + (other ? ` · Otras: ${other}` : "");
}

export function kaiserFor(rec: ClinicalRecord, inst: InstitutionParams) {
  const v = rec.values;
  return calcKaiser({
    version: inst.kaiserVersion,
    incidence: inst.eosIncidence,
    gaWeeks: v.gaWeeks,
    gaDays: v.gaDays,
    maxTempC: v.maternalMaxTemp,
    romHours: v.rpoHours,
    gbs: v.gbs,
    maternalAbx: v.maternalAbx,
    examStatus: v.examStatus,
  });
}

// ---------------------------------------------------------------------------------------------
// Ingreso

export function generateAdmissionDraft(
  rec: ClinicalRecord,
  opts: { templates: readonly IndicationTemplate[]; institution: InstitutionParams },
): string {
  const v = rec.values;
  const crib = calcCrib2(rec);
  const htn = hypertensiveDisorders(rec);
  const kaiser = kaiserFor(rec, opts.institution);
  const ga = num(v.gaWeeks);

  let transitionText: string;
  if (isEmpty(v.apgar1) && isEmpty(v.apgar5) && isEmpty(v.resuscitation)) {
    transitionText = "No se consignaron las condiciones de la transición ni las maniobras de reanimación.";
  } else {
    const apgarTxt = `Apgar ${valOrMissing(v.apgar1)} / ${valOrMissing(v.apgar5)}${!isEmpty(v.apgar10) ? ` / ${v.apgar10}` : ""}.`;
    if (v.resuscitation === "Sí") {
      const steps: string[] = [];
      if (v.vppi === "Sí") steps.push("VPPI");
      if (v.drCpap === "Sí") steps.push("CPAP");
      if (v.intubation === "Sí") steps.push("TET");
      if (v.chestCompressions === "Sí") steps.push("masaje cardíaco");
      if (v.adrenaline === "Sí") steps.push(`adrenalina (${valOrMissing(v.adrenalineDoses, "dosis")})`);
      if (v.drSurfactant === "Sí") steps.push("surfactante");
      transitionText = `${apgarTxt} Requirió reanimación neonatal (${steps.length ? steps.join(", ") : "detalle no consignado"}; FiO2 máxima: ${valOrMissing(v.maxO2Delivery, "%")}).`;
    } else if (v.resuscitation === "No") transitionText = `${apgarTxt} No requirió reanimación.`;
    else transitionText = `${apgarTxt} Reanimación: Sin responder.`;
  }
  if (v.bloodGas === "Sí") {
    const sample =
      v.gasSample === "Punción"
        ? `punción ${String(v.gasPuncture || "sin responder").toLowerCase()}`
        : v.gasSample === "Cordón"
          ? "cordón"
          : "";
    transitionText += ` Gases${sample ? ` (${sample})` : ""}: pH ${valOrMissing(v.gasPh)}, HCO3 ${valOrMissing(v.gasHco3)}, EB ${valOrMissing(v.gasBe)}.`;
  }

  const parity =
    v.parity === "Multipara"
      ? `multípara, ${valOrMissing(v.parityDetail)}`
      : fieldText(rec, "parity").toLowerCase();
  const maternal = [
    `Edad materna: ${valOrMissing(v.maternalAge, "años")} · Fórmula obstétrica: ${parity}.`,
    `Controles prenatales: ${fieldText(rec, "prenatalCare")} · Corticoides antenatales: ${fieldText(rec, "antenatalSteroids")} · Sulfato de magnesio: ${fieldText(rec, "mgso4")}.`,
    `Patologías obstétricas: ${obstetricText(rec)}`,
    htn.value
      ? `Trastornos hipertensivos del embarazo: ${htn.value}${htn.items.length ? ` (${htn.items.join("; ")})` : ""}.`
      : "",
    `Serologías y tamizajes: ${serologyText(rec)}.`,
    `Medicación materna: ${fieldText(rec, "maternalMeds")}.`,
  ];

  const birth = [
    [
      birthNarrative(rec),
      `Bolsa rota: ${valOrMissing(v.rpoHours, "h")} · Temperatura materna máxima: ${valOrMissing(v.maternalMaxTemp, "°C")} · Antibióticos intraparto: ${fieldText(rec, "maternalAbx")}.`,
    ]
      .filter(Boolean)
      .join(" "),
    transitionText,
  ];

  const dxLines = rec.diagnoses.length
    ? rec.diagnoses.map((c, i) => `${i + 1}. ${i === 0 ? "[Principal] " : ""}${dxLine(rec, c)}`).join("\n")
    : "1. Sin diagnósticos consignados.";

  // Indicaciones: modelo base + complementos elegidos + sugerencias automáticas.
  const plan = resolveIndications(rec, opts.templates);
  const ind = plan.base
    ? [plan.base, ...plan.addons].flatMap((t) =>
        String(t.text || "")
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
      )
    : [
        `Ingreso a nivel de cuidados ${rec.sectorName || rec.sector || "(sin asignar)"} en incubadora / servocuna con control térmico.`,
        "Monitorización multiparamétrica continua (FC, FR, SatO2).",
        ga === null
          ? "Soporte y controles según evaluación clínica (edad gestacional sin registrar)."
          : ga < 32
            ? "Soporte respiratorio no invasivo/invasivo según protocolo de prematurez y control gasométrico."
            : "Control clínico evolutivo de signos vitales y glucemia según protocolo.",
      ];

  const sug: string[] = [];
  if (kaiser.applicable && kaiser.ready && kaiser.posterior !== null && kaiser.posterior >= 1) {
    const sel = kaiser.byExam[kaiser.examStatus!];
    sug.push(`Kaiser (riesgo posterior ${dec(kaiser.posterior)}/1000): ${sel.action}. ${sel.vitals}.`);
  }
  if (fieldIs(rec, "chagas", "Reactiva"))
    sug.push(
      "Madre con serología reactiva para Chagas: solicitar micrométodo (parasitológico directo) al RN.",
    );
  if (fieldIs(rec, "vdrl", "Reactiva"))
    sug.push("Madre con VDRL reactiva: VDRL del RN y evaluación de sífilis congénita.");
  if (fieldIs(rec, "hivSerology", "Reactiva"))
    sug.push("Madre con HIV reactivo: iniciar profilaxis antirretroviral del RN según protocolo.");
  if (fieldIs(rec, "hbsag", "Reactiva"))
    sug.push("Madre con HBsAg reactivo: gammaglobulina anti-hepatitis B y vacuna en las primeras 12 h.");
  if (fieldIs(rec, "hcv", "Reactiva"))
    sug.push(
      "Madre con HCV reactivo: seguimiento del RN (ARN-VHC a los 2–6 meses o anti-VHC a los 18 meses).",
    );
  if (fieldIs(rec, "cmv", "IgG + / IgM +"))
    sug.push("CMV materno IgG+/IgM+: PCR para CMV en orina o saliva del RN en las primeras 3 semanas.");
  if (fieldIs(rec, "toxo", "IgM reactiva (sospecha de infección aguda)"))
    sug.push("Toxoplasmosis materna aguda sospechada: evaluación del RN (serología y fondo de ojo).");

  const scores: string[] = [];
  if (crib.applicable)
    scores.push(
      crib.pending
        ? `Score CRIB II: ${crib.pending}.`
        : `Score CRIB II: no calculable, falta ${crib.missing.join(", ")}.`,
    );
  for (const n of [calcNeocosur(rec, "mort"), calcNeocosur(rec, "hic")]) {
    if (!n.applicable) continue;
    scores.push(
      n.result
        ? `${n.title}: ${n.result} (calculado en neocosur.org).`
        : `${n.title}: pendiente de cálculo en neocosur.org${n.missing.length ? `; falta ${n.missing.join(", ").toLowerCase()}` : ""}.`,
    );
  }
  if (kaiser.applicable)
    scores.push(
      kaiser.ready
        ? `Calculadora Kaiser (${kaiser.version}): riesgo al nacer ${dec(kaiser.riskBirth)}/1000${kaiser.posterior !== null ? ` · posterior al examen (${kaiser.examStatus!.toLowerCase()}) ${dec(kaiser.posterior)}/1000` : ""}.`
        : `Calculadora Kaiser: no calculable, falta ${kaiser.missing.join(", ")}.`,
    );

  return compactLines([
    "INGRESO · UNIDAD DE NEONATOLOGÍA",
    "================================================================",
    `Paciente: ${rec.fullName}          ID: ${rec.code}          HC: ${valOrMissing(v.hc)}`,
    `Sexo: ${sexLabel(v.sex)}   DNI RN: ${v.dniStatus === "Con DNI" ? valOrMissing(v.rnDni) : fieldText(rec, "dniStatus")}   Madre: ${valOrMissing(v.motherName)} (DNI ${valOrMissing(v.motherDni)})`,
    `Nacimiento: ${valOrMissing(fmtDate(v.birthDate as string))} ${valOrMissing(v.birthTime)}   Ingreso: ${valOrMissing(fmtDate(v.admitDate as string))}`,
    "",
    "1. ANTECEDENTES MATERNOS",
    ...maternal,
    "",
    "2. PARTO Y RECEPCIÓN",
    ...birth,
    "",
    "3. ANAMNESIS",
    `Recién nacido de sexo ${sexLabel(v.sex).toLowerCase()}, edad gestacional ${ga === null ? "sin responder" : fmtGa(v.gaWeeks, v.gaDays) + " semanas"}, peso al nacer ${fmtWeight(v.birthWeight)}, talla ${valOrMissing(v.birthLength, "cm")}, PC ${valOrMissing(v.birthHc, "cm")}.`,
    ...birthSizeLines(rec),
    ...scores,
    "",
    "4. EXAMEN FÍSICO DE INGRESO",
    `Temperatura: ${valOrMissing(v.tempC, "°C")} · Peso: ${fmtWeight(v.birthWeight)} · Talla: ${valOrMissing(v.birthLength, "cm")} · PC: ${valOrMissing(v.birthHc, "cm")}`,
    `Estado general y piel: ${PLACEHOLDER}`,
    `Respiratorio: ${PLACEHOLDER}`,
    `Cardiovascular: ${PLACEHOLDER}`,
    `Abdomen: ${PLACEHOLDER}`,
    `Neurológico: ${PLACEHOLDER}`,
    `Genitales: ${PLACEHOLDER}`,
    "",
    "5. DIAGNÓSTICOS DE INGRESO (SNOMED CT · CIE-10)",
    dxLines,
    "",
    `6. INDICACIONES DE INGRESO${plan.base ? ` · ${[plan.base, ...plan.addons].map((t) => t.name).join(" + ")}` : ""}`,
    ...numberIndications(ind),
    ...(sug.length ? ["", "Sugerencias automáticas (revisar):", ...sug.map((t) => `- ${t}`)] : []),
    "",
    "----------------------------------------------------------------",
    "Borrador generado por la aplicación. Requiere revisión y validación médica antes de archivarse en la ficha.",
  ]);
}

// ---------------------------------------------------------------------------------------------
// Epicrisis

// Títulos de las secciones 1 a 5 del ingreso: solo esas líneas se renumeran como 3.1…3.5.
const ADMISSION_TITLES = [
  "ANTECEDENTES MATERNOS",
  "PARTO Y RECEPCIÓN",
  "ANAMNESIS",
  "EXAMEN FÍSICO DE INGRESO",
  "DIAGNÓSTICOS DE INGRESO",
];

/** Documento de ingreso del que sale la hoja de indicaciones (signedAt ya en «AAAA-MM-DD HH:MM»). */
export type IndicationsSource = {
  text: string;
  signed: boolean;
  signedBy?: string | null;
  signedAt?: string | null;
};

/** La sección «6. INDICACIONES» del texto del ingreso, hasta el separador o el final; sin título, null. */
export function indicationsSection(text: string): string[] | null {
  const lines = String(text || "").split("\n");
  const start = lines.findIndex((l) => /^6\.\s*INDICACIONES/.test(l));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && /^-{10,}\s*$/.test(l));
  if (end < 0) end = lines.length;
  const body = lines.slice(start, end);
  while (body.length && !body[body.length - 1]!.trim()) body.pop();
  return body;
}

/**
 * Hoja de indicaciones provisoria (docs/12 PED-21, D23): la sección 6 del documento de ingreso, copiada
 * tal cual (dato único). No interpreta, no reordena ni calcula. Se rehace con el modelo del servicio
 * (M1). Sin documento o sin esa sección no se arma: null.
 */
export function indicationsSheet(rec: ClinicalRecord, doc: IndicationsSource | null): string | null {
  if (!doc?.text) return null;
  const section = indicationsSection(doc.text);
  if (!section) return null;
  const v = rec.values;
  const origin = doc.signed
    ? `Tomado del ingreso firmado${doc.signedAt ? ` el ${fmtDate(doc.signedAt)}` : ""}${doc.signedBy ? ` por ${doc.signedBy}` : ""}.`
    : "Tomado del borrador del ingreso, sin validar.";
  return [
    "HOJA DE INDICACIONES DE INGRESO · UNIDAD DE NEONATOLOGÍA",
    "Formato provisorio · A confirmar: se reemplaza por el modelo del servicio.",
    ...(doc.signed ? [] : ["BORRADOR · SIN VALIDAR"]),
    "================================================================",
    `Paciente: ${rec.fullName} | ID: ${rec.code} | HC: ${valOrMissing(v.hc)} | Sexo: ${sexLabel(v.sex)}`,
    `EG: ${fmtGa(v.gaWeeks, v.gaDays)}${num(v.gaWeeks) !== null ? " sem" : ""} | Peso al nacer: ${fmtWeight(v.birthWeight)} | Ingreso: ${valOrMissing(fmtDate(v.admitDate as string))}`,
    origin,
    "",
    ...section,
    "",
    "----------------------------------------------------------------",
    "Indicó (firma y sello): ____________________",
    "Recibió enfermería (firma y hora): ____________________",
    "Farmacia (firma y hora): ____________________",
  ].join("\n");
}

/**
 * Punto 3 de la epicrisis (docs/12 PED-17, portado de admissionNarrative). Con ingreso firmado, su
 * texto de las secciones 1 a 5 tal cual (sin «6. INDICACIONES»); sin ingreso firmado, o si el texto
 * perdió los títulos, un párrafo de frases fijas (ADR-001): lo no registrado dice «sin responder».
 */
export function admissionNarrative(rec: ClinicalRecord): { source: "ingreso" | "datos"; lines: string[] } {
  const signed = rec.signedAdmission;
  if (signed?.text) {
    const lines = signed.text.split("\n");
    const titleAt = (l: string) =>
      ADMISSION_TITLES.findIndex((t, i) => l === `${i + 1}. ${t}` || l.startsWith(`${i + 1}. ${t} `));
    const start = lines.findIndex((l) => titleAt(l) === 0);
    const end = lines.findIndex((l) => /^6\.\s*INDICACIONES/.test(l));
    if (start >= 0 && end > start) {
      const body = lines
        .slice(start, end)
        .map((l) => (titleAt(l) >= 0 ? l.replace(/^([1-5])\.\s+/, "3.$1 ") : l));
      while (body.length && !body[body.length - 1]!.trim()) body.pop();
      const at = signed.signedAt ? ` el ${fmtDate(signed.signedAt)}` : "";
      const by = signed.signedBy ? ` por ${signed.signedBy}` : "";
      return { source: "ingreso", lines: [`Tomado del ingreso firmado${at}${by}.`, "", ...body] };
    }
  }
  const v = rec.values;
  const has = (x: FieldValue | undefined) => !isEmpty(x);
  const lower = (x: unknown) => String(x).charAt(0).toLowerCase() + String(x).slice(1);
  const sex = has(v.sex) ? `de sexo ${sexLabel(v.sex).toLowerCase()}` : "de sexo sin responder";
  const birth = has(v.deliveryType)
    ? `nace por ${lower(v.deliveryType)}`
    : "nace por parto de tipo sin responder";
  const gaTxt =
    num(v.gaWeeks) === null
      ? "con edad gestacional sin responder"
      : `a las ${fmtGa(v.gaWeeks, v.gaDays)} semanas`;
  const bw =
    num(v.birthWeight) === null ? "peso al nacer sin responder" : `peso de ${fmtWeight(v.birthWeight)}`;
  const out = [`Paciente ${sex} que ${birth} ${gaTxt}, con ${bw}.`];
  if (v.resuscitation === "Sí") {
    const done = (
      [
        ["vppi", "VPP"],
        ["drCpap", "CPAP"],
        ["intubation", "intubación endotraqueal"],
        ["chestCompressions", "masaje cardíaco"],
        [
          "adrenaline",
          `adrenalina${num(v.adrenalineDoses) !== null ? ` (${String(v.adrenalineDoses)} dosis)` : ""}`,
        ],
        ["drSurfactant", "surfactante"],
      ] as const
    )
      .filter(([k]) => v[k] === "Sí")
      .map(([, t]) => t);
    out.push(
      `Requiere reanimación en sala de partos${done.length ? ` con ${done.join(", ")}` : " (maniobras sin responder)"}.`,
    );
  } else if (v.resuscitation === "No") out.push("No requiere reanimación en sala de partos.");
  else out.push("Reanimación en sala de partos: sin responder.");
  const ap1 = num(v.apgar1);
  const ap5 = num(v.apgar5);
  out.push(
    ap1 === null && ap5 === null
      ? "Apgar: sin responder."
      : `Apgar ${ap1 === null ? "sin responder" : ap1}/${ap5 === null ? "sin responder" : ap5}.`,
  );
  const admDx = rec.diagnoses;
  out.push(
    admDx.length
      ? `Ingresa a la unidad por ${lookupDx(rec, admDx[0]!)}${
          admDx.length > 1
            ? `; otros diagnósticos de ingreso: ${admDx
                .slice(1)
                .map((c) => lookupDx(rec, c))
                .join("; ")}`
            : ""
        }.`
      : "Motivo de ingreso: sin responder.",
  );
  return { source: "datos", lines: [out.join(" ")] };
}

/**
 * El paciente tal como estaba a la fecha de corte (docs/12 PED-19, portado de patientAtCut): sin los
 * registros con fecha posterior (los migrados sin fecha se conservan), con los catéteres retirados
 * después todavía colocados y sin los datos del egreso. No modifica el registro recibido.
 */
// Suplementos con día de inicio (docs/13 PED-25): solo los registrados; sin ninguno, lo dice.
const SUPPLEMENTS: readonly (readonly [string, string])[] = [
  ["ironDay", "hierro"],
  ["vitDDay", "vitamina D"],
  ["zincDay", "zinc"],
  ["vitAcdDay", "vitaminas A-C-D"],
  ["phosphateDay", "fosfato"],
  ["calciumDay", "calcio"],
];
export function supplementsLine(v: Values): string {
  const got = SUPPLEMENTS.flatMap(([k, lab]) => {
    const d = num(v[k]);
    return d === null ? [] : [`${lab} (DDV ${d})`];
  });
  return got.length ? `Suplementos: ${got.join(", ")}.` : "Suplementos: sin inicio registrado.";
}

export function recordAtCut(rec: ClinicalRecord, cutDate: string): ClinicalRecord {
  const after = (d: unknown) => typeof d === "string" && d !== "" && d.slice(0, 10) > cutDate;
  const timelines = Object.fromEntries(
    Object.entries(rec.timelines).map(([id, list]) => [
      id,
      list
        .filter((r) => !after(r.date) && !after(r.insertDate))
        .map((r) => (after(r.removeDate) ? { ...r, removeDate: "", removeDay: null } : r)),
    ]),
  ) as unknown as ClinicalRecord["timelines"];
  const discharge = new Set(DISCHARGE_SECTIONS.flatMap((sec) => sec.fields.map((f) => f.key)));
  const values = Object.fromEntries(Object.entries(rec.values).filter(([k]) => !discharge.has(k)));
  return {
    ...rec,
    timelines,
    values,
    dischargeDiagnoses: [],
    dischargeDate: cutDate,
  };
}

/**
 * Resumen de internación sin alta (docs/12 PED-19, D13): el armado de la epicrisis a la fecha de corte,
 * sin condición al egreso ni indicaciones al alta. `today` decide si avisar que las respuestas sin
 * fecha muestran lo último cargado.
 */
export function generateInternmentSummary(rec: ClinicalRecord, cutDate: string, today: string): string {
  return generateEpicrisisDraft(rec, cutDate, { cutDate, today });
}

export function generateEpicrisisDraft(
  rec0: ClinicalRecord,
  asOf: string,
  summary?: { cutDate: string; today: string },
): string {
  const cutDate = summary?.cutDate;
  const rec = cutDate ? recordAtCut(rec0, cutDate) : rec0;
  const v = rec.values;
  const t = rec.timelines;
  const s = stayInput(rec, asOf);
  const r = deriveRespiratory(t.resp as unknown as RespEvent[], rec.coverage.resp as Coverage, s);
  const n = deriveNutrition(t.nutr as never, rec.coverage.nutr as Coverage, s);
  const c = deriveCatheters(t.cath as never, s);
  const rop = deriveRopWorst(t.rop as never, v.gaWeeks, v.birthWeight);
  const stay = stayDays(s);
  const deceased = v.condition === "Fallecido";
  const str = (x: unknown) => (x === null || x === undefined ? "" : String(x));

  const iaasTxt = t.iaas.length
    ? t.iaas
        .map(
          (e) =>
            `Día ${str(e.day)}: ${str(e.syndrome)} (${str(e.germ)}; ${str(e.abx1)}${e.abx2 ? " + " + e.abx2 : ""}, ${str(e.days)} d)`,
        )
        .join("; ")
    : rec.coverage.iaas === "completa"
      ? "Sin episodios de IAAS (cronología completa)."
      : "Sin episodios cargados (cronología incompleta).";

  const surgTxt = t.surg.length
    ? t.surg.map((x) => `Día ${str(x.day)}: ${str(x.procedure)} (${str(x.outcome)})`).join("; ")
    : "Sin cirugías registradas.";

  const respLines = r.eventCount
    ? [
        `Días acumulados: O2 ${r.totals.o2} d · Cánula bajo flujo ${r.totals.cn} d · Cánula alto flujo ${r.totals.cnaf} d · CPAP ${r.totals.cpap} d · VNI ${r.totals.vni} d · VMC ${r.totals.vmc} d · VAFO ${r.totals.vafo} d · iNO ${r.totals.ino} d.`,
        `FiO2 máx primeras 24 h: ${r.maxFio224 ? r.maxFio224 + "%" : "Sin dato"} | O2 día 28: ${r.o2Day28} | O2 a las 36 sem: ${r.o2At36w}.`,
        `Secuencia de soporte: ${[...t.resp]
          .sort((a, b) => Number(a.day) - Number(b.day))
          .map(
            (e) =>
              `día ${str(e.day)}${e.precision === "Fecha y hora" && e.time ? ` (${e.time} h)` : ""}: ${e.event ? String(e.event).toLowerCase() + " → " : ""}${e.modality || "modalidad sin consignar"}${e.fio2 ? `, FiO2 ${e.fio2}%` : ""}${e.flow ? `, ${e.flow} L/min` : ""}${e.ino === "Sí" ? `, con iNO${e.inoPpm ? ` ${e.inoPpm} ppm` : ""}` : ""}`,
          )
          .join("; ")}.`,
      ]
    : [
        r.complete
          ? "Sin soporte respiratorio (cronología completa al corte)."
          : "Sin eventos respiratorios registrados (cronología incompleta).",
      ];

  const ddv = (x: number | null) => (x !== null ? "DDV " + x : "Sin dato");

  // MEC-B (docs/12 corte 3): cardiovascular, neuroimagen y metabólico salen de sus cronologías; una
  // respuesta anterior que no pasó a evento se muestra como «registro anterior» (D14).
  const cv = deriveCardio(rec);
  const priorEcho = priorAnswer(rec, "cardio.echo");
  const cardioTxt = cv.count
    ? [
        `Ecocardiogramas: ${cv.echoCount}`,
        `DAP: ${cv.dap || "sin responder"}${
          cv.dap === "Sí"
            ? ` (tratamiento: ${cv.drugs.length ? cv.drugs.join(", ").toLowerCase() : "sin tratamiento farmacológico registrado"}${
                cv.cyclesKnown
                  ? `; ${cv.cycles} ${cv.cycles === 1 ? "ciclo" : "ciclos"}`
                  : cv.uncycled
                    ? "; tratamiento farmacológico sin n.º de ciclo"
                    : "; tratamiento sin responder en algún evento"
              }; cierre invasivo: ${cv.invasive || "sin responder"})`
            : ""
        }`,
        `Alteración de la función ventricular: ${cv.ventDysf || "sin responder"}`,
        `HTP: ${cv.htp || "sin responder"}`,
        `DVA: ${cv.dva || "sin responder"}${cv.dvaDrugs.length ? ` (${cv.dvaDrugs.join(", ")})` : ""}`,
      ].join(" | ")
    : priorEcho
      ? `Sin evaluaciones (registro anterior: ecocardiograma realizado ${priorEcho})`
      : "Sin evaluaciones registradas";
  const ni = deriveNeuroImaging(rec);
  const plural = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  const priorUs = priorAnswer(rec, "neuro.usDone");
  const priorMri = priorAnswer(rec, "neuro.mriDone");
  const neuroTxt = ni.count
    ? [
        ni.usCount
          ? `${plural(ni.usCount, "ecografía cerebral", "ecografías cerebrales")} (peor hallazgo: ${ni.worstUs || "sin informar"})`
          : "",
        ni.mriCount
          ? `${plural(ni.mriCount, "RMN", "RMN")} (peor hallazgo: ${ni.worstMri || "sin informar"})`
          : "",
        ni.ctCount ? plural(ni.ctCount, "TAC de cráneo", "TAC de cráneo") : "",
      ]
        .filter(Boolean)
        .join("; ")
    : priorUs || priorMri
      ? `sin estudios (registro anterior: ecografía cerebral realizada ${priorUs || "sin responder"}; RMN realizada ${priorMri || "sin responder"})`
      : "sin estudios registrados";
  const metab = deriveMetabolic(rec);
  const priorHypo = priorAnswer(rec, "hypoglycemia");
  const metabTxt = metab.count
    ? `${metab.summary}${metab.hypoEver === "Sí" ? `; hipoglucemia con tratamiento EV: ${metab.hypoIvTreated || "sin responder"}` : ""}${metab.byAlteration.Hiperglucemia ? `; hiperglucemia con insulina: ${metab.hyperInsulin || "sin responder"}` : ""}`
    : priorHypo
      ? `sin eventos (registro anterior: hipoglucemia ${priorHypo})`
      : "sin registros";
  const nutrLine = t.nutr.length
    ? `Días de NPT: ${n.nptDays} d | Inicio enteral: ${ddv(n.enteralStartDay)} | 100 cc/kg/d: ${ddv(n.day100cc)} | Fortificación: ${ddv(n.fortificationDay)}${n.probioticsDay !== null ? ` | Probióticos: DDV ${n.probioticsDay}` : ""}.`
    : "Sin eventos nutricionales registrados.";

  const vertical: string[] = [];
  if (fieldIs(rec, "chagas", "Reactiva")) vertical.push(`Chagas congénito: ${fieldText(rec, "chagasRn")}`);
  if (fieldIs(rec, "vdrl", "Reactiva")) vertical.push(`Sífilis congénita: ${fieldText(rec, "syphilisRn")}`);
  if (fieldIs(rec, "hivSerology", "Reactiva"))
    vertical.push(`Profilaxis HIV: ${fieldText(rec, "hivProphylaxis")}`);
  if (fieldIs(rec, "hbsag", "Reactiva"))
    vertical.push(`Profilaxis hepatitis B: ${fieldText(rec, "hbvProphylaxis")}`);

  const perinatal = twoColumnTable(
    schemaPairs(
      rec,
      ADMISSION_SECTIONS.filter((sec) => ["embarazo", "serologias", "parto"].includes(sec.id)),
    ),
  );
  const admDx = rec.diagnoses;
  const dxCodes = rec.dischargeDiagnoses.length ? rec.dischargeDiagnoses : admDx;
  const dxOut = dxCodes.map((code, i) => `${i + 1}. ${lookupDx(rec, code)}`).join("\n");
  // Punto 11 (docs/12 PED-17): suma los diagnósticos de cada pestaña, sin repetir los de arriba.
  const sysGroups = systemDiagnoses(
    rec,
    dxCodes.map((code) => dxInfo(rec, code).cie),
  );
  const sysOut = sysGroups.length
    ? [
        "",
        "",
        "Diagnósticos durante la internación, por sistema:",
        ...sysGroups.map((g) => `- ${g.system}: ${g.items.map(sysDxText).join("; ")}.`),
      ].join("\n")
    : "";

  const birthDate = (v.birthDate as string) || null;
  const outcome = deceased
    ? [
        "10. FALLECIMIENTO",
        `Fecha: ${valOrMissing(fmtDate(v.date as string))} · Días de vida: ${birthDate && v.date ? diffDays(birthDate, v.date as string) : MISSING} · Lugar: ${fieldText(rec, "deathPlace")}.`,
        `Causa básica: ${fieldText(rec, "deathCause")}${v.deathImmediate ? ` · Causa inmediata: ${String(v.deathImmediate)}` : ""}${v.autopsy ? ` · Autopsia: ${fieldText(rec, "autopsy")}` : ""}.`,
      ]
    : [
        "10. CONDICIÓN AL EGRESO",
        `Condición: ${fieldText(rec, "condition")}${v.destination ? ` (${String(v.destination)})` : ""}${fieldIs(rec, "condition", "Derivado a otra institución") && v.transferReason ? ` · Motivo: ${String(v.transferReason)}` : ""} | Peso: ${valOrMissing(v.weightG, "g")} | Talla: ${valOrMissing(v.lengthCm, "cm")} | PC: ${valOrMissing(v.hcCm, "cm")}.`,
        `Alimentación: ${fieldText(rec, "feeding")} | Oxígeno domiciliario: ${fieldText(rec, "homeO2")}.`,
        `Pesquisas: FEI ${fieldText(rec, "screenFei")} · OEA ${fieldText(rec, "screenOea")} · Oximetría ${fieldText(rec, "screenOximetry")} · Reflejo rojo ${fieldText(rec, "screenRedReflex")}.`,
        `Vacunas: BCG ${fieldText(rec, "vacBcg")} · Hepatitis B ${fieldText(rec, "vacHbv")}.`,
      ];

  // Resumen sin alta: diagnósticos de ingreso más los agregados por sistema; sin egreso ni indicaciones.
  const sumSys = cutDate
    ? systemDiagnoses(
        rec,
        admDx.map((code) => dxInfo(rec, code).cie),
      )
    : [];
  const summaryDx = cutDate
    ? [
        "10. DIAGNÓSTICOS AL CORTE",
        admDx.length
          ? `De ingreso: ${admDx.map((code) => lookupDx(rec, code)).join("; ")}.`
          : "De ingreso: sin diagnósticos consignados.",
        ...(sumSys.length
          ? [
              "Durante la internación, por sistema:",
              ...sumSys.map((g) => `- ${g.system}: ${g.items.map(sysDxText).join("; ")}.`),
            ]
          : ["Durante la internación: sin diagnósticos agregados."]),
      ]
    : [];
  const legend = cutDate
    ? `Paciente internado al ${fmtDate(cutDate)}. Este resumen no constituye epicrisis ni alta.`
    : "";
  // Las preguntas sí/no no tienen fecha: con un corte anterior a hoy se avisa que muestran lo último cargado.
  const pastCut =
    cutDate && summary && cutDate < summary.today
      ? "Los registros con fecha se cuentan hasta el corte; las respuestas sin fecha (por ejemplo, NEC, anticonvulsivantes o dilatación ventricular) muestran lo último cargado."
      : "";

  return compactLines([
    cutDate
      ? "RESUMEN DE INTERNACIÓN · UNIDAD DE NEONATOLOGÍA"
      : "EPICRISIS NEONATAL · UNIDAD DE NEONATOLOGÍA",
    ...(cutDate ? [legend] : []),
    ...(pastCut ? [pastCut] : []),
    "================================================================",
    "1. DATOS DEL PACIENTE Y DE LA HOSPITALIZACIÓN",
    `Paciente: ${rec.fullName} | ID: ${rec.code} | HC: ${valOrMissing(v.hc)} | Sexo: ${sexLabel(v.sex)}`,
    `EG: ${fmtGa(v.gaWeeks, v.gaDays)}${num(v.gaWeeks) !== null ? " sem" : ""} | Peso al nacer: ${fmtWeight(v.birthWeight)} | ${cutDate ? "Días de internación al corte" : "Estadía"}: ${v.admitDate || birthDate ? `${stay} días` : "Sin responder (falta fecha de ingreso)"}`,
    cutDate
      ? `Ingreso: ${valOrMissing(fmtDate(v.admitDate as string))} | Fecha de corte: ${fmtDate(cutDate)} | Procedencia: ${fieldText(rec, "origin")}`
      : `Ingreso: ${valOrMissing(fmtDate(v.admitDate as string))} | Egreso: ${valOrMissing(fmtDate(v.date as string))} | Procedencia: ${fieldText(rec, "origin")}`,
    "",
    "2. ANTECEDENTES PERINATALES",
    perinatal || " Sin antecedentes registrados.",
    "",
    "3. MOTIVO DE INGRESO Y EVOLUCIÓN INICIAL",
    ...admissionNarrative(rec).lines,
    "",
    "4. EVOLUCIÓN RESPIRATORIA",
    `Cobertura de cronología: ${r.complete ? "Completa hasta el corte" : "Incompleta"}.`,
    `SDR: ${fieldText(rec, "sdr")}${v.sdr === "Sí" ? ` (surfactante: ${valOrMissing(v.surfactantDoses, "dosis")}, ${fieldText(rec, "surfactantRoute")})` : ""}. Neumotórax: ${fieldText(rec, "pneumothorax")}.`,
    ...respLines,
    `DBP Jensen: ${r.jensen} | DBP Bancalari: ${r.bancalari}.`,
    "",
    "5. EVOLUCIÓN CARDIOVASCULAR",
    `Cardiopatía congénita: ${fieldText(rec, "cardio.chd")}${v["cardio.chd"] === "Sí" && !isEmpty(v["cardio.chdDetail"]) ? ` (${String(v["cardio.chdDetail"])})` : ""}. ${cardioTxt}.`,
    "",
    "6. EVOLUCIÓN INFECCIOSA",
    `Sepsis precoz: ${fieldText(rec, "earlySepsis")}${v.earlySepsis === "Sí" ? ` (${fieldText(rec, "earlySepsisCulture")}${v.earlySepsisGerm ? ", " + String(v.earlySepsisGerm) : ""})` : ""}.`,
    `Infecciones asociadas a cuidados: ${iaasTxt}`,
    vertical.length ? `Transmisión vertical: ${vertical.join(" · ")}.` : "",
    "",
    "7. EVOLUCIÓN NUTRICIONAL Y GASTROINTESTINAL",
    nutrLine,
    supplementsLine(v),
    `Peso mínimo: ${valOrMissing(v.minWeight, "g")}${!isEmpty(v.minWeightDay) ? ` (DDV ${String(v.minWeightDay)})` : ""}. NEC: ${fieldText(rec, "nec")}${v.nec === "Sí" ? ` (Bell ${fieldText(rec, "necStage")}; cirugía: ${fieldText(rec, "necSurgery")})` : ""}. Perforación intestinal espontánea: ${fieldText(rec, "sip")}.`,
    "",
    "8. EVOLUCIÓN NEUROLÓGICA Y OFTALMOLÓGICA",
    ...neuroLines(rec, `Neuroimagen: ${neuroTxt}.`),
    `ROP: ${rop.summary}.`,
    "",
    "9. ACCESOS VASCULARES Y OTRAS TERAPIAS",
    `Catéteres centrales: ${c.count ? `${c.count} episodios (${c.totalDays} días-catéter)` : "sin registros"}. Transfusiones: ${t.tx.length || "sin registros"}.`,
    `Procedimientos quirúrgicos: ${surgTxt}`,
    `Alteraciones metabólicas: ${metabTxt}.`,
    "",
    ...(cutDate
      ? summaryDx
      : [
          ...outcome,
          "",
          "11. DIAGNÓSTICOS DE EGRESO",
          (dxOut || "1. Sin diagnósticos consignados.") + sysOut,
          "",
          deceased ? "12. INDICACIONES" : "12. TRATAMIENTO E INDICACIONES AL ALTA",
          deceased ? valOrMissing(v.indications) : `Medicación: ${valOrMissing(v.medications)}`,
          deceased ? "" : `Indicaciones: ${valOrMissing(v.indications)}`,
        ]),
    "",
    "----------------------------------------------------------------",
    cutDate
      ? `Resumen generado por la aplicación al ${fmtDate(cutDate)}, sin validación médica. ${legend}`
      : "Borrador generado por la aplicación. Requiere revisión y validación médica antes de archivarse en la ficha.",
  ]);
}

// ---------------------------------------------------------------------------------------------
// Desfasaje: qué cambió en los datos desde que se generó el borrador (RF-07).

export type Snapshot = Record<string, string>;

const SNAPSHOT_LABELS: Record<string, string> = {
  sysDiagnoses: "Diagnósticos por sistema",
  diagnoses: "Diagnósticos de ingreso",
  indicationProfile: "Modelo de indicaciones",
  indicationAddons: "Complementos de indicaciones",
  indicationRespBlock: "Bloque respiratorio de las indicaciones",
  respEvents: "Eventos respiratorios",
  respCoverage: "Cobertura respiratoria",
  nutrEvents: "Eventos nutricionales",
  iaasEpisodes: "Episodios infecciosos",
  catheters: "Catéteres",
  ropExams: "Controles de ROP",
  metabEvents: "Alteraciones metabólicas",
  neuroImaging: "Neuroimagen y electrofisiología",
  cardioEvents: "Evaluación cardiovascular",
  jensen: "Clasificación DBP Jensen",
  nptDays: "Días de NPT",
  admissionNarrative: "Punto 3 (motivo de ingreso)",
};

const asText = (x: unknown) =>
  x === null || x === undefined ? "" : Array.isArray(x) ? x.join(",") : String(x);

/** Contenido de una cronología para el desfasaje: un cambio en cualquier evento cuenta (no solo cuántos). */
const eventSnapshot = (
  list: readonly NormalizedRecord[],
  keys: readonly string[] | ((r: NormalizedRecord) => readonly string[]),
) =>
  JSON.stringify(
    list.map((r) => (typeof keys === "function" ? keys(r) : keys).map((k) => (isEmpty(r[k]) ? "" : r[k]))),
  );

export function admissionSnapshot(rec: ClinicalRecord): Snapshot {
  const snap: Snapshot = {};
  for (const sec of ADMISSION_SECTIONS) for (const f of sec.fields) snap[f.key] = asText(rec.values[f.key]);
  snap.diagnoses = rec.diagnoses.join(",");
  snap.indicationProfile = rec.indicationProfile ?? "";
  snap.indicationAddons = (rec.indicationAddons ?? []).join(",");
  snap.indicationRespBlock = rec.indicationRespBlock ?? "";
  return snap;
}

export function epicrisisSnapshot(rec: ClinicalRecord, asOf: string): Snapshot {
  const s = stayInput(rec, asOf);
  const r = deriveRespiratory(rec.timelines.resp as unknown as RespEvent[], rec.coverage.resp as Coverage, s);
  const n = deriveNutrition(rec.timelines.nutr as never, rec.coverage.nutr as Coverage, s);
  const snap: Snapshot = {
    respEvents: String(r.eventCount),
    respCoverage: rec.coverage.resp ?? "",
    jensen: r.jensen,
    nptDays: String(n.nptDays),
    nutrEvents: String(rec.timelines.nutr.length),
    iaasEpisodes: String(rec.timelines.iaas.length),
    catheters: String(rec.timelines.cath.length),
    ropExams: String(rec.timelines.rop.length),
    metabEvents: eventSnapshot(rec.timelines.metab, [
      "date",
      "alteration",
      "bolus",
      "flowUp",
      "glucagon",
      "insulin",
      "labValue",
    ]),
    cardioEvents: eventSnapshot(rec.timelines.cardio, [
      "date",
      "echo",
      "dap",
      "dapTx",
      "dapCycle",
      "dapInvasive",
      "ventDysf",
      "htp",
      "dva",
      "dvaDrugs",
    ]),
    // El resultado del EEG se agrega solo a los estudios que lo tienen: así una foto anterior al corte 3
    // de la tercera tanda sigue siendo igual si no cambió nada.
    neuroImaging: eventSnapshot(rec.timelines.neuroimg, (r) => [
      "date",
      "type",
      "usFinding",
      "mriFinding",
      "ctFinding",
      ...(ELECTRO_TYPES.includes(String(r.type ?? "")) ? ["eegFinding"] : []),
    ]),
    sysDiagnoses: systemDiagnoses(rec)
      .map((g) => `${g.system}: ${g.items.map(sysDxText).join("; ")}`)
      .join(" | "),
    // Punto 3: avisa si se firmó o enmendó el ingreso, o si cambiaron los datos del párrafo.
    admissionNarrative: (() => {
      const nar = admissionNarrative(rec);
      const sa = rec.signedAdmission;
      return nar.source === "ingreso"
        ? `copiado del ingreso firmado el ${fmtDate(sa?.signedAt)}`
        : nar.lines.join(" ");
    })(),
  };
  for (const sec of [...HOSPITALIZATION_SECTIONS, ...DISCHARGE_SECTIONS])
    for (const f of sec.fields) snap[f.key] = asText(rec.values[f.key]);
  return snap;
}

/**
 * Valor de la foto llevado al formato actual. «Sin cirugía» pasó a «Sin dispositivo» (docs/13 PED-29): la
 * foto de un documento firmado no se reescribe, se interpreta acá para no marcar un cambio que no hubo.
 */
const snapshotValue = (key: string, v: string | undefined) =>
  key === "neuro.hydroSurgery" && v === "Sin cirugía" ? "Sin dispositivo" : (v ?? "");

export type DraftDiff = { field: string; label: string; prev: string; curr: string };

/** Campos cuyo valor cambió desde el snapshot del borrador. */
export function computeDraftDiff(previous: Snapshot | null, current: Snapshot): DraftDiff[] {
  if (!previous) return [];
  return (
    Object.keys(current)
      // Un dato que la foto del borrador no tenía (p. ej. una cronología del corte 3) no es un cambio:
      // un documento firmado antes no queda desfasado por un cambio de formato.
      .filter((k) => k in previous)
      .filter((k) => snapshotValue(k, previous[k]) !== (current[k] ?? ""))
      .map((k) => ({
        field: k,
        label: SNAPSHOT_LABELS[k] ?? FIELD_BY_KEY.get(k)?.label ?? k,
        prev: previous[k] || MISSING,
        curr: current[k] || MISSING,
      }))
  );
}

/** Al regenerar, conserva las líneas «Etiqueta: valor» que el profesional ya completó. */
export function carryOverCompletedFields(prevText: string | null, nextText: string): string {
  if (!prevText) return nextText;
  const completed: Record<string, string> = {};
  for (const line of prevText.split("\n")) {
    const m = /^([^:\n]+):\s*(.+)$/.exec(line);
    if (m && !m[2]!.includes(PLACEHOLDER)) completed[m[1]!.trim()] = line;
  }
  return nextText
    .split("\n")
    .map((line) => {
      const m = /^([^:\n]+):\s*_____\s*$/.exec(line);
      return m && completed[m[1]!.trim()] ? completed[m[1]!.trim()]! : line;
    })
    .join("\n");
}

/** Marcadores sin completar: impiden firmar (RF-08). */
export function pendingPlaceholders(text: string): string[] {
  return text
    .split("\n")
    .filter((l) => l.includes(PLACEHOLDER))
    .map((l) => l.split(":")[0]!.trim());
}

/**
 * Fecha a la que se calcula la epicrisis: la del egreso efectivo o, mientras se prepara el alta, la
 * fecha de egreso cargada (la maqueta usaba hoy hasta firmar). Sin fecha cargada, hoy.
 */
export function epicrisisAsOf(rec: ClinicalRecord, today: string): string {
  const d = rec.values.date;
  return rec.dischargeDate ?? (typeof d === "string" && d ? d : today);
}

/** Foto actual de los datos que resume cada documento (para el aviso de desfasaje). */
export function currentSnapshot(
  kind: "admission" | "epicrisis",
  rec: ClinicalRecord,
  today: string,
): Snapshot {
  return kind === "epicrisis" ? epicrisisSnapshot(rec, epicrisisAsOf(rec, today)) : admissionSnapshot(rec);
}

/** Lo que impide firmar la epicrisis (maqueta epicrisisMissingItems). */
export function epicrisisMissingItems(rec: ClinicalRecord, text: string): string[] {
  const missing: string[] = [];
  if (isEmpty(rec.values.date)) missing.push("fecha de egreso");
  if (isEmpty(rec.values.condition)) missing.push("condición al egreso");
  if (text.includes(PLACEHOLDER)) missing.push("completar los espacios _____ del texto");
  return missing;
}

/**
 * Variables núcleo del egreso que siguen sin respuesta (no impiden firmar; quedan como deuda de
 * registro). Como la maqueta, solo una vez cerrada la internación.
 */
export function epicrisisUnanswered(rec: ClinicalRecord): { key: string; label: string }[] {
  if (rec.status === "hospitalizado" || rec.status === "ingreso_incompleto") return [];
  const ctx = { ...clinicalContext(rec.values), ...timelineContext(rec.timelines) };
  return DISCHARGE_SECTIONS.flatMap((sec) => sec.fields)
    .filter(
      (f) =>
        f.core &&
        fieldVisible(rec.values, f, ctx) &&
        isEmpty(rec.values[f.key]) &&
        f.key !== "date" &&
        f.key !== "condition",
    )
    .map((f) => ({ key: f.key, label: f.label }));
}
