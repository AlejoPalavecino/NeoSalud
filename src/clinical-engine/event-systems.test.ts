import { describe, expect, it } from "vitest";
import { TIMELINE_IDS, type TimelineId } from "@/clinical-schema/timelines";
import { deriveCardio, deriveMetabolic, deriveNeuroImaging } from "./event-systems";
import type { ClinicalRecord } from "./record";
import { timelineLegacyNote } from "./timeline-view";
import { timelineIssues, type NormalizedRecord } from "./timelines";

// Derivadas de las cronologías de MEC-B (docs/12 corte 3). Mismos casos ficticios que
// maqueta/tests/verificar-cronologias.js, más los avisos y la respuesta anterior (D14, D15).

type Rec = Record<string, string | number>;
const pt = (
  lists: Partial<Record<TimelineId, Rec[]>> = {},
  prior: Record<string, string> = {},
): ClinicalRecord => ({
  code: "FICT-1",
  fullName: "Paciente ficticio",
  sector: "UCI",
  status: "hospitalizado",
  dischargeDate: null,
  values: { birthDate: "2026-11-01" },
  diagnoses: [],
  dischargeDiagnoses: [],
  dxSnomed: {},
  dxCustom: {},
  indicationProfile: null,
  neocosurMort: null,
  neocosurHic: null,
  coverage: { resp: null, nutr: null, iaas: null },
  timelines: Object.fromEntries(
    TIMELINE_IDS.map((id) => [id, (lists[id] ?? []).map((r, i) => ({ ...r, id: `r${i}` }))]),
  ) as unknown as ClinicalRecord["timelines"],
  prior,
});

describe("metabólico (PED-16, D14)", () => {
  const m = (list: Rec[], prior: Record<string, string> = {}) => deriveMetabolic(pt({ metab: list }, prior));
  it("hipoglucemia alguna vez: eventos, o la respuesta anterior «No»; si no, sin dato", () => {
    expect(m([]).hypoEver).toBe("");
    expect(m([], { hypoglycemia: "No" }).hypoEver).toBe("No");
    expect(m([], { hypoglycemia: "Desconocido" }).hypoEver).toBe("");
    expect(m([{ alteration: "Hipoglucemia" }]).hypoEver).toBe("Sí");
    expect(m([{ alteration: "Hipoglucemia" }], { hypoglycemia: "No" }).hypoEver).toBe("Sí");
  });
  it("tratamiento EV: «Sí» con alguno; «No» solo si todos responden «No»", () => {
    expect(m([{ alteration: "Hipoglucemia" }]).hypoIvTreated).toBe("");
    expect(
      m([{ alteration: "Hipoglucemia", bolus: "Sí" }, { alteration: "Hipoglucemia" }]).hypoIvTreated,
    ).toBe("Sí");
    expect(m([{ alteration: "Hipoglucemia", bolus: "No", flowUp: "No" }]).hypoIvTreated).toBe("No");
    expect(
      m([
        { alteration: "Hipoglucemia", bolus: "No", flowUp: "No" },
        { alteration: "Hipoglucemia", bolus: "No" },
      ]).hypoIvTreated,
    ).toBe("");
    // El glucagón no es tratamiento EV.
    expect(m([{ alteration: "Hipoglucemia", bolus: "No", flowUp: "No", glucagon: "Sí" }]).hypoIvTreated).toBe(
      "No",
    );
    expect(m([{ alteration: "Hiperglucemia", insulin: "Sí" }]).hyperInsulin).toBe("Sí");
  });
  it("recuento por alteración", () => {
    const r = m([
      { alteration: "Hiponatremia" },
      { alteration: "Hiponatremia" },
      { alteration: "Hipocalcemia" },
    ]);
    expect(r.byAlteration).toEqual({ Hiponatremia: 2, Hipocalcemia: 1 });
    expect(r.summary).toBe("Hiponatremia (2), Hipocalcemia");
  });
});

describe("neuroimagen (PED-14, D18)", () => {
  const US = (usFinding: string) => ({ type: "Ecografía cerebral", usFinding });
  const MRI = (mriFinding: string) => ({ type: "Resonancia magnética", mriFinding });
  const ni = (list: Rec[]) => deriveNeuroImaging(pt({ neuroimg: list }));
  it("caso de aceptación: 4 ecografías (peor HIV II) y 1 RMN", () => {
    const c = ni([
      US("HIV grado I"),
      US("HIV grado II"),
      US("HIV grado I"),
      US("Sin hallazgos"),
      MRI("Sin hallazgos"),
    ]);
    expect([c.count, c.usCount, c.mriCount, c.ctCount]).toEqual([5, 4, 1, 0]);
    expect([c.worstUs, c.hiv, c.hivSevere]).toEqual(["HIV grado II", "Sí", "No"]);
  });
  it("sin estudios o solo «Pendiente»: sin dato, no «No»", () => {
    expect([ni([]).hiv, ni([]).lpv, ni([]).worstUs]).toEqual(["", "", ""]);
    expect([ni([US("Pendiente")]).hiv, ni([US("Pendiente")]).worstUs]).toEqual(["", ""]);
  });
  it("sobre todos los estudios, no sobre el peor", () => {
    expect(ni([US("HIV grado IV")]).hivGrade).toBe(4);
    const both = ni([US("Leucomalacia periventricular"), US("HIV grado III")]);
    expect([both.hivSevere, both.lpv]).toEqual(["Sí", "Sí"]);
    expect(ni([MRI("LMPV quística"), MRI("Hemorragia parenquimatosa"), MRI("Pendiente")]).worstMri).toBe(
      "Hemorragia parenquimatosa",
    );
    expect(ni([US("Sin hallazgos"), MRI("LMPV focal")]).lpv).toBe("Sí");
    const ct = ni([{ type: "Tomografía de cráneo", ctFinding: "texto" }]);
    expect([ct.ctCount, ct.hiv]).toEqual([1, ""]);
  });
});

describe("evaluación cardiovascular (PED-11, D17, D19)", () => {
  const cv = (list: Rec[]) => deriveCardio(pt({ cardio: list }));
  const ibu = (dapCycle: number) => ({ echo: "Sí", dap: "Sí", dapTx: "Ibuprofeno", dapCycle });
  it("caso de aceptación: 3 ecocardiogramas y 2 ciclos de ibuprofeno", () => {
    const c = cv([ibu(1), ibu(2), { echo: "Sí", dap: "No" }]);
    expect([c.echoCount, c.cycles, c.dap]).toEqual([3, 2, "Sí"]);
  });
  it("ciclos: pares droga + n.º distintos; sin n.º no es ciclo y deja el total sin dato", () => {
    expect(cv([ibu(1), ibu(1)]).cycles).toBe(1);
    expect(cv([ibu(1), { dap: "Sí", dapTx: "Paracetamol", dapCycle: 1 }]).cycles).toBe(2);
    const noNumber = cv([{ dap: "Sí", dapTx: "Ibuprofeno" }]);
    expect([noNumber.cycles, noNumber.uncycled, noNumber.cyclesKnown]).toEqual([0, true, false]);
    expect(cv([{ dap: "Sí" }]).cyclesKnown).toBe(false);
    const none = cv([{ dap: "Sí", dapTx: "Ninguno" }]);
    expect([none.drugs, none.cyclesKnown, none.cycles]).toEqual([[], true, 0]);
  });
  it("sin eventos no hay dato; cierre invasivo y DVA desde los eventos", () => {
    expect([cv([]).dap, cv([]).htp, cv([]).dva]).toEqual(["", "", ""]);
    expect(
      cv([
        { dap: "Sí", dapInvasive: "No" },
        { dap: "Sí", dapInvasive: "Ligadura quirúrgica" },
      ]).invasive,
    ).toBe("Ligadura quirúrgica");
    const dva = cv([{ dva: "Sí", dvaDrugs: "Dopamina" }, { dva: "No" }]);
    expect([dva.dva, dva.dvaDrugs]).toEqual(["Sí", ["Dopamina"]]);
  });
});

describe("eventos migrados y respuestas anteriores (D14, D15)", () => {
  const list = (r: Rec[]) => r.map((x, i) => ({ ...x, id: `r${i}` }) as NormalizedRecord);
  it("un evento migrado sin fecha pide la fecha; uno nuevo con droga sin n.º pide el ciclo", () => {
    expect(
      timelineIssues("metab", list([{ alteration: "Hipoglucemia", migrated: "Sí" }]), {
        dischargeDate: null,
      }).map((i) => i.message),
    ).toEqual(["Evento sin fecha (dato anterior a la cronología): completá la fecha si la conocés"]);
    expect(
      timelineIssues(
        "cardio",
        list([
          { dap: "Sí", dapTx: "Ibuprofeno", migrated: "Sí" },
          { date: "2026-11-03", day: 2, dap: "Sí", dapTx: "Ibuprofeno" },
        ]),
        { dischargeDate: null },
      ).map((i) => [i.recordId, i.message]),
    ).toEqual([
      ["r0", "Evento sin fecha (dato anterior a la cronología): completá la fecha si la conocés"],
      ["r1", "Día 2: tratamiento del ductus sin n.º de ciclo"],
    ]);
  });
  it("la respuesta anterior se muestra sobre la cronología", () => {
    expect(timelineLegacyNote("metab", pt({}, { hypoglycemia: "No" }))).toContain("«Hipoglucemia: No»");
    expect(
      timelineLegacyNote("neuroimg", pt({}, { "neuro.usDone": "No", "neuro.mriDone": "Desconocido" })),
    ).toBe(
      "Dato anterior a la cronología: «Ecografía cerebral realizada: No» y «Resonancia magnética realizada: Desconocido». Se conserva tal cual; si se hizo después, agregá el estudio.",
    );
    expect(timelineLegacyNote("cardio", pt())).toBe("");
  });
});
