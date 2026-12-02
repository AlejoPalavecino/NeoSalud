import { describe, expect, it } from "vitest";
import { fmtDate, fmtGa, fmtWeight, num } from "./format";

describe("num", () => {
  it("un valor vacío es sin dato, nunca 0", () => {
    expect(num("")).toBeNull();
    expect(num(null)).toBeNull();
    expect(num(undefined)).toBeNull();
    expect(num("abc")).toBeNull();
  });
  it("convierte números y textos numéricos", () => {
    expect(num("0")).toBe(0);
    expect(num("24")).toBe(24);
    expect(num(36.5)).toBe(36.5);
  });
});

describe("formatos", () => {
  it("fecha en dd/mm/aaaa, con hora si viene", () => {
    expect(fmtDate("2026-07-28")).toBe("28/07/2026");
    expect(fmtDate("2026-07-28 14:05")).toBe("28/07/2026 14:05");
    expect(fmtDate("")).toBe("");
  });
  it("edad gestacional", () => {
    expect(fmtGa(24, 2)).toBe("24+2");
    expect(fmtGa(38, "")).toBe("38");
    expect(fmtGa("", 3)).toBe("Sin responder");
    expect(fmtGa(null, null, "—")).toBe("—");
  });
  it("peso con separador de miles argentino", () => {
    expect(fmtWeight(1120)).toBe("1.120 g");
    expect(fmtWeight(640)).toBe("640 g");
    expect(fmtWeight("")).toBe("Sin responder");
  });
});
