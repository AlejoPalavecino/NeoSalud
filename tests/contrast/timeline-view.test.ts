import { describe, expect, it } from "vitest";
import { sortedTimeline, TIMELINE_COLUMNS, timelineDerived } from "@/clinical-engine/timeline-view";
import { TIMELINE_IDS } from "@/clinical-schema/timelines";
import { maqueta, preparedPatients, toRecord } from "./records";

// Contraste con la maqueta: celdas de las tablas de cronologías (maqueta/timelines.js «columns»),
// orden (tlSortKey) y franja de datos calculados (timelineDerivedHtml) para los 30 pacientes.

/* eslint-disable @typescript-eslint/no-explicit-any */
const REF_DATE = "2026-11-22";
const ENG = maqueta.engine;
const TL = maqueta.timelines;
const isActive = (p: any) => p.status === "hospitalizado" || p.status === "ingreso_incompleto";

function tlSortKey(r: any) {
  const d = r.day !== undefined ? r.day : r.insertDay;
  return (
    (d === "" || d === undefined ? 1e9 : Number(d)) + (r.time ? Number(r.time.replace(":", "")) / 1e5 : 0)
  );
}

function mDerived(kind: string, p: any): [string, string][] {
  const ev = [...(p.hosp.respEvents || [])].sort((a: any, b: any) => a.day - b.day);
  const current = ev.length ? ev[ev.length - 1].modality : null;
  if (kind === "resp") {
    const r = ENG.deriveRespiratory(p);
    return [
      [isActive(p) ? "Soporte actual" : "Soporte al egreso", current || "Sin registro"],
      ["Oxígeno", `${r.totals.o2} d`],
      ["CPAP", `${r.totals.cpap} d`],
      ["VNI", `${r.totals.vni} d`],
      ["VMC", `${r.totals.vmc} d`],
      ["VAFO", `${r.totals.vafo} d`],
      ["iNO", `${r.totals.ino} d`],
      ["Cánula bajo / alto flujo", `${r.totals.cn} / ${r.totals.cnaf} d`],
      ["FiO₂ máx. 24 h", r.maxFio224 ? `${r.maxFio224}%` : "Sin dato"],
      ["O₂ al día 28", r.o2Day28],
      ["O₂ a las 36 sem", r.o2At36w],
      ["DBP Jensen (calculada)", r.jensen],
      ["DBP Bancalari (calculada)", r.bancalari],
    ];
  }
  if (kind === "nutr") {
    const n = ENG.deriveNutrition(p);
    return [
      ["Días de parenteral", `${n.nptDays} d`],
      ["Inicio enteral", n.enteralStartDay !== null ? `día ${n.enteralStartDay}` : "Sin dato"],
      [
        "Inició con leche materna",
        n.startedHumanMilk === null ? "Sin dato" : n.startedHumanMilk ? "Sí" : "No",
      ],
      ["100 cc/kg/día", n.day100cc !== null ? `día ${n.day100cc}` : "Aún no"],
      ["Fortificación", n.fortificationDay !== null ? `día ${n.fortificationDay}` : "No"],
      ["Probióticos", n.probioticsDay !== null ? `día ${n.probioticsDay}` : "Sin registro"],
    ];
  }
  if (kind === "cath") {
    const c = ENG.deriveCatheters(p);
    return [
      ["Días-catéter", `${c.totalDays} d`],
      ["CVU", `${c.byType.CVU} d`],
      ["CAU", `${c.byType.CAU} d`],
      ["PICC", `${c.byType.PICC} d`],
      ["CVC", `${c.byType.CVC} d`],
    ];
  }
  if (kind === "rop") return [["Peor resultado", ENG.deriveRopWorst(p).summary]];
  if (kind === "iaas") {
    const eps = p.hosp.iaasEpisodes || [];
    return [
      ["Episodios", String(eps.length)],
      ["Sepsis tardía", eps.some((e: any) => e.syndrome === "Sepsis") ? "Sí" : "No"],
      ["Asociadas a catéter", String(eps.filter((e: any) => e.catheterRelated === "Sí").length)],
    ];
  }
  if (kind === "tx") return [["Transfusiones", String((p.hosp.transfusions || []).length)]];
  return [["Cirugías", String((p.hosp.surgeries || []).length)]];
}

/**
 * Diferencia deliberada: la maqueta mostraba «No» (sin fortificación, sin sepsis tardía) aunque la
 * cronología estuviera incompleta. El producto no deduce un «No» que podría ser falso.
 */
function allowMissingInsteadOfNo(ours: [string, string][], theirs: [string, string][]) {
  return ours.map(([l, v], i) =>
    v === "Sin registro" && theirs[i]?.[1] === "No" && ["Fortificación", "Sepsis tardía"].includes(l)
      ? ([l, "No"] as [string, string])
      : ([l, v] as [string, string]),
  );
}

const LIST: Record<string, string> = {
  resp: "respEvents",
  nutr: "nutrEvents",
  iaas: "iaasEpisodes",
  cath: "catheters",
  tx: "transfusions",
  rop: "ropExams",
  surg: "surgeries",
};

describe("contraste con la maqueta: tablas y franjas de las cronologías", () => {
  it.each(preparedPatients().map((p) => [p.id, p] as const))("%s", (_id, p) => {
    const rec = toRecord(p);
    const ctx = { birthDate: p.birthDate || null, dischargeDate: p.dischargeDate || null, asOf: REF_DATE };
    for (const kind of TIMELINE_IDS) {
      const theirs = [...(p.hosp[LIST[kind]!] || [])].sort((a: any, b: any) => tlSortKey(a) - tlSortKey(b));
      const ours = sortedTimeline(rec.timelines[kind]);
      expect(
        ours.map((r) => r.id),
        `${kind} orden`,
      ).toEqual(theirs.map((r: any) => r.id));
      const cols = TL.TIMELINES[kind].columns;
      expect(
        TIMELINE_COLUMNS[kind].map(([h]) => h),
        `${kind} encabezados`,
      ).toEqual(cols.map(([h]: any) => h));
      ours.forEach((r, i) => {
        expect(
          TIMELINE_COLUMNS[kind].map(([, fn]) => fn(r, ctx)),
          `${kind} fila ${i}`,
        ).toEqual(cols.map(([, fn]: any) => fn(theirs[i], p)));
      });
      const derived = timelineDerived(kind, rec, REF_DATE);
      const m = mDerived(kind, p);
      expect(allowMissingInsteadOfNo(derived, m), `${kind} franja`).toEqual(m);
    }
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
