// Síntesis operativa de niveles del protocolo de categorización del servicio (borrador v0.2, anexo 1).
// Es orientativa: el nivel lo elige el médico (ADR-001, sin cálculo automático). Sin nombres
// institucionales: el documento completo se enlaza desde Configuración. Igual que maqueta/data.js.
export const LEVEL_PROTOCOL_SUMMARY: readonly (readonly [
  level: string,
  condition: string,
  resources: string,
  destination: string,
])[] = [
  [
    "UCI (nivel IV)",
    "Crítico, inestable o con riesgo de deterioro rápido",
    "Soporte vital, monitorización avanzada, procedimientos invasivos",
    "UCI, derivación o descenso a UTI 1",
  ],
  [
    "UTI 1 (nivel III)",
    "Estable con alta dependencia",
    "Monitorización continua, CNAF dentro de límites, vía central, múltiples infusiones o NP",
    "Descenso a UTI 2 o escalada a UCI",
  ],
  [
    "UTI 2 (nivel II)",
    "Estable con vigilancia neonatal",
    "Incubadora, bajo O2, gastroclisis, tratamiento IV o controles frecuentes",
    "Cuidados básicos, alta o escalada",
  ],
  [
    "Cuidados especiales / básico (nivel I)",
    "Estable, crecimiento y prealta",
    "Alimentación, termorregulación, fototerapia, educación",
    "Domicilio o seguimiento",
  ],
];
