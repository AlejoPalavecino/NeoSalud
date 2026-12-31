import { describe, expect, it } from "vitest";
import { dashboardSearch, parseDashboardQuery } from "./dashboard-query";

const months = ["2026-11", "2026-10"];

describe("filtros del Tablero en la URL", () => {
  it("vacío o desconocido: el mes en curso, sin filtros y la primera tarjeta", () => {
    const q = { kind: "month", ym: "2026-11", origin: "all", ga: "all", weight: "all", card: "R01" };
    expect(parseDashboardQuery({}, months)).toEqual(q);
    expect(parseDashboardQuery({ mes: "2025-01", eg: "x", ver: "Z9", periodo: "" }, months)).toEqual(q);
  });

  it("ida y vuelta: solo viaja lo que no es por defecto", () => {
    const q = parseDashboardQuery({ mes: "2026-10", eg: "<32", origen: "in" }, months);
    expect(dashboardSearch(q, months[0]!)).toBe("?mes=2026-10&origen=in&eg=%3C32");
    const next = dashboardSearch(q, months[0]!, { ym: "2026-11", ga: "all", origin: "all", card: "M03" });
    expect(next).toBe("?ver=M03");
    expect(parseDashboardQuery(Object.fromEntries(new URLSearchParams(next)), months).card).toBe("M03");
  });
});
