import { FIELD_BY_KEY, fieldVisible, type FieldValue } from "@/clinical-schema";
import { timelineContext } from "./context";
import { deriveElectro } from "./event-systems";
import { fmtDate, num } from "./format";
import { fieldText, type ClinicalRecord } from "./record";

// Evolución neurológica (docs/13 PED-26 a PED-30, portado de maqueta/engine.js): frases fijas, en el
// orden que pidió el servicio y solo con lo registrado. Lo no respondido dice «sin responder»; la rama
// que no aplica no se escribe.

const NONE = "sin responder";
const text = (v: FieldValue | undefined) => (typeof v === "string" ? v.trim() : "");
const items = (v: FieldValue | undefined): readonly string[] => (Array.isArray(v) ? (v as string[]) : []);
const unique = (xs: readonly string[]) => [...new Set(xs)];
const joinAnd = (xs: readonly string[]) =>
  xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs.at(-1)}`;

/**
 * Anticonvulsivantes: los usados en orden y sin repetir, y los que quedan. Un «Otro» que queda toma el
 * nombre del «Otro» usado. «unlisted»: queda uno que no figura entre los usados (se avisa, no se corrige).
 */
export function deriveAnticonvulsants(values: ClinicalRecord["values"]) {
  const seizures = values["neuro.seizures"] === "Sí";
  const slots = seizures
    ? [1, 2, 3]
        .map((k) => ({ drug: text(values[`neuro.acd${k}`]), other: text(values[`neuro.acd${k}Other`]) }))
        .filter((s) => s.drug)
    : [];
  const name = (s: { drug: string; other: string }) =>
    s.drug === "Otro" ? s.other || "otro (sin especificar)" : s.drug.toLowerCase();
  const final = seizures ? items(values["neuro.acdFinal"]) : [];
  const kept = final.filter((d) => d !== "Ninguno");
  return {
    used: unique(slots.map(name)),
    answered: final.length > 0,
    none: final.includes("Ninguno"),
    kept: unique(
      kept.flatMap((drug) => {
        const same = slots.filter((s) => s.drug === drug);
        return same.length ? same.map(name) : [name({ drug, other: "" })];
      }),
    ),
    unlisted: kept.filter((d) => !slots.some((s) => s.drug === d)),
  };
}

function hypothermiaLine({ values: v }: ClinicalRecord): string {
  if (v["neuro.therapeuticHypothermia"] !== "Sí") return "";
  const rewarming = text(v["neuro.rewarming"]);
  const detail = text(v["neuro.rewarmingDetail"]);
  const duration = text(v["neuro.hypoDuration"]);
  const tail = rewarming
    ? `recalentamiento ${rewarming.toLowerCase()}${detail ? ` (${detail})` : ""}`
    : `recalentamiento: ${NONE}`;
  if (duration.startsWith("Completa")) {
    const head = "Recibe hipotermia terapéutica durante 72 h según protocolo";
    return rewarming === "Sin complicaciones"
      ? `${head}, con recalentamiento sin complicaciones.`
      : `${head}; ${tail}.`;
  }
  if (duration.startsWith("Interrumpida"))
    return `Recibe hipotermia terapéutica, interrumpida antes de las 72 h (motivo: ${text(v["neuro.hypoStopReason"]) || NONE}); ${tail}.`;
  return `Recibe hipotermia terapéutica (duración: ${NONE}); ${tail}.`;
}

function electroLine(rec: ClinicalRecord): string {
  const { count, list } = deriveElectro(rec);
  if (!count) return "";
  const studies = list.map(
    (r) =>
      `${String(r.type)} (${r.date ? fmtDate(String(r.date)) : "sin fecha"}): ${String(r.eegFinding || "resultado sin responder").toLowerCase()}`,
  );
  return `Estudios electrofisiológicos: ${studies.join("; ")}.`;
}

function seizuresLine({ values }: ClinicalRecord): string {
  if (values["neuro.seizures"] !== "Sí") return "";
  const a = deriveAnticonvulsants(values);
  const head = a.used.length
    ? `Convulsiones tratadas con ${joinAnd(a.used)}`
    : `Convulsiones: Sí (anticonvulsivantes: ${NONE})`;
  const tail = !a.answered
    ? `fármaco que queda: ${NONE}`
    : a.none
      ? "queda sin anticonvulsivantes"
      : `queda con ${joinAnd(a.kept)}`;
  return `${head}; ${tail}.`;
}

function ventricularLine(rec: ClinicalRecord): string {
  const v = rec.values;
  if (!fieldVisible(v, FIELD_BY_KEY.get("neuro.hydrocephalus")!, timelineContext(rec.timelines))) return "";
  const head = `Dilatación ventricular posthemorrágica: ${fieldText(rec, "neuro.hydrocephalus")}`;
  if (v["neuro.hydrocephalus"] !== "Sí") return `${head}.`;
  const count = num(v["neuro.evacTapsCount"]);
  const taps =
    v["neuro.evacTaps"] === "Sí"
      ? count === null
        ? `sí, cantidad ${NONE}`
        : String(count)
      : (text(v["neuro.evacTaps"]) || NONE).toLowerCase();
  const treatment = joinAnd(items(v["neuro.hydroSurgery"]).map((t) => t.toLowerCase())) || NONE;
  return `${head} (punciones evacuadoras: ${taps}; tratamiento: ${treatment}).`;
}

/** Líneas neurológicas de la sección 8 de la epicrisis y del resumen. «neuroimaging» es la de imágenes. */
export function neuroLines(rec: ClinicalRecord, neuroimaging: string): string[] {
  const status = [
    ["Apneas", "neuro.apnea"],
    ["Hipotermia terapéutica", "neuro.therapeuticHypothermia"],
    ["Convulsiones", "neuro.seizures"],
  ] as const;
  return [
    // Con «Sí», hipotermia y convulsiones tienen su propia frase.
    `${status
      .filter(([, key]) => key === "neuro.apnea" || rec.values[key] !== "Sí")
      .map(([label, key]) => `${label}: ${fieldText(rec, key)}`)
      .join(" | ")}.`,
    hypothermiaLine(rec),
    electroLine(rec),
    seizuresLine(rec),
    neuroimaging,
    ventricularLine(rec),
  ].filter(Boolean);
}
