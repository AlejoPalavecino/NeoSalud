// Calculadora Kaiser de sepsis precoz (≥ 35 semanas): coeficientes del modelo publicado
// (Puopolo 2011 / Kuzniewicz 2017) y de su actualización 2024.
// Fuente: neonatalsepsiscalculator.kaiserpermanente.org, verificados el 28/11/2026 con 40 casos
// (diferencia máxima 0,02 por 1.000). Casos en src/clinical-engine/__fixtures__/kaiser-casos.json.

export const KAISER_GBS = ["Negativo", "Positivo", "Desconocido"] as const;
export type KaiserGbs = (typeof KAISER_GBS)[number];

// Las 4 categorías exactas de antibióticos intraparto de la calculadora (docs/09 §6.3).
export const KAISER_ABX = [
  "Amplio espectro > 4 h",
  "Amplio espectro 2–3,9 h",
  "Específico EGB > 2 h",
  "Sin ATB o < 2 h",
] as const;
export type KaiserAbx = (typeof KAISER_ABX)[number];

export const KAISER_EXAMS = ["Buen aspecto", "Equívoco", "Enfermedad clínica"] as const;
export type KaiserExam = (typeof KAISER_EXAMS)[number];

export type KaiserVersion = "2017" | "2024";

export type KaiserModel = {
  label: string;
  /** Intercepto según la incidencia local (por 1.000 nacidos vivos). Solo valores de la lista oficial. */
  intercepts: Record<string, number>;
  constant: number;
  /** Coeficiente de temperatura: 2024 usa °C, 2017 usa °F. */
  temp: { unit: "C" | "F"; coef: number };
  ga: number;
  ga2: number;
  rom: number;
  gbs: Record<KaiserGbs, number>;
  abx: Record<KaiserAbx, number>;
  /** Razón de verosimilitud del examen clínico. */
  lr: Record<KaiserExam, number>;
};

export const KAISER_MODELS: Record<KaiserVersion, KaiserModel> = {
  "2024": {
    label: "Actualización 2024 (tamizaje universal de EGB)",
    intercepts: {
      "0.05": 55.6, "0.1": 56.3, "0.2": 57.0, "0.27": 57.3, "0.3": 57.4, "0.4": 57.7, "0.5": 57.9, "0.6": 58.1,
      "0.7": 58.2, "0.8": 58.4, "0.9": 58.5, "1": 58.6, "2": 59.3, "4": 60.0, "5": 60.2,
    },
    constant: 27.25767,
    temp: { unit: "C", coef: 1.53308 },
    ga: -7.72135,
    ga2: 0.09841,
    rom: 0.86773,
    gbs: { Negativo: 0, Positivo: 1.0225, Desconocido: 1.13695 },
    abx: {
      "Amplio espectro > 4 h": -2.34023,
      "Amplio espectro 2–3,9 h": -2.13143,
      "Específico EGB > 2 h": -2.13143,
      "Sin ATB o < 2 h": 0,
    },
    lr: { "Buen aspecto": 0.36, Equívoco: 3.65, "Enfermedad clínica": 14.5 },
  },
  "2017": {
    label: "Original 2017 (sin tamizaje universal de EGB)",
    intercepts: {
      "0.1": 38.952265, "0.2": 39.646367, "0.3": 40.0528, "0.4": 40.3415, "0.5": 40.5656, "0.6": 40.7489,
      "0.7": 40.903919, "0.8": 41.0384, "0.9": 41.1571, "1": 41.263432, "2": 41.965852, "4": 42.676976,
    },
    constant: 0,
    temp: { unit: "F", coef: 0.868 },
    ga: -6.9325,
    ga2: 0.0877,
    rom: 1.2256,
    gbs: { Negativo: 0, Positivo: 0.5771, Desconocido: 0.0427 },
    abx: {
      "Amplio espectro > 4 h": -1.1861,
      "Amplio espectro 2–3,9 h": -1.0488,
      "Específico EGB > 2 h": -1.0488,
      "Sin ATB o < 2 h": 0,
    },
    lr: { "Buen aspecto": 0.41, Equívoco: 5.0, "Enfermedad clínica": 21.2 },
  },
};
