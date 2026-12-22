import type { Context, Values } from "@/clinical-schema";
import { NEUROIMG_TYPES } from "@/clinical-schema/timelines";
import { num } from "./format";
import { KAISER_MIN_GA_WEEKS } from "./kaiser";
import { SCORE_RULES } from "./scores";

/**
 * Contexto que el motor calcula y el esquema usa para mostrar u ocultar secciones y campos.
 * Si falta el dato que lo define, el contexto queda sin definir (no se descarta nada por eso).
 */
export function clinicalContext(values: Values): Context {
  const ga = num(values.gaWeeks);
  const bw = num(values.birthWeight);
  const ctx: Context = {};
  if (ga !== null) {
    ctx.kaiser = ga >= KAISER_MIN_GA_WEEKS;
    ctx.lt36 = ga < 36;
  }
  if (bw !== null) ctx.neocosur = bw >= SCORE_RULES.neoMort.min && bw <= SCORE_RULES.neoMort.max;
  // Prematuro para ROP y exámenes quincenales: < 32 semanas o < 1.500 g (maqueta/schema.js «preterm»).
  if ((ga !== null && ga < 32) || (bw !== null && bw < 1500)) ctx.preterm = true;
  else if (ga !== null && bw !== null) ctx.preterm = false;
  return ctx;
}

/**
 * Contexto que sale de las cronologías: la dilatación ventricular se pregunta con al menos una
 * ecografía, RMN o TAC; los EEG comparten la cronología pero no la abren (docs/12 D20, docs/13 PED-27). Sin esto, la condición no se cumple y la pregunta queda oculta.
 */
export function timelineContext(timelines: {
  neuroimg: readonly Readonly<Record<string, unknown>>[];
}): Context {
  return { neuroImaging: timelines.neuroimg.some((r) => NEUROIMG_TYPES.includes(String(r.type ?? ""))) };
}
