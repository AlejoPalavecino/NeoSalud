import { describe, expect, it } from "vitest";
import {
  deriveCatheters,
  deriveNutrition,
  deriveRespiratory,
  deriveRopWorst,
  type StayInput,
} from "@/clinical-engine/hospitalization";
import { loadMaqueta, type MaquetaPatient } from "./maqueta";

// Contraste con la maqueta: resúmenes de las cronologías para los 30 pacientes ficticios.
// REF_DATE de la maqueta: 2026-11-22.

const maqueta = loadMaqueta();
const patients = maqueta.patients();

function stay(p: MaquetaPatient): StayInput {
  return {
    gaWeeks: p.gaWeeks,
    gaDays: p.gaDays,
    birthWeight: p.birthWeight,
    birthDate: p.birthDate || null,
    admitDate: p.admitDate || null,
    dischargeDate: p.dischargeDate || null,
    deceased: p.status === "fallecido",
    asOf: "2026-11-22",
  };
}

/** Diferencias deliberadas: la maqueta asumía flujo 0 o FiO₂ 21 % cuando faltaban. */
function sameExceptMissingData(product: Record<string, unknown>, original: Record<string, unknown>) {
  const out = { ...product };
  for (const k of ["jensen", "bancalari"])
    if (typeof out[k] === "string" && (out[k] as string).startsWith("No evaluable: falta"))
      out[k] = original[k];
  return out;
}

describe("contraste con la maqueta: resúmenes de cronologías", () => {
  it.each(patients.map((p) => [p.id, p] as const))("%s", (_id, p) => {
    const h = p.hosp ?? {};
    const s = stay(p);
    const resp = deriveRespiratory(h.respEvents ?? [], h.respCoverage ?? null, s);
    const m = maqueta.engine.deriveRespiratory(p);
    expect(sameExceptMissingData(resp, m)).toEqual(m);
    expect(deriveNutrition(h.nutrEvents ?? [], h.nutrCoverage ?? null, s)).toEqual(
      maqueta.engine.deriveNutrition(p),
    );
    expect(deriveCatheters(h.catheters ?? [], s)).toEqual(maqueta.engine.deriveCatheters(p));
    expect(deriveRopWorst(h.ropExams ?? [], p.gaWeeks, p.birthWeight)).toEqual(
      maqueta.engine.deriveRopWorst(p),
    );
  });
});
