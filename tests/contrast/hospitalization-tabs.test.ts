import { describe, expect, it } from "vitest";
import { hospitalizationSummary } from "@/clinical-engine/summary";
import { appliesTo, HOSPITALIZATION_TABS, shownPanels, tabProgress } from "@/clinical-engine/unit";
import { SCREENING_SECTION } from "./pending-maqueta";
import { maqueta, preparedPatients, toRecord } from "./records";

// Contraste con la maqueta (maqueta/app.js appliesTo, tabSections, tabProgress y los registros que
// habilita cada pregunta): mismo avance por pestaña para los 30 pacientes ficticios.
// Se portan aquí las funciones de app.js porque ese archivo depende del DOM y no se carga en Node.

/* eslint-disable @typescript-eslint/no-explicit-any */
const REF_DATE = "2026-11-22";
const ENG = maqueta.engine;
const SCHEMA = maqueta.schema;
const isActive = (p: any) => p.status === "hospitalizado" || p.status === "ingreso_incompleto";

function mAppliesTo(p: any, ctx?: string) {
  if (!ctx) return true;
  const ga = ENG.num(p.gaWeeks);
  const bw = ENG.num(p.birthWeight);
  if (ctx === "lt36")
    return ga !== null && ga < 36 && (!isActive(p) || ga + ENG.getPatientStayDays(p) / 7 >= 36);
  if (ctx === "preterm") return (ga !== null && ga < 32) || (bw !== null && bw < 1500);
  return true;
}

function mTabProgress(p: any, tabId: string) {
  if (tabId === "epicrisis" && isActive(p)) return { total: 0, missing: 0, later: true };
  // Las pesquisas se cuentan donde las tiene hoy el producto, el egreso (ver pending-maqueta.ts).
  const screening = SCHEMA.HOSP_SECTIONS.filter((s: any) => s.id === SCREENING_SECTION);
  const sections =
    tabId === "epicrisis"
      ? [...SCHEMA.DISCHARGE_SECTIONS, ...screening]
      : SCHEMA.HOSP_SECTIONS.filter(
          (s: any) => s.tab === tabId && !screening.includes(s) && mAppliesTo(p, s.applies),
        );
  const fields = sections
    .flatMap((s: any) => s.fields)
    .filter((f: any) => f.core && SCHEMA.conditionMet(p, f));
  const filled = fields.filter((f: any) => SCHEMA.readField(p, f) !== "").length;
  return { total: fields.length, missing: fields.length - filled, later: false };
}

/** maqueta heSummaryHtml: datos clave de cada tarjeta y alertas. */
function mSummary(p: any) {
  const resp = ENG.deriveRespiratory(p);
  const nutr = ENG.deriveNutrition(p);
  const cath = ENG.deriveCatheters(p);
  const rop = ENG.deriveRopWorst(p);
  const h = p.hosp;
  const val = (v: any, alt = "sin responder") => (v === "" || v === undefined || v === null ? alt : v);
  const ev = [...(h.respEvents || [])].sort((a: any, b: any) => a.day - b.day);
  const current = ev.length ? ev[ev.length - 1].modality : null;
  const facts: Record<string, string[]> = {
    respiratorio: [
      `Soporte ${isActive(p) ? "actual" : "al egreso"}: ${val(current, "sin registro")}`,
      `Oxígeno ${resp.totals.o2} d · VMC ${resp.totals.vmc} d`,
      `DBP (Jensen): ${resp.jensen}`,
    ],
    cardio: (() => {
      const cv = ENG.deriveCardio(p);
      return [
        `Ecocardiogramas: ${cv.echoCount || (h.cardio && h.cardio.echo ? `0 (antes: realizado ${h.cardio.echo})` : "0")}`,
        `Ductus: ${val(cv.dap)}${cv.dap === "Sí" && cv.cyclesKnown ? ` · ${cv.cycles} ciclo(s)` : ""}`,
      ];
    })(),
    infeccioso: [
      `Sepsis precoz: ${val(h.earlySepsis)}`,
      `IAAS: ${(h.iaasEpisodes || []).length} episodio(s)`,
    ],
    nutricion: [
      `Parenteral: ${nutr.nptDays} d`,
      `100 cc/kg/día: ${nutr.day100cc !== null ? `día ${nutr.day100cc}` : "aún no"}`,
      `NEC: ${val(h.nec)}`,
    ],
    prematurez: [`ROP: ${rop.summary}`, `Quincenales: ${val(h.biweeklyLabs)}`],
    neuro: (() => {
      const ni = ENG.deriveNeuroImaging(p);
      return [
        `Neuroimagen: ${ni.count ? `${ni.count} estudio(s)${ni.worstUs ? ` · peor ecografía: ${ni.worstUs}` : ""}` : h.neuro && h.neuro.usDone ? `sin estudios (antes: ecografía realizada ${h.neuro.usDone})` : "sin estudios"}`,
        ...(ENG.deriveElectro(p).count
          ? [
              `Electrofisiología: ${ENG.deriveElectro(p).count} estudio(s) · crisis eléctricas: ${ENG.deriveElectro(p).seizures || "sin informar"}`,
            ]
          : []),
        `Apneas: ${val(h.neuro && h.neuro.apnea)}`,
      ];
    })(),
    metabolico: (() => {
      const m = ENG.deriveMetabolic(p);
      return [`Eventos: ${m.count}${m.count ? ` (${m.summary})` : ""}`, `Hipoglucemia: ${val(m.hypoEver)}`];
    })(),
    hemato: [
      `Grupo RN / madre: ${val(h.rnBloodGroup)} / ${val(h.motherBloodGroup)}`,
      `Transfusiones: ${(h.transfusions || []).length}`,
      `Hiperbilirrubinemia: ${val(h.hyperbili)}${h.hyperbili === "Sí" && h.phototherapy === "Sí" ? ` · fototerapia${h.phototherapyType ? " " + h.phototherapyType.toLowerCase() : ""}` : ""}`,
    ],
    accesos: [`${cath.count} catéter(es) · ${cath.totalDays} días-catéter`],
    procedimientos: [`Cirugías: ${(h.surgeries || []).length}`],
    epicrisis: [
      p.epicrisisDraft.validated
        ? "Epicrisis firmada"
        : isActive(p)
          ? "Se completa al dar el alta"
          : "Epicrisis sin firmar",
      p.discharge.condition ? `Condición: ${p.discharge.condition}` : null,
    ].filter(Boolean) as string[],
  };
  const alerts: string[] = [];
  if (!resp.complete && ENG.num(p.gaWeeks) !== null) alerts.push("Cronología respiratoria abierta");
  if (!isActive(p) && !p.epicrisisDraft.validated) alerts.push("Epicrisis sin firmar");
  return { facts, alerts };
}

describe("contraste con la maqueta: pestañas de internación", () => {
  it.each(preparedPatients().map((p) => [p.id, p] as const))("%s", (_id, p) => {
    const rec = toRecord(p);
    for (const t of HOSPITALIZATION_TABS) {
      expect(appliesTo(rec, t.applies, REF_DATE), `${t.id} aplica`).toBe(mAppliesTo(p, t.applies));
      expect(tabProgress(rec, t.id, REF_DATE), `${t.id} avance`).toEqual(mTabProgress(p, t.id));
      const shown = (t.panels ?? []).filter((x) => !x.when || p.hosp[x.when] === "Sí").map((x) => x.id);
      expect(
        shownPanels(rec, t).map((x) => x.id),
        `${t.id} registros`,
      ).toEqual(shown);
    }
    // Resumen (la epicrisis firmada llega en la etapa 5: se compara con el estado de la maqueta).
    const ours = hospitalizationSummary(rec, REF_DATE, { validated: Boolean(p.epicrisisDraft.validated) });
    const m = mSummary(p);
    expect(ours.alerts.map((a) => a.text)).toEqual(m.alerts);
    for (const c of ours.cards)
      if (c.state.tone !== "na" || c.tab === "epicrisis") expect(c.facts, c.tab).toEqual(m.facts[c.tab]);
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
