import { describe, expect, it } from "vitest";
import { parseStatsQuery, statsFilters, statsRange, statsSearch } from "./query";

describe("filtros de Estadísticas en la URL", () => {
  it("lo desconocido vuelve al valor por defecto", () => {
    const q = parseStatsQuery({ ga: "<28", wt: "x", sector: "otro", tab: "nada", from: "2026-13" }, ["ucin"]);
    expect(q.gaGroup).toBe("<28");
    expect(q.weightGroup).toBe("all");
    expect(q.sector).toBe("all");
    expect(q.tab).toBe("resumen");
    expect(q.from).toBe("");
  });

  it("aislamiento: si/no en la URL como «iso», lo demás vuelve a todos", () => {
    const q = parseStatsQuery({ iso: "si", sector: "UTI2" }, ["UTI2"]);
    expect([q.isolation, q.sector]).toEqual(["si", "UTI2"]);
    expect(statsSearch(q)).toBe("?sector=UTI2&iso=si");
    expect(statsFilters(q, "2026-12-03").isolation).toBe("si");
    expect(parseStatsQuery({ iso: "tal vez" }, []).isolation).toBe("all");
  });

  it("período relativo a hoy y elegido", () => {
    expect(statsRange({ period: "30", from: "", to: "" }, "2026-12-02")).toEqual({
      from: "2026-11-02",
      to: "2026-12-02",
    });
    expect(statsRange({ period: "custom", from: "2026-01-01", to: "" }, "2026-12-02")).toEqual({
      from: "2026-01-01",
      to: "",
    });
    expect(statsRange({ period: "all", from: "2026-01-01", to: "" }, "2026-12-02")).toEqual({
      from: "",
      to: "",
    });
  });

  it("ida y vuelta por la URL", () => {
    const q = parseStatsQuery({ period: "custom", from: "2026-08-01", wt: "<1500", tab: "poblacion" }, []);
    const back = parseStatsQuery(Object.fromEntries(new URLSearchParams(statsSearch(q))), []);
    expect(back).toEqual(q);
    expect(statsFilters(q, "2026-12-02")).toMatchObject({
      from: "2026-08-01",
      to: undefined,
      weightGroup: "<1500",
    });
    expect(statsSearch(parseStatsQuery({}, []))).toBe("");
  });
});
