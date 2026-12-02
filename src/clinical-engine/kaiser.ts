import {
  KAISER_ABX,
  KAISER_EXAMS,
  KAISER_GBS,
  KAISER_MODELS,
  type KaiserAbx,
  type KaiserExam,
  type KaiserGbs,
  type KaiserModel,
  type KaiserVersion,
} from "@/reference-data/kaiser";
import { num } from "./format";

// Calculadora Kaiser de sepsis precoz (portada de maqueta/engine.js calcKaiser).
//   logit = intercepto(incidencia) + c + temperatura + EG + EG² + (horas RPM + 0,05)^0,2 + EGB + ATB
//   riesgo posterior = odds × razón de verosimilitud del examen clínico.
// No inventa datos: si falta uno, informa cuál (docs/09 §0.3).

export type KaiserInput = {
  version?: KaiserVersion;
  /** Incidencia local por 1.000 nacidos vivos (Configuración del servicio). */
  incidence: number | null;
  gaWeeks: unknown;
  gaDays: unknown;
  maxTempC: unknown;
  romHours: unknown;
  gbs: unknown;
  maternalAbx: unknown;
  examStatus?: unknown;
};

export type KaiserRecommendation = {
  action: string;
  vitals: string;
  severity: "ok" | "warn" | "danger";
};

export type KaiserResult =
  | { applicable: false }
  | { applicable: true; ready: false; missing: string[] }
  | {
      applicable: true;
      ready: true;
      version: KaiserVersion;
      versionLabel: string;
      /** Incidencia efectivamente usada (la más cercana de la lista oficial). */
      incidence: number;
      riskBirth: number;
      byExam: Record<KaiserExam, KaiserRecommendation & { posterior: number }>;
      examStatus: KaiserExam | null;
      posterior: number | null;
    };

export const KAISER_MIN_GA_WEEKS = 35;

/** La calculadora oficial solo acepta incidencias de su lista: se usa la más cercana. */
export function kaiserIncidence(model: KaiserModel, wanted: number): number {
  const keys = Object.keys(model.intercepts).map(Number);
  return keys.reduce((best, k) => (Math.abs(k - wanted) < Math.abs(best - wanted) ? k : best), keys[0]!);
}

/** Recomendación oficial según el riesgo posterior (por 1.000) y el examen. */
export function kaiserRecommendation(
  posterior: number,
  riskBirth: number,
  exam: KaiserExam,
): KaiserRecommendation {
  if (exam === "Enfermedad clínica")
    return {
      action: posterior < 1 ? "Considerar antibióticos empíricos" : "Antibióticos empíricos",
      vitals: "Controles en UCIN",
      severity: "danger",
    };
  if (posterior >= 3)
    return { action: "Antibióticos empíricos", vitals: "Controles en UCIN", severity: "danger" };
  if (posterior >= 1)
    return { action: "Hemocultivo", vitals: "Signos vitales cada 4 h por 24 h", severity: "warn" };
  return {
    action: "Sin cultivo ni antibióticos",
    vitals: riskBirth >= 1 ? "Signos vitales cada 4 h por 24 h" : "Controles de rutina",
    severity: "ok",
  };
}

function isOneOf<T extends string>(list: readonly T[], v: unknown): v is T {
  return typeof v === "string" && (list as readonly string[]).includes(v);
}

const per1000 = (odds: number) => Number(((1000 * odds) / (1 + odds)).toFixed(2));

export function calcKaiser(input: KaiserInput): KaiserResult {
  const ga = num(input.gaWeeks);
  if (ga === null || ga < KAISER_MIN_GA_WEEKS) return { applicable: false };
  const version: KaiserVersion = input.version ?? "2024";
  const model = KAISER_MODELS[version];

  const days = num(input.gaDays);
  const temp = num(input.maxTempC);
  const rom = num(input.romHours);
  const missing: string[] = [];
  // A diferencia de la maqueta, los días de EG no se asumen 0: la calculadora oficial los pide.
  if (days === null) missing.push("días de edad gestacional");
  if (temp === null) missing.push("temperatura materna máxima");
  if (rom === null) missing.push("horas de bolsa rota");
  if (!isOneOf(KAISER_GBS, input.gbs)) missing.push("estado de estreptococo grupo B");
  if (!isOneOf(KAISER_ABX, input.maternalAbx)) missing.push("antibióticos intraparto (categoría Kaiser)");
  if (input.incidence === null || !(input.incidence > 0)) missing.push("incidencia local (Configuración)");
  if (missing.length || days === null || temp === null || rom === null || input.incidence === null)
    return { applicable: true, ready: false, missing };

  const gbs = input.gbs as KaiserGbs;
  const abx = input.maternalAbx as KaiserAbx;
  const incidence = kaiserIncidence(model, input.incidence);
  const gaDec = ga + days / 7;
  const tempValue = model.temp.unit === "C" ? temp : (temp * 9) / 5 + 32;
  const logit =
    model.intercepts[String(incidence)]! +
    model.constant +
    model.temp.coef * tempValue +
    model.ga * gaDec +
    model.ga2 * gaDec * gaDec +
    model.rom * Math.pow(rom + 0.05, 0.2) +
    model.gbs[gbs] +
    model.abx[abx];
  const odds = Math.exp(logit);
  const riskBirth = per1000(odds);

  const byExam = Object.fromEntries(
    KAISER_EXAMS.map((exam) => {
      const posterior = per1000(odds * model.lr[exam]);
      return [exam, { posterior, ...kaiserRecommendation(posterior, riskBirth, exam) }];
    }),
  ) as Record<KaiserExam, KaiserRecommendation & { posterior: number }>;

  const examStatus = isOneOf(KAISER_EXAMS, input.examStatus) ? input.examStatus : null;
  return {
    applicable: true,
    ready: true,
    version,
    versionLabel: model.label,
    incidence,
    riskBirth,
    byExam,
    examStatus,
    posterior: examStatus ? byExam[examStatus].posterior : null,
  };
}
