import { dataDictionary, FIELD_BY_KEY } from "@/clinical-schema";

// Diccionario de datos versionado (maqueta dictionaryRows): las variables del esquema más las
// derivadas que calcula el motor. Se sube la versión cuando cambia el esquema.

export const DICTIONARY_VERSION = "neosalud-dict-v2.0";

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

const DERIVED: [string, string, string][] = [
  [
    "fenton_clasificacion",
    "Fenton 2025: PEG / AEG / GEG, Z-score y percentil",
    "Derivada de EG, sexo y peso al nacer (pendiente de las tablas oficiales)",
  ],
  [
    "intergrowth_clasificacion",
    "INTERGROWTH-21st: PEG / AEG / GEG",
    "Derivada de EG (24 a 32+6 sem), sexo y peso al nacer",
  ],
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
    "trastorno_hipertensivo_embarazo",
    "Trastornos hipertensivos del embarazo",
    "Sí si se marcó SHIE (con su tipo) o HTA crónica en patologías obstétricas",
  ],
  [
    "kaiser_riesgo_posterior",
    "Kaiser 2024: riesgo de sepsis precoz",
    "Derivada si EG ≥ 35 sem; usa la incidencia local institucional",
  ],
  [
    "dias_o2 / cpap / vni / vmc / vafo",
    "Días por modalidad respiratoria",
    "Derivada de la línea de tiempo respiratoria",
  ],
  [
    "dbp_jensen / dbp_bancalari",
    "Clasificación de displasia broncopulmonar",
    "Derivada si EG < 32 sem y cronología completa",
  ],
  ["dias_npt / dia_100cc_kg", "Hitos nutricionales", "Derivada de la línea de tiempo nutricional"],
  ["dias_cateter", "Días-catéter por tipo", "Derivada de colocación y retiro"],
  ["rop_peor_estadio", "Peor estadio de ROP", "Derivada de los controles oftalmológicos"],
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
  for (const [key, label, domain] of DERIVED)
    rows.push({
      key,
      label,
      module: "Derivadas (no se cargan)",
      type: "derivada",
      domain,
      status: "Derivada",
    });
  return rows;
}
