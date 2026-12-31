import { z } from "zod";
import { ANTIBIOTICS, MICROORGANISMS } from "@/reference-data/catalogs";
import { YESNO_OTHER } from "./options";
import type { Option } from "./types";

// Cronologías de la internación (portadas de maqueta/timelines.js, docs/07 §2).
// Cada registro es un evento o episodio; se guarda en clinical_events (ADR-004) con su tipo.

export const TIMELINE_IDS = [
  "resp",
  "nutr",
  "iaas",
  "cath",
  "tx",
  "rop",
  "surg",
  "dxResp",
  "dxCardio",
  "dxInfec",
  "dxNeuro",
  "cardio",
  "neuroimg",
  "metab",
  "dxMetab",
] as const;
export type TimelineId = (typeof TIMELINE_IDS)[number];

/** Valor de un campo de registro. Vacío = null. */
export type RecordValue = string | number | null;
export type TimelineRecord = Readonly<Record<string, RecordValue | undefined>>;

/** Condición evaluada sobre el mismo registro. */
export type RecordCondition =
  | { key: string; eq: string }
  | { key: string; in: readonly string[] }
  | { key: string; notIn: readonly string[] }
  | { key: string; filled: true }
  | { key: string; matches: string } // expresión regular, sin distinguir mayúsculas
  | { anyOf: readonly RecordCondition[] }
  | { allOf: readonly RecordCondition[] };

export type TimelineField = {
  key: string;
  label: string;
  /** «dx»: texto con el catálogo SNOMED CT · CIE-10 como sugerencia; lo que no coincide es texto libre. */
  type: "date" | "time" | "number" | "select" | "text" | "tiles" | "dx";
  required?: boolean;
  options?: readonly Option[];
  showIf?: RecordCondition;
  min?: number;
  max?: number;
  step?: number;
  wide?: boolean;
  /** Opciones discontinuadas: se leen, pero solo se ofrecen si el registro ya las tiene. */
  legacy?: readonly string[];
  /**
   * Obligatorio en registros nuevos, pero no en los migrados de una pregunta vieja (MEC-B, docs/12
   * D15): un evento que vino sin fecha no obliga a inventarla al editarlo.
   */
  legacyOptional?: boolean;
};

export type Timeline = {
  id: TimelineId;
  title: string;
  sub: string;
  /** Cómo se llama cada registro («cambio», «episodio»…). */
  item: string;
  addLabel: string;
  /** Tiene estado de cobertura (incompleta / completa al corte, RF-12). */
  hasCoverage: boolean;
  fields: readonly TimelineField[];
  /** Diagnósticos por sistema: el sistema lo fija la pestaña (no es un campo). */
  system?: string;
  /** Atajos que abren el formulario precargado; no se agregan solos. */
  suggestions?: readonly string[];
};

// ---------------------------------------------------------------------------------------------
// Listas

export const MODALITY_OPTIONS = [
  ["AA", "Aire ambiente"],
  ["O2", "Oxígeno libre / halo"],
  ["CN", "Cánula nasal bajo flujo"],
  ["CNAF", "Cánula nasal alto flujo"],
  ["CPAP", "CPAP continuo"],
  ["NIPPV", "NIPPV / CPAP ciclado"],
  // BiPAP se discontinuó (pedido del servicio, 10/12/2026): no se ofrece para cambios nuevos, pero
  // los ya cargados se siguen leyendo y suman como VNI.
  ["BiPAP", "BiPAP (discontinuada)"],
  ["VMC", "Ventilación mecánica convencional"],
  ["VAFO", "Ventilación de alta frecuencia"],
  ["ECMO", "ECMO"],
] as const;

/** iNO como terapia asociada a la ventilación invasiva (D8): no es una modalidad propia. */
export const INO_MODALITIES = ["VMC", "VAFO"] as const;

export const RESP_EVENTS = [
  "Inicio de soporte",
  "Escalamiento",
  "Destete",
  "Intubación",
  "Extubación",
  "Reintubación",
  "Cambio programado",
  "Traslado",
  "Otro",
] as const;

/** Evento nutricional → vía (la usan los hitos calculados). */
export const NUTR_EVENT_ROUTE: Readonly<Record<string, "Enteral" | "Parenteral" | "Suplementos">> = {
  "Régimen cero": "Enteral",
  "Inicio de alimentación enteral": "Enteral",
  "Suspensión de alimentación enteral": "Enteral",
  "Reinicio de alimentación enteral": "Enteral",
  "Cambio de aporte enteral": "Enteral",
  "Inicio de fortificación": "Enteral",
  "Cambio de tipo de leche": "Enteral",
  "Inicio de nutrición parenteral": "Parenteral",
  "Suspensión de nutrición parenteral": "Parenteral",
  "Reinicio de nutrición parenteral": "Parenteral",
  "Inicio de aminoácidos": "Parenteral",
  "Inicio de lípidos": "Parenteral",
  "Inicio de suplemento": "Suplementos",
  "Suspensión de suplemento": "Suplementos",
  "Inicio de probióticos": "Suplementos",
  "Suspensión de probióticos": "Suplementos",
};
const NUTR_EVENTS = Object.keys(NUTR_EVENT_ROUTE);

export const NUTR_WITH_VOLUME = [
  "Inicio de alimentación enteral",
  "Reinicio de alimentación enteral",
  "Cambio de aporte enteral",
  "Inicio de fortificación",
  "Cambio de tipo de leche",
] as const;

const MILKS = [
  "Calostro / leche materna",
  "Leche materna fortificada",
  "Leche humana de banco",
  "Fórmula para prematuros",
  "Fórmula de inicio",
  "Fórmula especial",
];
/** Subtipo de «Fórmula especial» (pedido del servicio, 10/12/2026). */
export const SPECIAL_FORMULAS = ["Hidrolizado parcial", "Hidrolizado extenso", "Fórmula aminoacídica"];
const SUPPLEMENTS = ["Calcio", "Fósforo", "Proteína (módulo)", "MCT", "Zinc", "Hierro", "Vitamina D"];
const IAAS_SYNDROMES = [
  "Sepsis",
  "Neumonía",
  "Infección urinaria",
  "Infección de herida operatoria",
  "Meningitis",
  "Enterocolitis",
  "Conjuntivitis",
  "Otro",
];
const IAAS_FOCUS = [
  "Torrente sanguíneo",
  "Asociado a catéter",
  "Respiratorio",
  "Urinario",
  "Piel y partes blandas",
  "Sistema nervioso central",
  "Gastrointestinal",
  "Otro",
];
export const CATHETER_TYPES = [
  ["CVU", "CVU · venoso umbilical"],
  ["CAU", "CAU · arterial umbilical"],
  ["PICC", "Silastic / PICC"],
  ["CVC", "CVC · otro venoso central"],
  ["Otro", "Otro"],
] as const;
const COMPONENTS = [
  "Glóbulos rojos",
  "Plaquetas",
  "Plasma fresco congelado",
  "Crioprecipitado",
  "Sangre total (exanguinotransfusión)",
  "Otro",
];
const TX_REASONS = [
  "Anemia de la prematurez",
  "Anemia sintomática",
  "Hemorragia aguda",
  "Trombocitopenia",
  "Coagulopatía / sangrado",
  "Hiperbilirrubinemia (exanguinotransfusión)",
  "Perioperatorio",
  "Otro",
];
export const ROP_STAGES = [
  ["0", "Sin ROP"],
  ["1", "Estadio 1"],
  ["2", "Estadio 2"],
  ["3", "Estadio 3"],
  ["4", "Estadio 4"],
  ["5", "Estadio 5"],
] as const;
const ROP_TX = [
  "Ninguno · control",
  "Fotocoagulación láser",
  "Antiangiogénico intravítreo (anti-VEGF)",
  "Cirugía",
];

const OTHER = "Otro (detallar)";
const ROP_WITH_STAGE: RecordCondition = { key: "stage", in: ["1", "2", "3", "4", "5"] };

// ---------------------------------------------------------------------------------------------
// Definiciones

// Diagnósticos por sistema (MEC-A, docs/12 PED-12, D10): una cronología por pestaña. Las sugerencias
// del catálogo usan su descripción exacta (toman el código); el resto va como texto libre, sin códigos
// inventados. Igual que maqueta/timelines.js DX_SYSTEMS.
export type DxTimelineId = "dxResp" | "dxCardio" | "dxInfec" | "dxNeuro" | "dxMetab";
export const DX_SYSTEMS: readonly (readonly [
  id: DxTimelineId,
  system: string,
  tab: string,
  suggestions: readonly string[],
])[] = [
  [
    "dxResp",
    "Respiratorio",
    "respiratorio",
    [
      "Taquipnea transitoria del recién nacido",
      "Aspiración neonatal de meconio",
      "Persistencia de la circulación fetal / hipertensión pulmonar",
      "DBP por otros criterios",
      "Neumonía congénita",
      "Hipoplasia pulmonar",
      "Hernia diafragmática congénita",
    ],
  ],
  [
    "dxCardio",
    "Cardiovascular",
    "cardio",
    ["Conducto arterioso permeable (DAP)", "Defecto del tabique auricular (CIA)"],
  ],
  [
    "dxInfec",
    "Infeccioso",
    "infeccioso",
    [
      "CMV congénito",
      "Chagas congénito",
      "Toxoplasmosis congénita",
      "Sífilis congénita, sin otra especificación",
      "Rubéola congénita",
      "Herpes neonatal",
      "Infección por VIH",
    ],
  ],
  [
    "dxNeuro",
    "Neurológico",
    "neuro",
    [
      "Traumatismo de cráneo (TEC)",
      "Hemorragia extradural",
      "Hemorragia subdural",
      "Hemorragia subaracnoidea",
      "Hemorragia intraventricular (no traumática) grado II",
      "Hemorragia intraventricular (no traumática) grado III–IV",
      "Hidrocefalia congénita",
      "Encefalopatía hipóxico-isquémica del recién nacido",
      "Malformación del SNC",
    ],
  ],
  // D21: quinto sistema, en la pestaña Metabólico.
  [
    "dxMetab",
    "Metabólico",
    "metabolico",
    [
      "Otras hipoglucemias neonatales",
      "Síndrome del hijo de madre diabética",
      "Síndrome del hijo de madre con diabetes gestacional",
      "Hiperglucemia neonatal",
    ],
  ],
];
export const DX_TIMELINE_IDS = DX_SYSTEMS.map((d) => d[0]);

// ---------------------------------------------------------------------------------------------
// Cronologías de MEC-B (docs/12 corte 3): preguntas únicas convertidas en eventos.

const YN = ["No", "Sí"];

/** Drogas del ductus (D9): con número de ciclo; el cierre invasivo va aparte. «Otro» solo se lee. */
export const DAP_DRUGS = ["Ninguno", "Ibuprofeno", "Paracetamol", "Indometacina", "Otro"];
export const DAP_INVASIVE = ["No", "Ligadura quirúrgica", "Cierre percutáneo (cateterismo)"];
const DAP_DRUG_CYCLE = ["Ibuprofeno", "Paracetamol", "Indometacina", "Otro"];

export const NEUROIMG_TYPES = ["Ecografía cerebral", "Resonancia magnética", "Tomografía de cráneo"];
/** Electrofisiología: va en la misma cronología (docs/13 PED-27; D28 a confirmar). */
export const ELECTRO_TYPES = ["EEG", "EEGa", "VideoEEG"];
export const EEG_FINDINGS = [
  "Normal",
  "Alterado sin crisis eléctricas",
  "Con crisis eléctricas",
  "Pendiente",
];
export const US_FINDINGS = [
  "Sin hallazgos",
  "HIV grado I",
  "HIV grado II",
  "HIV grado III",
  "HIV grado IV",
  "Leucomalacia periventricular",
  "Otro hallazgo",
  "Pendiente",
];
export const MRI_FINDINGS = [
  "Sin hallazgos",
  "LMPV focal",
  "LMPV quística",
  "Hemorragia parenquimatosa",
  "Otra lesión",
  "Pendiente",
];

export const METAB_ALTERATIONS = [
  "Hiponatremia",
  "Hipernatremia",
  "Hipocalcemia",
  "Hipercalcemia",
  "Hipofosfatemia",
  "Hiperfosfatemia",
  "Hipomagnesemia",
  "Hipermagnesemia",
  "Hipoglucemia",
  "Hiperglucemia",
];

function dxTimeline([id, system, , suggestions]: (typeof DX_SYSTEMS)[number]): Timeline {
  return {
    id,
    title: `Diagnósticos · ${system}`,
    sub: "Del catálogo SNOMED CT · CIE-10 o como texto libre; la epicrisis los lista por sistema",
    item: "diagnóstico",
    addLabel: "Agregar diagnóstico",
    hasCoverage: false,
    system,
    suggestions,
    fields: [
      { key: "date", label: "Fecha", type: "date", required: true },
      { key: "dx", label: "Diagnóstico", type: "dx", required: true, wide: true },
      { key: "notes", label: "Observaciones", type: "text", wide: true },
    ],
  };
}

export const TIMELINES: Readonly<Record<TimelineId, Timeline>> = {
  resp: {
    id: "resp",
    title: "Línea de tiempo respiratoria",
    sub: "Registrá solo los cambios de soporte; días, totales y clasificación de DBP se calculan solos",
    item: "cambio",
    addLabel: "Agregar cambio",
    hasCoverage: true,
    fields: [
      { key: "date", label: "Fecha", type: "date", required: true },
      {
        key: "precision",
        label: "Precisión temporal",
        type: "select",
        options: ["Solo fecha", "Fecha y hora"],
      },
      { key: "time", label: "Hora", type: "time", showIf: { key: "precision", eq: "Fecha y hora" } },
      { key: "event", label: "Evento", type: "select", options: RESP_EVENTS },
      {
        key: "modality",
        label: "Modalidad",
        type: "tiles",
        options: MODALITY_OPTIONS,
        legacy: ["BiPAP"],
        wide: true,
      },
      { key: "fio2", label: "FiO₂ (%)", type: "number", min: 21, max: 100 },
      {
        key: "flow",
        label: "Flujo (L/min)",
        type: "number",
        step: 0.1,
        min: 0,
        showIf: { key: "modality", in: ["CN", "CNAF"] },
      },
      {
        key: "peep",
        label: "PEEP (cm H₂O)",
        type: "number",
        min: 0,
        max: 20,
        showIf: { key: "modality", in: ["CPAP", "NIPPV", "BiPAP", "VMC"] },
      },
      {
        key: "ino",
        label: "Óxido nítrico inhalado (iNO)",
        type: "select",
        options: ["No", "Sí"],
        showIf: { key: "modality", in: INO_MODALITIES },
      },
      {
        key: "inoPpm",
        label: "Dosis de iNO (ppm)",
        type: "number",
        min: 0,
        max: 80,
        showIf: {
          allOf: [
            { key: "modality", in: INO_MODALITIES },
            { key: "ino", eq: "Sí" },
          ],
        },
      },
      { key: "note", label: "Motivo / observaciones", type: "text", wide: true },
    ],
  },
  nutr: {
    id: "nutr",
    title: "Línea de tiempo nutricional",
    sub: "Enteral, parenteral y suplementos conviven en paralelo; hitos y días de parenteral se calculan solos",
    item: "evento",
    addLabel: "Agregar evento",
    hasCoverage: true,
    fields: [
      { key: "date", label: "Fecha", type: "date", required: true },
      { key: "time", label: "Hora (opcional)", type: "time" },
      { key: "event", label: "Evento", type: "select", options: NUTR_EVENTS, required: true },
      {
        key: "milk",
        label: "Tipo de leche",
        type: "select",
        options: MILKS,
        showIf: { key: "event", in: NUTR_WITH_VOLUME },
      },
      {
        key: "specialFormula",
        label: "Tipo de fórmula especial",
        type: "select",
        options: SPECIAL_FORMULAS,
        showIf: {
          allOf: [
            { key: "event", in: NUTR_WITH_VOLUME },
            { key: "milk", eq: "Fórmula especial" },
          ],
        },
      },
      {
        key: "ccKg",
        label: "Aporte enteral (cc/kg/día)",
        type: "number",
        min: 0,
        max: 250,
        showIf: { key: "event", in: NUTR_WITH_VOLUME },
      },
      {
        key: "supplement",
        label: "Suplemento",
        type: "select",
        options: SUPPLEMENTS,
        showIf: { key: "event", matches: "suplemento" },
      },
      { key: "detail", label: "Motivo / observaciones", type: "text", wide: true },
    ],
  },
  iaas: {
    id: "iaas",
    title: "IAAS · infecciones asociadas a la atención en salud",
    sub: "Gérmenes y antibióticos de lista cerrada; la sepsis tardía es un episodio con cuadro «Sepsis»",
    item: "episodio",
    addLabel: "Agregar episodio",
    hasCoverage: true,
    fields: [
      { key: "date", label: "Fecha del diagnóstico", type: "date", required: true },
      { key: "syndrome", label: "Cuadro clínico", type: "select", options: IAAS_SYNDROMES, required: true },
      {
        key: "cultureConfirmed",
        label: "Confirmada por cultivo",
        type: "select",
        options: ["Sí", "No", "Desconocido"],
      },
      { key: "focus", label: "Foco / sitio", type: "select", options: IAAS_FOCUS },
      { key: "germ", label: "Microorganismo", type: "select", options: MICROORGANISMS },
      {
        key: "germOther",
        label: "Microorganismo (si es «otro»)",
        type: "text",
        showIf: { key: "germ", eq: OTHER },
      },
      { key: "abx1", label: "Antibiótico 1", type: "select", options: ANTIBIOTICS },
      { key: "abx2", label: "Antibiótico 2", type: "select", options: ANTIBIOTICS },
      {
        key: "abxOther",
        label: "Antibiótico (si es «otro»)",
        type: "text",
        showIf: {
          anyOf: [
            { key: "abx1", eq: OTHER },
            { key: "abx2", eq: OTHER },
          ],
        },
      },
      { key: "days", label: "Días de tratamiento", type: "number", min: 0, max: 60 },
    ],
  },
  cath: {
    id: "cath",
    title: "Catéteres centrales",
    sub: "CVU, CAU, PICC y CVC en una sola serie; los días-catéter se calculan solos",
    item: "catéter",
    addLabel: "Agregar catéter",
    hasCoverage: false,
    fields: [
      { key: "type", label: "Tipo de catéter", type: "select", options: CATHETER_TYPES, required: true },
      { key: "typeOther", label: "Tipo (si es «otro»)", type: "text", showIf: { key: "type", eq: "Otro" } },
      { key: "insertDate", label: "Fecha de instalación", type: "date", required: true },
      { key: "removeDate", label: "Fecha de retiro (vacío si sigue)", type: "date" },
      { key: "site", label: "Sitio de inserción", type: "text" },
      { key: "reason", label: "Motivo de retiro", type: "text", showIf: { key: "removeDate", filled: true } },
      { key: "complication", label: "Complicaciones", type: "text", wide: true },
    ],
  },
  tx: {
    id: "tx",
    title: "Transfusiones",
    sub: "El número de transfusiones se calcula solo",
    item: "transfusión",
    addLabel: "Agregar transfusión",
    hasCoverage: false,
    fields: [
      { key: "date", label: "Fecha", type: "date", required: true },
      { key: "component", label: "Hemocomponente", type: "select", options: COMPONENTS, required: true },
      {
        key: "componentOther",
        label: "Hemocomponente (si es «otro»)",
        type: "text",
        showIf: { key: "component", eq: "Otro" },
      },
      { key: "indication", label: "Motivo", type: "select", options: TX_REASONS },
      {
        key: "indicationOther",
        label: "Motivo (si es «otro»)",
        type: "text",
        showIf: { key: "indication", eq: "Otro" },
      },
      { key: "mlKg", label: "Volumen (cc/kg)", type: "number", min: 0, max: 40 },
      { key: "ml", label: "Volumen (mL)", type: "number", min: 0 },
      {
        key: "reaction",
        label: "Reacción transfusional",
        type: "select",
        options: ["No", "Sí", "Desconocido"],
      },
      { key: "note", label: "Observaciones", type: "text", wide: true },
    ],
  },
  rop: {
    id: "rop",
    title: "Controles de retinopatía del prematuro",
    sub: "El peor estadio, la zona y el tratamiento se resumen solos",
    item: "control",
    addLabel: "Agregar control",
    hasCoverage: false,
    fields: [
      { key: "date", label: "Fecha del fondo de ojo", type: "date", required: true },
      { key: "stage", label: "Mayor estadio", type: "select", options: ROP_STAGES, required: true },
      { key: "zone", label: "Zona", type: "select", options: ["I", "II", "III"], showIf: ROP_WITH_STAGE },
      {
        key: "plus",
        label: "Enfermedad plus",
        type: "select",
        options: ["No", "Sí"],
        showIf: ROP_WITH_STAGE,
      },
      { key: "treatment", label: "Tratamiento", type: "select", options: ROP_TX },
      { key: "note", label: "Observaciones", type: "text", wide: true },
    ],
  },
  surg: {
    id: "surg",
    title: "Procedimientos quirúrgicos",
    sub: "El número de cirugías se calcula solo",
    item: "cirugía",
    addLabel: "Agregar cirugía",
    hasCoverage: false,
    fields: [
      { key: "date", label: "Fecha", type: "date", required: true },
      { key: "procedure", label: "Tipo de cirugía", type: "text", required: true, wide: true },
      { key: "outcome", label: "Observaciones", type: "text", wide: true },
    ],
  },
  cardio: {
    id: "cardio",
    title: "Evaluación cardiovascular",
    sub: "Una fila por evaluación; ecocardiogramas, ciclos de tratamiento del ductus y DVA se calculan solos",
    item: "evento",
    addLabel: "Agregar evento",
    hasCoverage: false,
    fields: [
      { key: "date", label: "Fecha", type: "date", required: true, legacyOptional: true },
      { key: "echo", label: "Ecocardiograma", type: "select", options: YN },
      // «Desconocido», «No aplica»… solo llegan de la pregunta vieja (migración): se leen y se
      // conservan al editar, pero no se ofrecen en eventos nuevos.
      {
        key: "dap",
        label: "Ductus arterioso persistente",
        type: "select",
        options: [...YN, ...YESNO_OTHER],
        legacy: YESNO_OTHER,
      },
      {
        key: "dapTx",
        label: "Tratamiento farmacológico del ductus",
        type: "select",
        options: DAP_DRUGS,
        legacy: ["Otro"],
        showIf: { key: "dap", eq: "Sí" },
      },
      {
        key: "dapCycle",
        label: "N.º de ciclo",
        type: "number",
        min: 1,
        max: 5,
        showIf: {
          allOf: [
            { key: "dap", eq: "Sí" },
            { key: "dapTx", in: DAP_DRUG_CYCLE },
          ],
        },
      },
      {
        key: "dapInvasive",
        label: "Cierre invasivo",
        type: "select",
        options: DAP_INVASIVE,
        showIf: { key: "dap", eq: "Sí" },
      },
      { key: "ventDysf", label: "Alteración de la función ventricular", type: "select", options: YN },
      { key: "htp", label: "Hipertensión pulmonar (HTP)", type: "select", options: YN },
      { key: "dva", label: "Requiere drogas vasoactivas (DVA)", type: "select", options: YN },
      { key: "dvaDrugs", label: "¿Cuáles?", type: "text", showIf: { key: "dva", eq: "Sí" } },
      // docs/17 PED-67: sin la fecha de fin no se pueden contar los días de DVA.
      {
        key: "dvaEnd",
        label: "Último día con DVA (si ya terminó)",
        type: "date",
        showIf: { key: "dva", eq: "Sí" },
      },
      { key: "notes", label: "Observaciones", type: "text", wide: true },
    ],
  },
  neuroimg: {
    id: "neuroimg",
    title: "Neuroimagen y electrofisiología",
    sub: "Una fila por estudio (ecografía, RMN, TAC, EEG, EEGa o VideoEEG); el peor hallazgo, las crisis eléctricas y los totales se calculan solos",
    item: "estudio",
    addLabel: "Agregar estudio",
    hasCoverage: false,
    fields: [
      { key: "date", label: "Fecha", type: "date", required: true, legacyOptional: true },
      {
        key: "type",
        label: "Tipo de estudio",
        type: "select",
        options: [
          ...NEUROIMG_TYPES,
          ...ELECTRO_TYPES.map((t): Option => (t === "EEGa" ? [t, "EEGa (EEG de amplitud integrada)"] : t)),
        ],
        required: true,
      },
      {
        key: "usFinding",
        label: "Hallazgo",
        type: "select",
        options: US_FINDINGS,
        showIf: { key: "type", eq: "Ecografía cerebral" },
      },
      {
        key: "mriFinding",
        label: "Hallazgo",
        type: "select",
        options: MRI_FINDINGS,
        showIf: { key: "type", eq: "Resonancia magnética" },
      },
      {
        key: "ctFinding",
        label: "Hallazgo",
        type: "text",
        showIf: { key: "type", eq: "Tomografía de cráneo" },
      },
      {
        key: "eegFinding",
        label: "Resultado",
        type: "select",
        options: EEG_FINDINGS,
        showIf: { key: "type", in: ELECTRO_TYPES },
      },
      { key: "notes", label: "Observaciones", type: "text", wide: true },
    ],
  },
  metab: {
    id: "metab",
    title: "Alteraciones metabólicas",
    sub: "Una fila por alteración; hipoglucemia e hiperglucemia preguntan el tratamiento",
    item: "evento",
    addLabel: "Agregar evento",
    hasCoverage: false,
    fields: [
      { key: "date", label: "Fecha", type: "date", required: true, legacyOptional: true },
      { key: "alteration", label: "Alteración", type: "select", options: METAB_ALTERATIONS, required: true },
      {
        key: "bolus",
        label: "Requirió bolo EV de dextrosa",
        type: "select",
        options: YN,
        showIf: { key: "alteration", eq: "Hipoglucemia" },
      },
      {
        key: "flowUp",
        label: "Aumento del flujo de glucosa",
        type: "select",
        options: YN,
        showIf: { key: "alteration", eq: "Hipoglucemia" },
      },
      {
        key: "glucagon",
        label: "Glucagón",
        type: "select",
        options: YN,
        showIf: { key: "alteration", eq: "Hipoglucemia" },
      },
      {
        key: "insulin",
        label: "Requirió insulina",
        type: "select",
        options: YN,
        showIf: { key: "alteration", eq: "Hiperglucemia" },
      },
      {
        key: "labValue",
        label: "Valor de laboratorio (opcional)",
        type: "number",
        min: 0,
        step: 0.01,
        showIf: { key: "alteration", filled: true },
      },
      { key: "notes", label: "Observaciones", type: "text", wide: true },
    ],
  },
  ...(Object.fromEntries(DX_SYSTEMS.map((d) => [d[0], dxTimeline(d)])) as Record<DxTimelineId, Timeline>),
};

// ---------------------------------------------------------------------------------------------
// Lógica por registro

const empty = (v: RecordValue | undefined) => v === null || v === undefined || v === "";

export function recordConditionMet(r: TimelineRecord, c: RecordCondition | undefined): boolean {
  if (!c) return true;
  if ("anyOf" in c) return c.anyOf.some((x) => recordConditionMet(r, x));
  if ("allOf" in c) return c.allOf.every((x) => recordConditionMet(r, x));
  const v = r[c.key];
  if ("filled" in c) return !empty(v);
  if ("matches" in c) return new RegExp(c.matches, "i").test(empty(v) ? "" : String(v));
  const s = empty(v) ? "" : String(v);
  if ("notIn" in c) return !c.notIn.includes(s);
  if ("in" in c) return c.in.includes(s);
  return s === c.eq;
}

/** Descarta campos del registro cuya condición dejó de cumplirse; devuelve lo descartado. */
export function pruneRecord(t: Timeline, r: TimelineRecord) {
  const out: Record<string, RecordValue> = {};
  for (const [k, v] of Object.entries(r)) if (v !== undefined) out[k] = v;
  const discarded: { key: string; label: string; value: RecordValue }[] = [];
  for (const f of t.fields) {
    if (!empty(out[f.key]) && !recordConditionMet(out, f.showIf)) {
      discarded.push({ key: f.key, label: f.label, value: out[f.key] ?? null });
      delete out[f.key];
    }
  }
  return { record: out, discarded };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Zod del registro: obligatorios, rangos y opciones. Solo acepta los campos de la cronología. */
export function recordSchema(t: Timeline, opts: { migrated?: boolean } = {}) {
  const shape: Record<string, z.ZodType> = {};
  for (const f of t.fields) {
    let s: z.ZodType;
    if (f.type === "number") {
      let n = z.number({ error: `${f.label}: tiene que ser un número` });
      if (f.min !== undefined) n = n.min(f.min, `${f.label}: mínimo ${f.min}`);
      if (f.max !== undefined) n = n.max(f.max, `${f.label}: máximo ${f.max}`);
      s = n;
    } else if (f.type === "date") s = z.string().regex(ISO_DATE, `${f.label}: fecha inválida`);
    else if (f.type === "time")
      s = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, `${f.label}: hora inválida`);
    else if (f.options) {
      const values = f.options.map((o) => (typeof o === "string" ? o : o[0]));
      s = z.enum(values as [string, ...string[]], { error: `${f.label}: opción inválida` });
    } else s = z.string().max(500);
    // Un evento migrado sin fecha no la vuelve obligatoria al editarlo (docs/12 D15).
    const required = f.required && !(f.legacyOptional && opts.migrated);
    shape[f.key] = required ? s : s.nullable().optional();
  }
  return z.strictObject(shape);
}
