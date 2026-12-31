// Listas de opciones compartidas por varias secciones (maqueta/schema.js).

export const YES_NO = ["Sí", "No"] as const;
export const SEROLOGY = ["No reactiva", "Reactiva", "No realizada"] as const;
export const YESNO_FULL = ["No", "Sí", "Desconocido", "No aplica", "No consignado"] as const;

/** Respuestas de un campo «yesno» que no son ni Sí ni No. */
export const YESNO_OTHER = ["Desconocido", "No aplica", "No consignado"] as const;

/** Motivos de traslado a otra institución (docs/17 PED-67). El tablero lee los dos primeros. */
export const TRANSFER_REASONS = [
  "Límite terapéutico (prestación que no hay acá)",
  "Falta de capacidad (cama, equipo o personal)",
  "Cobertura / financiador",
  "Otro motivo",
] as const;

// Patologías obstétricas: lista literal del sistema de referencia (Clínica Santa María),
// relevada el 28/11/2026 (docs/09 §4.2). «Sin patología» es excluyente.
// «HTA crónica» se agregó por pedido del médico (01/12/2026).
export const OB_PATHOLOGIES = [
  "Sin patología",
  "SHIE",
  "HTA crónica",
  "RCIU",
  "Síntomas de parto prematuro",
  "RPO",
  "Infección ovular",
  "Oligoamnios",
  "Polihidroamnios",
  "Metrorragia",
  "Placenta previa",
  "Anemia",
  "ITU",
  "Rh (−) sensibilizada",
  "CIE",
  "Diabetes (gestacional o mellitus)",
  "Fertilización",
  "Antibióticos maternos",
  "Portadora de estreptococo grupo B",
  "Malformación fetal por eco",
  "Distress fetal por eco",
  "Embarazo múltiple",
  "Otros",
] as const;
