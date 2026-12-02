import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "./csv";

describe("CSV", () => {
  it("comillas, vacíos y BOM", () => {
    expect(csvCell('Dice "hola"')).toBe('"Dice ""hola"""');
    expect(csvCell(null)).toBe('""');
    expect(toCsv(["a", "b"], [[1, "x"]], ";")).toBe('﻿"a";"b"\n"1";"x"\n');
  });

  it("no deja pasar fórmulas a la hoja de cálculo", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe(`"'=HYPERLINK(1)"`);
    expect(csvCell("+54 11")).toBe(`"'+54 11"`);
    expect(csvCell("-3,5")).toBe('"-3,5"');
  });
});
