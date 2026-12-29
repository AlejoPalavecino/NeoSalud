import { describe, expect, it } from "vitest";
import { ALL_FIELDS, allowedValues, FIELD_BY_KEY, pruneClosedBranches } from "@/clinical-schema";
import { timelineContext } from "@/clinical-engine/context";
import { NEW_FIELDS } from "./pending-maqueta";
import { loadMaqueta, setMaquetaValue, toValues } from "./maqueta";

// Contraste con la maqueta: para cada paciente ficticio y cada pregunta que abre ramas, se cambia la
// respuesta y se compara qué campos descarta la maqueta y qué campos descarta el producto.

const maqueta = loadMaqueta();

// Preguntas «padre»: las que alguna condición consulta.
const parents = [
  ...new Set(
    ALL_FIELDS.flatMap((f) => {
      const keys: string[] = [];
      const walk = (c: unknown) => {
        if (!c || typeof c !== "object") return;
        if ("anyOf" in c) (c as { anyOf: unknown[] }).anyOf.forEach(walk);
        else if ("key" in c) keys.push((c as { key: string }).key);
      };
      walk(f.showIf);
      return keys;
    }),
  ),
];

describe("contraste con la maqueta: poda de ramas", () => {
  const patients = maqueta.patients();

  it("la maqueta genera 30 pacientes ficticios", () => {
    expect(patients).toHaveLength(30);
  });

  it("los datos demo ya limpios no tienen nada para descartar en ninguno de los dos", () => {
    for (const p of patients) expect(pruneClosedBranches(toValues(p)).discarded, p.id).toEqual([]);
  });

  it("al cambiar cada pregunta padre, ambos descartan exactamente los mismos campos", () => {
    let comparisons = 0;
    for (const original of patients) {
      for (const key of parents) {
        const f = FIELD_BY_KEY.get(key)!;
        const options =
          f.type === "checkgroup"
            ? [[], [f.exclusive ?? "Sin patología"]]
            : (allowedValues(f) ?? []).concat([""]);
        for (const value of options) {
          const p = structuredClone(original);
          setMaquetaValue(p, key, value);
          const before = toValues(p);
          const fromMaqueta = (maqueta.schema.discardClosedBranches(p) as { key: string }[])
            .map((d) => d.key)
            .filter((k) => !NEW_FIELDS.includes(k))
            .sort();
          // Como el servidor: la dilatación ventricular depende de que haya ecografía, RMN o TAC (D20).
          const fromProduct = pruneClosedBranches(before, {
            ...timelineContext({ neuroimg: p.hosp?.neuroImaging ?? [] }),
          })
            .discarded.map((d) => d.key)
            .sort();
          expect(fromProduct, `${original.id} · ${key} = ${JSON.stringify(value)}`).toEqual(fromMaqueta);
          comparisons++;
        }
      }
    }
    expect(comparisons).toBeGreaterThan(1000);
    // Miles de comparaciones: con la máquina cargada supera los 5 s por defecto.
  }, 20_000);
});
