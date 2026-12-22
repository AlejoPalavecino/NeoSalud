import { describe, expect, it } from "vitest";
import {
  ADMISSION_SECTIONS,
  ALL_FIELDS,
  ALL_SECTIONS,
  dataDictionary,
  FIELD_BY_KEY,
  fieldVisible,
  missingCoreFields,
  pruneClosedBranches,
  sectionSchema,
  SECTION_BY_ID,
} from "./index";

const field = (k: string) => {
  const f = FIELD_BY_KEY.get(k);
  if (!f) throw new Error(`sin campo ${k}`);
  return f;
};

describe("estructura del esquema (igual a maqueta/schema.js)", () => {
  // Corte 3 (MEC-B): hipoglucemia, ecocardiograma/ductus y neuroimagen pasaron a cronologías (−9).
  it("30 secciones y 188 campos, con claves únicas", () => {
    // Corte 3 de la tercera tanda: neurología (+13).
    expect(ALL_SECTIONS).toHaveLength(30);
    expect(ALL_FIELDS).toHaveLength(188);
    expect(FIELD_BY_KEY.size).toBe(188);
  });
  it("toda condición apunta a un campo existente", () => {
    const refs = (c: unknown): string[] =>
      !c || typeof c !== "object"
        ? []
        : "anyOf" in c
          ? (c as { anyOf: unknown[] }).anyOf.flatMap(refs)
          : "key" in c
            ? [(c as { key: string }).key]
            : [];
    for (const f of ALL_FIELDS)
      for (const k of refs(f.showIf)) expect(FIELD_BY_KEY.has(k), `${f.key} → ${k}`).toBe(true);
  });
  it("las 6 secciones del ingreso en el orden de la maqueta", () => {
    expect(ADMISSION_SECTIONS.map((s) => s.id)).toEqual([
      "identificacion",
      "antropometria",
      "embarazo",
      "serologias",
      "parto",
      "recepcion",
    ]);
  });
});

describe("ramas condicionales", () => {
  it("reanimación = Sí abre sus maniobras; adrenalina anida dosis", () => {
    expect(fieldVisible({}, field("vppi"))).toBe(false);
    expect(fieldVisible({ resuscitation: "Sí" }, field("vppi"))).toBe(true);
    expect(fieldVisible({ resuscitation: "Sí" }, field("adrenalineDoses"))).toBe(false);
    expect(fieldVisible({ resuscitation: "Sí", adrenaline: "Sí" }, field("adrenalineDoses"))).toBe(true);
    // Padre oculto → hijo oculto aunque su condición directa se cumpla.
    expect(fieldVisible({ resuscitation: "No", adrenaline: "Sí" }, field("adrenalineDoses"))).toBe(false);
  });
  it("corioamnionitis se abre con RPO o con infección ovular (casillas)", () => {
    expect(fieldVisible({ obPath: ["RPO"] }, field("chorioClinical"))).toBe(true);
    expect(fieldVisible({ obPath: ["Infección ovular"] }, field("chorioClinical"))).toBe(true);
    expect(fieldVisible({ obPath: ["SHIE"] }, field("chorioClinical"))).toBe(false);
  });
  it("egreso: «Fallecido» abre el detalle y cierra los datos de alta", () => {
    expect(fieldVisible({ condition: "Fallecido" }, field("deathCause"))).toBe(true);
    expect(fieldVisible({ condition: "Fallecido" }, field("weightG"))).toBe(false);
    expect(fieldVisible({ condition: "Alta a domicilio" }, field("weightG"))).toBe(true);
  });
  it("transmisión vertical en hospitalización depende de la serología del ingreso", () => {
    expect(fieldVisible({ chagas: "Reactiva" }, field("chagasRn"))).toBe(true);
    expect(fieldVisible({ chagas: "No reactiva" }, field("chagasRn"))).toBe(false);
  });
  it("secciones de prematuros y campos de calculadoras dependen del contexto del motor", () => {
    expect(SECTION_BY_ID.get("h-rop")?.applies).toBe("preterm");
    expect(fieldVisible({}, field("ropScreening"), { preterm: false })).toBe(false);
    expect(fieldVisible({}, field("ropScreening"), { preterm: true })).toBe(true);
    expect(fieldVisible({}, field("examStatus"), { kaiser: true })).toBe(true);
    expect(fieldVisible({}, field("examStatus"), { kaiser: false })).toBe(false);
    // Dilatación ventricular: solo con al menos una imagen (docs/12 D20).
    expect(fieldVisible({}, field("neuro.hydrocephalus"))).toBe(false);
    expect(fieldVisible({}, field("neuro.hydrocephalus"), { neuroImaging: true })).toBe(true);
    expect(
      pruneClosedBranches({ "neuro.hydrocephalus": "No" }, { neuroImaging: false }).discarded,
    ).toHaveLength(1);
    // Sin el dato (contexto sin definir) no se descarta.
    expect(pruneClosedBranches({ "neuro.hydrocephalus": "No" }).discarded).toEqual([]);
  });
});

describe("poda de ramas cerradas (cero huérfanos)", () => {
  it("cerrar reanimación descarta todas sus maniobras, anidadas incluidas", () => {
    const { values, discarded } = pruneClosedBranches({
      resuscitation: "No",
      vppi: "Sí",
      adrenaline: "Sí",
      adrenalineDoses: 2,
      apgar1: 3,
    });
    expect(values).toEqual({ resuscitation: "No", apgar1: 3 });
    expect(discarded.map((d) => d.key).sort()).toEqual(["adrenaline", "adrenalineDoses", "vppi"]);
    expect(discarded.find((d) => d.key === "adrenalineDoses")).toMatchObject({
      label: "Número de dosis de adrenalina",
      value: 2,
    });
  });
  it("desmarcar la casilla descarta su bloque", () => {
    const { values, discarded } = pruneClosedBranches({
      obPath: ["SHIE"],
      diabetesType: "Gestacional",
      hypertension: "Eclampsia",
    });
    expect(values).toEqual({ obPath: ["SHIE"], hypertension: "Eclampsia" });
    expect(discarded.map((d) => d.key)).toEqual(["diabetesType"]);
  });
  it("sin contexto no descarta lo que depende del motor; con contexto sí", () => {
    expect(pruneClosedBranches({ examStatus: "Equívoco" }).discarded).toEqual([]);
    expect(pruneClosedBranches({ examStatus: "Equívoco" }, { kaiser: false }).discarded).toHaveLength(1);
    // Contexto parcial: lo no definido se conserva.
    expect(pruneClosedBranches({ examStatus: "Equívoco" }, { preterm: true }).discarded).toEqual([]);
  });
  it("no modifica los valores recibidos", () => {
    const input = { resuscitation: "No", vppi: "Sí" };
    pruneClosedBranches(input);
    expect(input).toEqual({ resuscitation: "No", vppi: "Sí" });
  });
});

describe("validación por sección", () => {
  const recepcion = sectionSchema(SECTION_BY_ID.get("recepcion")!);
  const embarazo = sectionSchema(SECTION_BY_ID.get("embarazo")!);
  it("acepta datos parciales y vacíos", () => {
    expect(recepcion.safeParse({}).success).toBe(true);
    expect(recepcion.safeParse({ apgar1: 7, resuscitation: null }).success).toBe(true);
  });
  it("rechaza rangos, opciones inválidas y campos ajenos a la sección", () => {
    expect(recepcion.safeParse({ apgar1: 11 }).success).toBe(false);
    expect(recepcion.safeParse({ resuscitation: "Tal vez" }).success).toBe(false);
    expect(recepcion.safeParse({ apgar1: "7" }).success).toBe(false);
    expect(recepcion.safeParse({ hc: "123" }).success).toBe(false);
  });
  it("«Sin patología» no puede ir con otras casillas", () => {
    expect(embarazo.safeParse({ obPath: ["Sin patología"] }).success).toBe(true);
    expect(embarazo.safeParse({ obPath: ["Sin patología", "SHIE"] }).success).toBe(false);
    expect(embarazo.safeParse({ obPath: ["Inventada"] }).success).toBe(false);
  });
  it("yesno acepta las otras respuestas", () => {
    const resp = sectionSchema(SECTION_BY_ID.get("h-resp")!);
    expect(resp.safeParse({ sdr: "No consignado" }).success).toBe(true);
  });
});

describe("completitud y diccionario", () => {
  it("lista las variables núcleo visibles sin responder", () => {
    const missing = missingCoreFields({ resuscitation: "Sí" }, [SECTION_BY_ID.get("recepcion")!], {
      kaiser: false,
    });
    const keys = missing.map((f) => f.key);
    expect(keys).toContain("vppi");
    expect(keys).not.toContain("apgar10"); // no núcleo
    expect(keys).not.toContain("examStatus"); // Kaiser no aplica
  });
  it("el diccionario tiene una fila por campo con su condición en palabras", () => {
    const d = dataDictionary();
    expect(d).toHaveLength(188);
    expect(d.find((e) => e.key === "neuro.hydrocephalus")?.condition).toBe(
      "hay al menos una ecografía, RMN o TAC; antes: «Hidrocefalia posthemorrágica»",
    );
    expect(d.find((e) => e.key === "adrenalineDoses")?.condition).toBe("Adrenalina = «Sí»");
    expect(d.find((e) => e.key === "earlySepsisGerm")?.options).toBe("catálogo: microorganisms");
  });
});
