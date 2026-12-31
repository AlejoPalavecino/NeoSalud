import { describe, expect, it } from "vitest";
import {
  generateAdmissionDraft,
  generateEpicrisisDraft,
  generateInternmentSummary,
} from "@/clinical-engine/drafts";
import { epicrisisWithOldNames } from "./pending-epicrisis";
import { admissionWithoutCodes } from "./pending-maqueta";
import { maqueta, preparedPatients, toRecord } from "./records";

// Contraste con la maqueta: borradores de ingreso y epicrisis de los 30 pacientes ficticios, línea por
// línea. Se excluyen solo las líneas que difieren a propósito: tamaño al nacer (Fenton e Intergrowth
// con tablas aproximadas en la maqueta) y CRIB II (puntaje aditivo aproximado en la maqueta).

/* eslint-disable @typescript-eslint/no-explicit-any */
const DELIBERATE = /^(Fenton 2025:|Intergrowth-21st:|Score CRIB II:)/;
const patients = preparedPatients();
const templates = maqueta.data.INDICATION_TEMPLATES;
const lines = (t: string) => t.split("\n").filter((l) => !DELIBERATE.test(l));

describe("contraste con la maqueta: borradores", () => {
  it.each(patients.map((p: any) => [p.id, p] as const))("%s", (_id, p: any) => {
    const rec = toRecord(p);
    const adm = generateAdmissionDraft(rec, {
      templates,
      institution: { kaiserVersion: "2024", eosIncidence: 0.5 },
    });
    expect(lines(admissionWithoutCodes(adm))).toEqual(
      lines(maqueta.engine.generateAdmissionDraft(p, templates)),
    );
    // El producto todavía arma la epicrisis completa: se compara con ese armado de la maqueta hasta que
    // tome la concisa (docs/16 PED-57). Ahí se saca «complete».
    expect(lines(generateEpicrisisDraft(rec, "2026-11-22"))).toEqual(
      lines(epicrisisWithOldNames(maqueta.engine.generateEpicrisisDraft(p, { complete: true }))),
    );
  });

  // Resumen de internación sin alta (PED-19): al corte de hoy y a un corte anterior (aviso de las
  // respuestas sin fecha y registros posteriores afuera).
  it.each(patients.map((p: any) => [p.id, p] as const))("resumen sin alta · %s", (_id, p: any) => {
    const rec = toRecord(p);
    const today = maqueta.engine.REF_DATE as string;
    for (const cut of [today, "2026-11-01"]) {
      if (p.admitDate && cut < p.admitDate) continue;
      expect(lines(generateInternmentSummary(rec, cut, today))).toEqual(
        lines(maqueta.engine.generateInternmentSummary(p, cut)),
      );
    }
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
