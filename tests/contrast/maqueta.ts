import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createContext, runInContext } from "node:vm";
import { ALL_FIELDS, SECTION_BY_ID, type FieldValue } from "@/clinical-schema";

// Carga la maqueta (HTML/JS puro) en un contexto aislado de Node para contrastar el producto contra
// ella: «el producto hace lo mismo que la maqueta» se verifica con código, no a ojo.
// La maqueta no se importa desde src/: solo desde estos tests.

const FILES = ["data.js", "cohort.js", "engine.js", "schema.js", "timelines.js"];

/* eslint-disable @typescript-eslint/no-explicit-any */
export type MaquetaPatient = Record<string, any>;

export function loadMaqueta() {
  const window: Record<string, any> = {};
  const ctx = createContext({ window, console, Date, Math, JSON, Intl });
  for (const f of FILES) runInContext(readFileSync(join("maqueta", f), "utf8"), ctx, { filename: f });
  return {
    data: window.NEOSALUD_DATA,
    engine: window.NEOSALUD_ENGINE,
    schema: window.NEOSALUD_SCHEMA,
    timelines: window.NEOSALUD_TIMELINES,
    cohort: window.NEOSALUD_COHORT,
    /** Los 30 pacientes ficticios de la maqueta, recién generados. */
    patients(): MaquetaPatient[] {
      return window.NEOSALUD_DATA.createSeedState().patients;
    },
  };
}

function containerOf(p: MaquetaPatient, key: string): any {
  const f = ALL_FIELDS.find((x) => x.key === key)!;
  if (f.scope === "patient") return p;
  const area = SECTION_BY_ID.get(f.sectionId)!.area;
  if (area === "hospitalization") return (p.hosp ??= {});
  if (area === "discharge") return (p.discharge ??= {});
  return (p.admission ??= {});
}

/** Valores de un paciente de la maqueta en el formato del producto ("" → ausente). */
export function toValues(p: MaquetaPatient): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {};
  for (const f of ALL_FIELDS) {
    let obj = containerOf(p, f.key);
    for (const k of f.key.split(".")) obj = obj == null ? undefined : obj[k];
    if (obj === undefined || obj === null || obj === "" || (Array.isArray(obj) && obj.length === 0)) continue;
    out[f.key] = obj as FieldValue;
  }
  return out;
}

/** Escribe un valor en el paciente de la maqueta (para perturbarlo). */
export function setMaquetaValue(p: MaquetaPatient, key: string, value: unknown) {
  let obj = containerOf(p, key);
  const parts = key.split(".");
  for (const k of parts.slice(0, -1)) obj = obj[k] ??= {};
  obj[parts.at(-1)!] = value;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Prepara un paciente como lo hace la maqueta al abrirse (maqueta/app.js prepareState): migra registros
 * viejos, genera las tablas seriadas de demostración (seedSeries) y completa las respuestas derivadas de
 * los datos (el viejo fillDerivedAnswers, portado acá). Desde la TASK-008 de la maqueta esas respuestas
 * las deduce cohort.js deriveDemoAnswers al crear la demo y la app solo corre migrateLegacyAnswers; sobre
 * el seed nuevo esta copia no cambia nada (solo escribe donde no hay respuesta). Solo para la cohorte ficticia.
 */
export function prepareLikeApp(m: ReturnType<typeof loadMaqueta>, p: MaquetaPatient): MaquetaPatient {
  p.hosp ??= {};
  m.timelines.upgradeRecords(p);
  m.timelines.seedSeries(p);
  m.data.ensureCareFields(p, m.engine.REF_DATE);
  const h = p.hosp;
  // maqueta/app.js migrateLegacyAnswers: fototerapia «Sí» implica hiperbilirrubinemia; «No» no deduce nada.
  if (h.hyperbili === undefined && h.phototherapy === "Sí") h.hyperbili = "Sí";
  const d = (p.discharge ??= {});
  const set = (obj: any, key: string, val: any) => {
    if (obj[key] === undefined) obj[key] = val;
  };
  const yn = (c: unknown) => (c ? "Sí" : "No");
  const ga = Number(p.gaWeeks);
  const bw = Number(p.birthWeight);
  const isActive = p.status === "hospitalizado" || p.status === "ingreso_incompleto";
  const alive = d.condition && d.condition !== "Fallecido";
  const caths = (h.catheters || []).map((c: any) => c.type);
  set(h, "surfactant", h.surfactantDoses ? "Sí" : h.sdr ? "No" : "");
  set(h, "iaas", yn((h.iaasEpisodes || []).length));
  set(
    h,
    "npt",
    (h.nutrEvents || []).length ? yn(h.nutrEvents.some((e: any) => e.route === "Parenteral")) : "",
  );
  set(h, "transfusionNeeded", yn((h.transfusions || []).length));
  set(h, "surgeryDuring", yn((h.surgeries || []).length));
  set(h, "phototherapy", ga ? yn(ga < 35) : "");
  set(h, "hypoglycemia", bw ? yn(bw < 1800) : "");
  set(h, "thrombocytopenia", yn((h.transfusions || []).some((t: any) => /plaqueta/i.test(t.component))));
  set(h, "coombs", "Negativo");
  if (ga < 32 || bw < 1500) set(h, "ropScreening", (h.ropExams || []).length ? "Sí" : "");
  h.access = h.access || {};
  for (const [k, t] of [
    ["cvu", "CVU"],
    ["cau", "CAU"],
    ["picc", "PICC"],
    ["cvc", "CVC"],
  ] as const)
    set(h.access, k, yn(caths.includes(t)));
  h.neuro = h.neuro || {};
  const n = h.neuro;
  if (n.usDone === undefined && n.cranialUs) {
    n.usDone = n.cranialUs === "No realizada" ? "No" : "Sí";
    n.cranialUs =
      n.cranialUs === "No realizada" ? "" : n.cranialUs === "Normal" ? "Sin hallazgos" : n.cranialUs;
  }
  if (n.mriDone === undefined && n.mri) {
    n.mriDone = n.mri === "No realizada" ? "No" : "Sí";
    n.mri = n.mri === "No realizada" ? "" : n.mri === "Normal" ? "Sin hallazgos" : n.mri;
  }
  if (h.cardio && h.cardio.dapInvasive === "Cierre percutáneo")
    h.cardio.dapInvasive = "Cierre percutáneo (cateterismo)";
  if (ga && ga < 36 && h.dbpEval36 === undefined) {
    const pma = ga + m.engine.getPatientStayDays(p) / 7;
    h.dbpEval36 = pma >= 36 ? "Sí" : isActive ? "" : "No evaluable";
  }
  if (alive) {
    set(d, "healthStatus", d.homeO2 === "Sí" || ga < 32 ? "Con patología en seguimiento" : "Sano");
    set(d, "requiresMeds", yn(d.medications));
  }
  return p;
}
/* eslint-enable @typescript-eslint/no-explicit-any */
