import { describe, expect, it } from "vitest";
import { debtRows, masterRow } from "@/clinical-engine/export-rows";
import { prepareLikeApp } from "./maqueta";
import { maqueta, preparedPatients, toRecord } from "./records";

// Contraste con la maqueta (maqueta/app.js viewExportacion y btn-exp-master): columnas derivadas de la
// base maestra y la lista de errores y deuda de registro, en los 30 pacientes ficticios.
// Fenton 2025 queda fuera: está bloqueado hasta tener las tablas oficiales (docs/roadmap.md).

/* eslint-disable @typescript-eslint/no-explicit-any */
const REF_DATE = "2026-11-22";
const ENG = maqueta.engine;
const SCHEMA = maqueta.schema;
const patients = preparedPatients().map((p) => prepareLikeApp(maqueta, p));

function mDebt(p: any) {
  const rows: string[][] = [];
  if (p.status === "ingreso_incompleto")
    rows.push([p.id, p.fullName, "Ingreso sin validar", "Completar y firmar nota de ingreso"]);
  if (ENG.num(p.gaWeeks) !== null && ENG.num(p.gaWeeks) < 32 && p.hosp.respCoverage !== "completa")
    rows.push([p.id, p.fullName, "Cronología respiratoria abierta", "Confirmar cobertura al corte clínico"]);
  if (ENG.computeDraftDiff(p, "admission").length)
    rows.push([p.id, p.fullName, "Borrador de ingreso desfasado", "Regenerar borrador tras edición"]);
  const miss = SCHEMA.ADMISSION_SECTIONS.flatMap((s: any) => s.fields).filter(
    (f: any) => f.core && SCHEMA.conditionMet(p, f) && !f.onlyWhen && SCHEMA.readField(p, f) === "",
  );
  if (miss.length)
    rows.push([
      p.id,
      p.fullName,
      `${miss.length} variables núcleo sin responder`,
      miss
        .slice(0, 4)
        .map((f: any) => f.label)
        .join(", ") + (miss.length > 4 ? "…" : ""),
    ]);
  return rows;
}

describe("contraste con la maqueta: exportaciones", () => {
  it.each(patients.map((p) => [p.id, p] as const))("%s", (_id, p: any) => {
    const rec = toRecord(p);
    const row = masterRow(rec, REF_DATE);
    const htn = ENG.hypertensiveDisorders(p);
    expect(row.hypertensive).toBe(`${htn.value}${htn.items.length ? " (" + htn.items.join("; ") + ")" : ""}`);
    expect(row.o2Days).toBe(ENG.deriveRespiratory(p).totals.o2);
    expect(row.dbpJensen).toBe(ENG.deriveRespiratory(p).jensen);
    expect(row.catheterDays).toBe(ENG.deriveCatheters(p).totalDays);
    expect(row.status).toBe(p.status);
    expect(
      debtRows(rec, p.admissionDraft?.snapshot ?? null).map((d) => [d.code, d.fullName, d.issue, d.action]),
    ).toEqual(mDebt(p));
  });

  it("hay deuda de registro en la cohorte (la prueba no es trivial)", () => {
    const all = patients.flatMap((p: any) => mDebt(p));
    expect(new Set(all.map((r) => r[2]!.replace(/^\d+ /, ""))).size).toBeGreaterThanOrEqual(3);
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
