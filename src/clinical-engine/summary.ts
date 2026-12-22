import {
  deriveCatheters,
  deriveNutrition,
  deriveRespiratory,
  deriveRopWorst,
  stayDays,
  type Coverage,
  type RespEvent,
} from "./hospitalization";
import { fieldText, type ClinicalRecord } from "./record";
import { stayInput } from "./drafts";
import { num } from "./format";
import {
  deriveCardio,
  deriveElectro,
  deriveMetabolic,
  deriveNeuroImaging,
  priorAnswer,
} from "./event-systems";
import { appliesTo, HOSPITALIZATION_TABS, isActive, tabProgress } from "./unit";

// Resumen de la internación (maqueta/app.js heSummaryHtml): una tarjeta por sistema con su estado y
// los datos clave, y alertas que llevan a la pestaña.

export type SummaryCard = {
  tab: string;
  label: string;
  state: { text: string; tone: "na" | "warn" | "ok" };
  facts: string[];
};

export type SummaryAlert = { text: string; tab: string };

/** Modalidad del último cambio respiratorio (actual o al egreso). */
export function respCurrent(rec: ClinicalRecord): string | null {
  const ev = [...rec.timelines.resp].sort((a, b) => Number(a.day) - Number(b.day));
  const m = ev.at(-1)?.modality;
  return typeof m === "string" ? m : null;
}

export function hospitalizationSummary(
  rec: ClinicalRecord,
  asOf: string,
  epicrisis: { validated: boolean } | null,
): { cards: SummaryCard[]; alerts: SummaryAlert[] } {
  const s = stayInput(rec, asOf);
  const t = rec.timelines;
  const v = rec.values;
  const resp = deriveRespiratory(t.resp as unknown as RespEvent[], rec.coverage.resp as Coverage, s);
  const nutr = deriveNutrition(t.nutr as never, rec.coverage.nutr as Coverage, s);
  const cath = deriveCatheters(t.cath as never, s);
  const rop = deriveRopWorst(t.rop as never, v.gaWeeks, v.birthWeight);
  const active = isActive(rec);
  const ans = (key: string) => fieldText(rec, key, "sin responder");
  const cv = deriveCardio(rec);
  const ni = deriveNeuroImaging(rec);
  const eeg = deriveElectro(rec);
  const metab = deriveMetabolic(rec);
  const priorEcho = priorAnswer(rec, "cardio.echo");
  const priorUs = priorAnswer(rec, "neuro.usDone");

  const facts: Record<string, string[]> = {
    respiratorio: [
      `Soporte ${active ? "actual" : "al egreso"}: ${respCurrent(rec) ?? "sin registro"}`,
      `Oxígeno ${resp.totals.o2} d · VMC ${resp.totals.vmc} d`,
      `DBP (Jensen): ${resp.jensen}`,
    ],
    cardio: [
      `Ecocardiogramas: ${cv.echoCount || (priorEcho ? `0 (antes: realizado ${priorEcho})` : "0")}`,
      `Ductus: ${cv.dap || "sin responder"}${cv.dap === "Sí" && cv.cyclesKnown ? ` · ${cv.cycles} ciclo(s)` : ""}`,
    ],
    infeccioso: [`Sepsis precoz: ${ans("earlySepsis")}`, `IAAS: ${t.iaas.length} episodio(s)`],
    nutricion: [
      `Parenteral: ${nutr.nptDays} d`,
      `100 cc/kg/día: ${nutr.day100cc !== null ? `día ${nutr.day100cc}` : "aún no"}`,
      `NEC: ${ans("nec")}`,
    ],
    prematurez: [`ROP: ${rop.summary}`, `Quincenales: ${ans("biweeklyLabs")}`],
    neuro: [
      `Neuroimagen: ${
        ni.count
          ? `${ni.count} estudio(s)${ni.worstUs ? ` · peor ecografía: ${ni.worstUs}` : ""}`
          : priorUs
            ? `sin estudios (antes: ecografía realizada ${priorUs})`
            : "sin estudios"
      }`,
      ...(eeg.count
        ? [
            `Electrofisiología: ${eeg.count} estudio(s) · crisis eléctricas: ${eeg.seizures || "sin informar"}`,
          ]
        : []),
      `Apneas: ${ans("neuro.apnea")}`,
    ],
    metabolico: [
      `Eventos: ${metab.count}${metab.count ? ` (${metab.summary})` : ""}`,
      `Hipoglucemia: ${metab.hypoEver || "sin responder"}`,
    ],
    hemato: [
      `Grupo RN / madre: ${ans("rnBloodGroup")} / ${ans("motherBloodGroup")}`,
      `Transfusiones: ${t.tx.length}`,
      `Hiperbilirrubinemia: ${ans("hyperbili")}${
        v.hyperbili === "Sí" && v.phototherapy === "Sí"
          ? ` · fototerapia${v.phototherapyType ? " " + String(v.phototherapyType).toLowerCase() : ""}`
          : ""
      }`,
    ],
    accesos: [`${cath.count} catéter(es) · ${cath.totalDays} días-catéter`],
    procedimientos: [`Cirugías: ${t.surg.length}`],
    epicrisis: [
      epicrisis?.validated
        ? "Epicrisis firmada"
        : active
          ? "Se completa al dar el alta"
          : "Epicrisis sin firmar",
      ...(v.condition ? [`Condición: ${fieldText(rec, "condition")}`] : []),
    ],
  };

  const alerts: SummaryAlert[] = [];
  if (!resp.complete && num(v.gaWeeks) !== null)
    alerts.push({ text: "Cronología respiratoria abierta", tab: "respiratorio" });
  if (!active && !epicrisis?.validated) alerts.push({ text: "Epicrisis sin firmar", tab: "epicrisis" });

  const cards = HOSPITALIZATION_TABS.map((tab): SummaryCard => {
    const na = !appliesTo(rec, tab.applies, asOf);
    const prog = na ? null : tabProgress(rec, tab.id, asOf);
    const state: SummaryCard["state"] = na
      ? { text: "No aplica", tone: "na" }
      : prog!.later
        ? { text: "Al alta", tone: "na" }
        : prog!.missing
          ? { text: `${prog!.missing} sin responder`, tone: "warn" }
          : { text: "Completo", tone: "ok" };
    return { tab: tab.id, label: tab.label, state, facts: na ? [] : (facts[tab.id] ?? []) };
  });
  return { cards, alerts };
}

/** Días de internación hasta hoy o al egreso. */
export function hospitalizationDays(rec: ClinicalRecord, asOf: string): number {
  return stayDays(stayInput(rec, asOf));
}
