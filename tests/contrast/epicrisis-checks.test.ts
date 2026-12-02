import { describe, expect, it } from "vitest";
import { epicrisisMissingItems, epicrisisUnanswered } from "@/clinical-engine/drafts";
import { maqueta, preparedPatients, toRecord } from "./records";

// Contraste con la maqueta (maqueta/app.js epicrisisMissingItems y la lista «Sin responder» de
// viewEpicrisis): lo que impide firmar y las variables núcleo del egreso sin responder, en los 30
// pacientes ficticios, con el texto de su epicrisis y con un texto con espacios por completar.
// Se porta aquí la lógica de app.js porque ese archivo depende del DOM y no se carga en Node.

/* eslint-disable @typescript-eslint/no-explicit-any */
const SCHEMA = maqueta.schema;
const isActive = (p: any) => p.status === "hospitalizado" || p.status === "ingreso_incompleto";

function mMissing(p: any, text: string) {
  const missing: string[] = [];
  if (!p.discharge.date) missing.push("fecha de egreso");
  if (!p.discharge.condition) missing.push("condición al egreso");
  if (text.includes("_____")) missing.push("completar los espacios _____ del texto");
  return missing;
}

function mPending(p: any) {
  if (isActive(p)) return [];
  return SCHEMA.DISCHARGE_SECTIONS.flatMap((sec: any) => sec.fields)
    .filter(
      (f: any) =>
        f.core &&
        SCHEMA.conditionMet(p, f) &&
        SCHEMA.readField(p, f) === "" &&
        !["date", "condition"].includes(f.key),
    )
    .map((f: any) => ({ key: f.key, label: f.label }));
}

describe("contraste con la maqueta: lo que falta para firmar la epicrisis", () => {
  it.each(preparedPatients().map((p) => [p.id, p] as const))("%s", (_id, p) => {
    const rec = toRecord(p);
    for (const text of [p.epicrisisDraft.text || "", "Examen al egreso: _____"])
      expect(epicrisisMissingItems(rec, text)).toEqual(mMissing(p, text));
    expect(epicrisisUnanswered(rec)).toEqual(mPending(p));
  });

  it("los casos cubren firmas bloqueadas y variables sin responder", () => {
    const ps = preparedPatients();
    expect(ps.some((p) => mMissing(p, "").length > 0)).toBe(true);
    expect(ps.some((p) => mPending(p).length > 0)).toBe(true);
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
