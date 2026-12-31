import { describe, expect, it } from "vitest";
import { indicationsSection } from "@/clinical-engine/drafts";
import { fmtAmount } from "@/clinical-engine/format";
import { HOURS, sheetGrid, type GridRow } from "@/clinical-engine/indication-grid";
import {
  admissionDiagnoses,
  doseProposal,
  dxFor,
  hoursFrom,
  phpFlow,
  phpFrom,
  phpText,
  sheetFromSection,
  sheetPending,
  sheetText,
  type SheetInfo,
} from "@/clinical-engine/indication-sheet";
import { workingWeight } from "@/clinical-engine/working-weight";
import { ADMIN_ROUTES } from "@/reference-data/routes";
import { maqueta, preparedPatients } from "./records";

// Contraste con la maqueta: hoja de indicaciones editable (docs/17 PED-59). Mismos renglones, misma
// grilla, mismo texto y mismas cuentas para los 30 pacientes ficticios.

/* eslint-disable @typescript-eslint/no-explicit-any */
const patients = preparedPatients();
const templates = maqueta.data.INDICATION_TEMPLATES;
const today = maqueta.engine.REF_DATE as string;
const plain = (v: unknown) => JSON.parse(JSON.stringify(v));

/** Texto de cada celda de la grilla, con su lugar y su estilo. */
const cellsOf = (rows: GridRow[]) =>
  rows.map((r) => [r.min, r.height, r.cells.map((x) => [x.from, x.to, x.style, x.text])]);
const maquetaCells = (grid: any) =>
  grid.rows.map((r: any) => [
    r.min,
    r.h,
    r.cells.map(([from, to, value, style, x]: any) => [
      from,
      to,
      style,
      x?.iso !== undefined
        ? x.iso.split("-").reverse().join("/")
        : style === "weight" && typeof value === "number"
          ? value.toLocaleString("es-AR")
          : String(value),
    ]),
  ]);

describe("contraste con la maqueta: hoja de indicaciones", () => {
  it.each(patients.map((p: any) => [p.id, p] as const))("%s", (_id, p: any) => {
    const text = maqueta.engine.generateAdmissionDraft(p, templates) as string;
    const section = indicationsSection(text)!;
    const blocks = sheetFromSection(section);
    const theirs = plain(maqueta.sheet.fromSection(section));
    expect(blocks).toEqual(theirs);

    const real = maqueta.arrest.workingWeight(p, today);
    const mine = workingWeight({ date: p.birthDate, weight: p.birthWeight }, p.hosp.growthControls, today);
    // Sin peso de trabajo definido por un médico (PED-47, solo en la maqueta) tienen que dar lo mismo.
    if (real?.kind !== "definido" && !(p.hosp.weightControls ?? []).length)
      expect([mine?.grams ?? null, mine?.needsConfirmation ?? null]).toEqual([
        real?.grams ?? null,
        real?.needsDefinition ?? null,
      ]);

    const info: SheetInfo = {
      name: p.fullName,
      caseNo: "FICT-1",
      coverage: p.admission?.coverage ?? "",
      birth: p.birthDate,
      date: today,
      sex: p.sex,
      weightG: mine?.grams ?? null,
      level: "UTI 1",
      note: "BORRADOR · SIN VALIDAR · Peso: al nacer",
      diagnoses: admissionDiagnoses(text),
    };
    expect(info.diagnoses).toEqual(plain(maqueta.engine.admissionDiagnoses(text)));
    expect(sheetText(info, blocks)).toBe(maqueta.sheet.toText(info, theirs));
    const grid = sheetGrid(info, blocks);
    expect(cellsOf([...grid.head, ...grid.body])).toEqual(
      plain(maquetaCells(maqueta.xlsx.indicationsGrid({ ...info, blocks: theirs }))),
    );
    for (const g of [null, 900, info.weightG])
      expect(sheetPending(blocks, g)).toEqual(plain(maqueta.sheet.pending(theirs, g)));
  });

  it("cuentas: dosis, PHP, horarios y vías", () => {
    const texts = [
      "20 mg/kg",
      "10 mg/kg/día",
      "50 mg/kg/dosis cada 12 h",
      "100 mg/kg/día cada 8 hs",
      "5-10 mg/kg",
      "5 a 10 mg/kg",
      "24 mg (20 mg/kg)",
      "2.500 UI/kg",
      "0,5 mcg/kg/min",
      "0,02 mEq/kg/h y 3 ml / kg",
      "_____ mg/kg",
      "sin dosis",
    ];
    for (const t of texts)
      for (const w of [null, 200, 600, 1200, 3450])
        for (const every of ["", "6", "12", "24", "7", "según"])
          expect(doseProposal(t, w, every), `${t} · ${w} · ${every}`).toEqual(
            plain(maqueta.sheet.doseProposal(t, w, every)),
          );
    for (const weightG of [null, 1000, 2000])
      for (const mlKgDay of [null, 60, 80, 500])
        for (const dxPct of [null, 7.5, 10, 60])
          for (const bagMl of [null, 200]) {
            const input = { weightG, mlKgDay, dxPct, bagMl };
            expect(phpFlow(input)).toEqual(plain(maqueta.sheet.php(input)));
            expect(phpText(input)).toBe(maqueta.sheet.phpText(input));
          }
    const php = "PHP 60 ml/kg/día, flujo 4 mg/kg/min";
    expect(phpFrom(php)).toEqual({ mlKgDay: 60, glucose: 4 });
    expect(dxFor(4, 60)).toBe(maqueta.sheet.dxFor(4, 60));
    for (const every of ["", "6", "8", "12", "24", "5", "x"])
      expect(hoursFrom(6, every)).toEqual(plain(maqueta.sheet.hoursFrom(6, every)));
    for (const v of [0, 0.004, 0.0585, 0.06, 0.995, 1, 2.45, 12, 1200.04])
      expect(fmtAmount(v)).toBe(maqueta.arrest.fmtAmount(v));
    expect(HOURS).toEqual(plain(maqueta.xlsx.HOURS));
    expect(ADMIN_ROUTES).toEqual(plain(maqueta.vademecum.ROUTES));
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
