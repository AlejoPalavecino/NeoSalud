import { DERIVED_RULES } from "@/clinical-engine/export-table";
import { dataDictionary, FIELD_BY_KEY } from "@/clinical-schema";

// Diccionario de datos versionado (maqueta dictionaryRows): las variables del esquema más las
// derivadas que calcula el motor (las mismas columnas de la base maestra). Se sube la versión cuando
// cambia el esquema o las derivadas.

export const DICTIONARY_VERSION = "neosalud-dict-v3.0";

const MODULE: Record<string, string> = {
  admission: "Ingreso",
  hospitalization: "Hospitalización",
  discharge: "Egreso",
};

export type DictionaryRow = {
  key: string;
  label: string;
  module: string;
  type: string;
  domain: string;
  status: "Núcleo" | "A confirmar" | "Derivada";
};

// Calculadoras que se ven en la ficha pero no son columnas de la base (como en la maqueta).
const CALCULATORS: [string, string, string][] = [
  [
    "crib2_puntaje",
    "Score CRIB II",
    "Derivada si EG de 22 a 32 sem; requiere temperatura y exceso de base (gases)",
  ],
  [
    "neocosur_mortalidad / neocosur_hic",
    "Scores Neocosur (muerte · HIC grave)",
    "Se calculan en neocosur.org con los datos de la ficha (500–1.500 g · 500–1.249 g) y se registra el resultado",
  ],
  [
    "kaiser_riesgo_posterior",
    "Kaiser 2024: riesgo de sepsis precoz",
    "Derivada si EG ≥ 35 sem; usa la incidencia local institucional",
  ],
];

/** Valores permitidos o regla: opciones, rango numérico o formato (como la maqueta). */
function domainOf(d: ReturnType<typeof dataDictionary>[number]): string {
  if (d.options) return d.options;
  const f = FIELD_BY_KEY.get(d.key) as { min?: number; max?: number } | undefined;
  if (d.type === "number")
    return (
      [f?.min !== undefined ? `mín ${f.min}` : "", f?.max !== undefined ? `máx ${f.max}` : ""]
        .filter(Boolean)
        .join(" · ") || "Numérico"
    );
  return d.type === "date" ? "dd/mm/aaaa" : "Texto libre";
}

export function dictionaryRows(): DictionaryRow[] {
  const rows: DictionaryRow[] = dataDictionary().map((d) => ({
    key: d.key,
    label: d.label,
    module: `${MODULE[d.area] ?? d.area} · ${d.section}`,
    type: d.type,
    domain: [domainOf(d), d.condition ? `Solo si ${d.condition}` : ""].filter(Boolean).join(" · "),
    status: d.core ? "Núcleo" : "A confirmar",
  }));
  // Las derivadas salen del mismo lugar que las columnas de la exportación: no pueden desfasarse.
  for (const { key, label, rule } of [
    ...DERIVED_RULES,
    ...CALCULATORS.map(([key, label, rule]) => ({ key, label, rule })),
  ])
    rows.push({
      key,
      label,
      module: "Derivadas (no se cargan)",
      type: "derivada",
      domain: rule,
      status: "Derivada",
    });
  return rows;
}
