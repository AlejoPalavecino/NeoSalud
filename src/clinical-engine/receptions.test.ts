import { describe, expect, it } from "vitest";
import { FIELD_BY_KEY } from "@/clinical-schema";
import { RECEPTION_FIELD_KEYS, receptionKpis, receptionPatientName } from "./receptions";

// Libro de recepción (docs/11 PED-05): indicadores iguales a la maqueta (viewRecepciones).

describe("recepciones", () => {
  it("todos los campos de la recepción existen en el esquema de la ficha", () => {
    expect(RECEPTION_FIELD_KEYS.filter((k) => !FIELD_BY_KEY.has(k))).toEqual([]);
  });

  it("indicadores: reanimación, internados en Neo, prematuros y < 2.500 g sin suponer lo vacío", () => {
    const k = receptionKpis([
      { destination: "Neonatología", values: { resuscitation: "Sí", gaWeeks: 33, birthWeight: 1980 } },
      {
        destination: "Internación conjunta",
        values: { resuscitation: "No", gaWeeks: 39, birthWeight: 3300 },
      },
      { destination: "Neonatología", values: { gaWeeks: 36, birthWeight: 2600 } },
      { destination: "Internación conjunta", values: {} },
    ]);
    expect(k).toEqual({
      total: 4,
      resuscitation: 1,
      resuscitationPct: 25,
      toNeo: 2,
      toNeoPct: 50,
      preterm: 2,
      lowWeight: 1,
    });
    expect(receptionKpis([])).toMatchObject({ total: 0, resuscitationPct: 0, toNeoPct: 0 });
  });

  it("nombre al internar: «RN de» la madre o «madre sin consignar»", () => {
    expect(receptionPatientName(" Ana Ficticia ")).toBe("RN de Ana Ficticia");
    expect(receptionPatientName("")).toBe("RN de madre sin consignar");
    expect(receptionPatientName(undefined)).toBe("RN de madre sin consignar");
  });
});
