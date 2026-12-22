import { ELECTRO_TYPES, type RecordValue } from "@/clinical-schema/timelines";
import type { ClinicalRecord } from "./record";
import type { NormalizedRecord } from "./timelines";

// Datos calculados de las cronologías de MEC-B (docs/12 corte 3), portados de maqueta/engine.js:
// deriveMetabolic, deriveCardio y deriveNeuroImaging. Lo que no se registró queda vacío («»), nunca
// «No» ni 0 (regla clínica innegociable).

const filled = (v: RecordValue | undefined) => v !== null && v !== undefined && v !== "";
const isDrug = (v: RecordValue | undefined) => filled(v) && v !== "Ninguno";

/** Respuesta anterior a la cronología que no pasó a evento («No», «Desconocido»…, docs/12 D14). */
export function priorAnswer(rec: ClinicalRecord, key: string): string {
  return rec.prior?.[key] ?? "";
}

/** «Sí» si algún evento lo registra; «No» solo si todos los eventos lo responden «No». */
function treated(list: readonly NormalizedRecord[], keys: readonly string[]): string {
  if (!list.length) return "";
  if (list.some((e) => keys.some((k) => e[k] === "Sí"))) return "Sí";
  return list.every((e) => keys.every((k) => e[k] === "No")) ? "No" : "";
}

// ---------------------------------------------------------------------------------------------
// Alteraciones metabólicas (PED-16)

export function deriveMetabolic(rec: ClinicalRecord) {
  const ev = rec.timelines.metab;
  const hypo = ev.filter((e) => e.alteration === "Hipoglucemia");
  const hyper = ev.filter((e) => e.alteration === "Hiperglucemia");
  const byAlteration: Record<string, number> = {};
  for (const e of ev)
    if (filled(e.alteration))
      byAlteration[String(e.alteration)] = (byAlteration[String(e.alteration)] ?? 0) + 1;
  return {
    count: ev.length,
    byAlteration,
    // Sin eventos, la respuesta anterior «No» sigue siendo dato (D14); si no, queda sin dato.
    hypoEver: hypo.length ? "Sí" : priorAnswer(rec, "hypoglycemia") === "No" ? "No" : "",
    hypoIvTreated: treated(hypo, ["bolus", "flowUp"]),
    hyperInsulin: treated(hyper, ["insulin"]),
    summary: Object.entries(byAlteration)
      .map(([k, n]) => `${k}${n > 1 ? ` (${n})` : ""}`)
      .join(", "),
  };
}

// ---------------------------------------------------------------------------------------------
// Evaluación cardiovascular (PED-11, D17, D19)

export function deriveCardio(rec: ClinicalRecord) {
  const ev = rec.timelines.cardio;
  const ever = (key: string) =>
    ev.some((r) => r[key] === "Sí") ? "Sí" : ev.some((r) => r[key] === "No") ? "No" : "";
  const withDrug = ev.filter((r) => r.dap === "Sí" && isDrug(r.dapTx));
  // Ciclos: pares droga + n.º distintos; un tratamiento sin número no se cuenta como ciclo.
  const cycles = new Set(withDrug.filter((r) => filled(r.dapCycle)).map((r) => `${r.dapTx}#${r.dapCycle}`));
  const invasive = [
    ...new Set(ev.map((r) => r.dapInvasive).filter((v) => filled(v) && v !== "No")),
  ] as string[];
  return {
    count: ev.length,
    echoCount: ev.filter((r) => r.echo === "Sí").length,
    dap: ever("dap"),
    cycles: cycles.size,
    uncycled: withDrug.some((r) => !filled(r.dapCycle)),
    // El número de ciclos es dato solo si todo evento con ductus responde el tratamiento y toda droga
    // tiene su número; si no, queda sin dato (no 0).
    cyclesKnown: ev
      .filter((r) => r.dap === "Sí")
      .every((r) => filled(r.dapTx) && (!isDrug(r.dapTx) || filled(r.dapCycle))),
    drugs: [...new Set(withDrug.map((r) => String(r.dapTx)))],
    invasive: invasive.length ? invasive.join(", ") : ev.some((r) => r.dapInvasive === "No") ? "No" : "",
    ventDysf: ever("ventDysf"),
    htp: ever("htp"),
    dva: ever("dva"),
    // Los días con DVA no se calculan (D19).
    dvaDrugs: [
      ...new Set(ev.filter((r) => r.dva === "Sí" && filled(r.dvaDrugs)).map((r) => String(r.dvaDrugs))),
    ],
  };
}

// ---------------------------------------------------------------------------------------------
// Neuroimagen (PED-14, D18): peor hallazgo por tabla de rango; «Pendiente» no es hallazgo. HIV, HIV
// grave y LPV salen de todos los estudios, no del peor.

export const US_RANK = [
  "Sin hallazgos",
  "Otro hallazgo",
  "Leucomalacia periventricular",
  "HIV grado I",
  "HIV grado II",
  "HIV grado III",
  "HIV grado IV",
];
export const MRI_RANK = [
  "Sin hallazgos",
  "Otra lesión",
  "LMPV focal",
  "LMPV quística",
  "Hemorragia parenquimatosa",
];

const isElectro = (r: NormalizedRecord) => ELECTRO_TYPES.includes(String(r.type ?? ""));

const GRADES = ["", "I", "II", "III", "IV"];

export function deriveNeuroImaging(rec: ClinicalRecord) {
  // Los EEG comparten la cronología pero no son imágenes: van en deriveElectro.
  const list = rec.timelines.neuroimg.filter((r) => !isElectro(r));
  const us = list.filter((r) => r.type === "Ecografía cerebral");
  const mri = list.filter((r) => r.type === "Resonancia magnética");
  const ct = list.filter((r) => r.type === "Tomografía de cráneo");
  const worst = (studies: readonly NormalizedRecord[], key: string, rank: readonly string[]) =>
    studies
      .map((r) => String(r[key] ?? ""))
      .filter((v) => rank.includes(v))
      .reduce((w, v) => (w === "" || rank.indexOf(v) > rank.indexOf(w) ? v : w), "");
  const usDefinitive = us.filter((r) => US_RANK.includes(String(r.usFinding ?? "")));
  const mriDefinitive = mri.filter((r) => MRI_RANK.includes(String(r.mriFinding ?? "")));
  const grade = (v: RecordValue | undefined) =>
    GRADES.indexOf(/HIV grado (I{1,3}|IV)$/.exec(String(v ?? ""))?.[1] ?? "");
  const maxGrade = Math.max(0, ...us.map((r) => grade(r.usFinding)));
  const anyLpv =
    us.some((r) => r.usFinding === "Leucomalacia periventricular") ||
    mri.some((r) => /LMPV/.test(String(r.mriFinding ?? "")));
  return {
    count: list.length,
    usCount: us.length,
    mriCount: mri.length,
    ctCount: ct.length,
    worstUs: worst(us, "usFinding", US_RANK),
    worstMri: worst(mri, "mriFinding", MRI_RANK),
    // Sin estudios con resultado no hay dato: «No» solo con al menos uno informado.
    hiv: maxGrade ? "Sí" : usDefinitive.length ? "No" : "",
    hivSevere: maxGrade >= 3 ? "Sí" : usDefinitive.length ? "No" : "",
    hivGrade: maxGrade,
    lpv: anyLpv ? "Sí" : usDefinitive.length || mriDefinitive.length ? "No" : "",
  };
}

// ---------------------------------------------------------------------------------------------
// Electrofisiología (docs/13 PED-27). Crisis eléctricas: «No» solo con al menos un estudio informado;
// «Pendiente» o sin resultado no informan.

export function deriveElectro(rec: ClinicalRecord) {
  const list = rec.timelines.neuroimg
    .filter(isElectro)
    .toSorted((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));
  const informed = list.filter((r) => r.eegFinding && r.eegFinding !== "Pendiente");
  return {
    count: list.length,
    list,
    seizures: list.some((r) => r.eegFinding === "Con crisis eléctricas") ? "Sí" : informed.length ? "No" : "",
  };
}
