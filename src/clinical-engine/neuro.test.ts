import { describe, expect, it } from "vitest";
import { pruneClosedBranches, type Values } from "@/clinical-schema";
import { TIMELINE_IDS } from "@/clinical-schema/timelines";
import { timelineContext } from "./context";
import { computeDraftDiff, epicrisisSnapshot } from "./drafts";
import { deriveElectro, deriveNeuroImaging } from "./event-systems";
import { deriveAnticonvulsants, neuroLines } from "./neuro";
import type { ClinicalRecord } from "./record";

// Corte 3 de la tercera tanda (docs/13 PED-26 a PED-30). Mismos casos ficticios que
// maqueta/tests/verificar-pedidos-3.js.

type Study = Record<string, string>;
const rec = (neuro: Record<string, unknown>, studies: Study[] = []): ClinicalRecord => ({
  code: "FICT-NEU",
  fullName: "Paciente ficticio",
  sector: "UCI",
  status: "hospitalizado",
  dischargeDate: null,
  values: {
    birthDate: "2026-11-01",
    ...Object.fromEntries(Object.entries(neuro).map(([k, v]) => [`neuro.${k}`, v])),
  } as Values,
  diagnoses: [],
  dischargeDiagnoses: [],
  dxSnomed: {},
  dxCustom: {},
  indicationProfile: null,
  neocosurMort: null,
  neocosurHic: null,
  coverage: { resp: null, nutr: null, iaas: null },
  timelines: Object.fromEntries(
    TIMELINE_IDS.map((id) => [id, id === "neuroimg" ? studies.map((r, i) => ({ ...r, id: `r${i}` })) : []]),
  ) as unknown as ClinicalRecord["timelines"],
  prior: {},
});
const eeg = (type: string, date: string, eegFinding: string) => ({ type, date, eegFinding });
const eco = (usFinding: string) => ({ type: "Ecografía cerebral", date: "2026-11-04", usFinding });
const line = (r: ClinicalRecord, start: string) =>
  neuroLines(r, "Neuroimagen: x.").find((l) => l.startsWith(start));

const COMPLETE = "Completa (72 h según protocolo)";
const STOPPED = "Interrumpida antes de las 72 h";

describe("hipotermia terapéutica (PED-26)", () => {
  it.each([
    [
      { hypoDuration: COMPLETE, rewarming: "Sin complicaciones" },
      "Recibe hipotermia terapéutica durante 72 h según protocolo, con recalentamiento sin complicaciones.",
    ],
    [
      { hypoDuration: STOPPED, hypoStopReason: "hipertensión pulmonar", rewarming: "Con convulsiones" },
      "Recibe hipotermia terapéutica, interrumpida antes de las 72 h (motivo: hipertensión pulmonar); recalentamiento con convulsiones.",
    ],
    [
      { hypoDuration: STOPPED },
      "Recibe hipotermia terapéutica, interrumpida antes de las 72 h (motivo: sin responder); recalentamiento: sin responder.",
    ],
    [
      { hypoDuration: COMPLETE, rewarming: "Con otras complicaciones", rewarmingDetail: "hipotensión" },
      "Recibe hipotermia terapéutica durante 72 h según protocolo; recalentamiento con otras complicaciones (hipotensión).",
    ],
    [{}, "Recibe hipotermia terapéutica (duración: sin responder); recalentamiento: sin responder."],
  ])("frase fija %#", (answers, expected) => {
    expect(line(rec({ therapeuticHypothermia: "Sí", ...answers }), "Recibe")).toBe(expected);
  });
  it("con «No» no hay frase: la respuesta queda en la línea de apneas", () => {
    const r = rec({ therapeuticHypothermia: "No" });
    expect(line(r, "Recibe")).toBeUndefined();
    expect(line(r, "Apneas")).toBe(
      "Apneas: Sin responder | Hipotermia terapéutica: No | Convulsiones: Sin responder.",
    );
  });
});

describe("electrofisiología (PED-27)", () => {
  it("crisis eléctricas: «No» solo con un estudio informado", () => {
    const of = (...s: Study[]) => deriveElectro(rec({}, s)).seizures;
    expect(of()).toBe("");
    expect(of(eeg("EEG", "2026-11-02", "Pendiente"))).toBe("");
    expect(of(eeg("VideoEEG", "2026-11-02", "Normal"))).toBe("No");
    expect(of(eeg("EEG", "2026-11-05", "Normal"), eeg("EEGa", "2026-11-02", "Con crisis eléctricas"))).toBe(
      "Sí",
    );
  });
  it("los EEG no cuentan como imágenes ni abren la dilatación ventricular", () => {
    const r = rec({}, [eeg("EEG", "2026-11-05", "Normal"), eco("HIV grado II")]);
    expect(deriveNeuroImaging(r)).toMatchObject({ count: 1, usCount: 1, worstUs: "HIV grado II" });
    expect(timelineContext(r.timelines)).toEqual({ neuroImaging: true });
    expect(timelineContext(rec({}, [eeg("EEG", "2026-11-05", "Normal")]).timelines)).toEqual({
      neuroImaging: false,
    });
  });
  it("la frase va por fecha, con el resultado", () => {
    const r = rec({}, [eeg("EEG", "2026-11-05", ""), eeg("EEGa", "2026-11-02", "Con crisis eléctricas")]);
    expect(line(r, "Estudios")).toBe(
      "Estudios electrofisiológicos: EEGa (02/11/2026): con crisis eléctricas; EEG (05/11/2026): resultado sin responder.",
    );
  });
});

describe("convulsiones (PED-28)", () => {
  it.each([
    [
      { acd1: "Fenobarbital", acd2: "Levetiracetam", acdFinal: ["Levetiracetam"] },
      "Convulsiones tratadas con fenobarbital y levetiracetam; queda con levetiracetam.",
    ],
    [
      { acd1: "Fenobarbital", acdFinal: ["Ninguno"] },
      "Convulsiones tratadas con fenobarbital; queda sin anticonvulsivantes.",
    ],
    [
      { acd1: "Fenobarbital", acd2: "Otro", acd2Other: "topiramato", acdFinal: ["Otro"] },
      "Convulsiones tratadas con fenobarbital y topiramato; queda con topiramato.",
    ],
    [{}, "Convulsiones: Sí (anticonvulsivantes: sin responder); fármaco que queda: sin responder."],
  ])("frase fija %#", (answers, expected) => {
    expect(line(rec({ seizures: "Sí", ...answers }), "Convulsiones")).toBe(expected);
  });
  it("avisa si queda uno que no figura entre los usados", () => {
    const of = (acdFinal: string[]) =>
      deriveAnticonvulsants(rec({ seizures: "Sí", acd1: "Fenobarbital", acdFinal }).values).unlisted;
    expect(of(["Lidocaína"])).toEqual(["Lidocaína"]);
    expect(of(["Fenobarbital"])).toEqual([]);
    expect(of(["Ninguno"])).toEqual([]);
  });
  it("pasar convulsiones o hipotermia a «No» descarta toda la rama", () => {
    const { discarded } = pruneClosedBranches(
      rec({
        seizures: "No",
        acd1: "Otro",
        acd1Other: "x",
        acd2: "Lidocaína",
        acd3: "Fenobarbital",
        acdFinal: ["Otro"],
        therapeuticHypothermia: "No",
        hypoDuration: STOPPED,
        hypoStopReason: "x",
        rewarming: "Con convulsiones",
        rewarmingDetail: "y",
      }).values,
    );
    expect(discarded).toHaveLength(9);
  });
});

describe("dilatación ventricular posthemorrágica (PED-29)", () => {
  const vent = (n: Record<string, unknown>, s: Study[] = [eco("HIV grado III")]) =>
    line(rec(n, s), "Dilatación");
  it("punciones y tratamientos; lo que falta dice «sin responder», nunca 0", () => {
    expect(
      vent({
        hydrocephalus: "Sí",
        evacTaps: "Sí",
        evacTapsCount: 3,
        hydroSurgery: ["Reservorio", "Derivación ventrículo-subgaleal"],
      }),
    ).toBe(
      "Dilatación ventricular posthemorrágica: Sí (punciones evacuadoras: 3; tratamiento: reservorio y derivación ventrículo-subgaleal).",
    );
    expect(vent({ hydrocephalus: "Sí", evacTaps: "Sí" })).toBe(
      "Dilatación ventricular posthemorrágica: Sí (punciones evacuadoras: sí, cantidad sin responder; tratamiento: sin responder).",
    );
  });
  it("solo con un EEG no aplica y no se escribe", () => {
    expect(vent({}, [eeg("EEG", "2026-11-02", "Normal")])).toBeUndefined();
  });
});

describe("desfasaje: el cambio de formato no es un cambio del dato", () => {
  const now = rec({ hydrocephalus: "Sí", hydroSurgery: ["Sin dispositivo"] }, [eco("HIV grado III")]);
  const before = {
    "neuro.hydroSurgery": "Sin cirugía",
    neuroImaging: JSON.stringify([["2026-11-04", "Ecografía cerebral", "HIV grado III", "", ""]]),
  };
  it("un documento anterior al corte no queda desfasado", () => {
    expect(computeDraftDiff(before, epicrisisSnapshot(now, "2026-11-10"))).toEqual([]);
  });
  it("un tratamiento distinto o un EEG nuevo sí se avisan", () => {
    const changed = rec({ hydrocephalus: "Sí", hydroSurgery: ["Reservorio"] }, [
      eco("HIV grado III"),
      eeg("EEG", "2026-11-05", "Normal"),
    ]);
    expect(
      computeDraftDiff(before, epicrisisSnapshot(changed, "2026-11-10"))
        .map((d) => d.field)
        .sort(),
    ).toEqual(["neuro.hydroSurgery", "neuroImaging"]);
  });
});
