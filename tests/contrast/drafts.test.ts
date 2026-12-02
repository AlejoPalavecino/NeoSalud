import { describe, expect, it } from "vitest";
import { generateAdmissionDraft, generateEpicrisisDraft } from "@/clinical-engine/drafts";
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
    expect(lines(adm)).toEqual(lines(maqueta.engine.generateAdmissionDraft(p, templates)));
    expect(lines(generateEpicrisisDraft(rec, "2026-11-22"))).toEqual(
      lines(maqueta.engine.generateEpicrisisDraft(p)),
    );
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
