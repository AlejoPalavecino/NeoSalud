import { num } from "./format";

// Resúmenes calculados de las cronologías de internación (portados de maqueta/engine.js:
// deriveRespiratory, deriveNutrition, deriveCatheters, deriveRopWorst).
//
// Los días de cada evento son días de vida (día 0 = nacimiento). La fecha de corte (`asOf`) se
// recibe como parámetro: el motor no lee el reloj, así un mismo dato da siempre el mismo resultado.

export type Coverage = "completa" | "incompleta" | null;

export type StayInput = {
  gaWeeks: unknown;
  gaDays: unknown;
  birthWeight: unknown;
  birthDate: string | null;
  admitDate: string | null;
  dischargeDate: string | null;
  deceased: boolean;
  /** Fecha de corte para internaciones en curso (aaaa-mm-dd). */
  asOf: string;
};

const DAY_MS = 86_400_000;

export function diffDays(startIso: string | null, endIso: string): number {
  if (!startIso) return 0;
  const a = Date.parse(`${startIso}T00:00:00Z`);
  const b = Date.parse(`${endIso}T00:00:00Z`);
  return Math.max(0, Math.round((b - a) / DAY_MS));
}

/** Días de internación: del ingreso (o nacimiento) al egreso (o la fecha de corte). */
export function stayDays(s: StayInput): number {
  return diffDays(s.admitDate || s.birthDate, s.dischargeDate || s.asOf);
}

/** Día de vida en una fecha. */
export function dayOfLife(birthDate: string | null, iso: string | null): number | null {
  if (!birthDate || !iso) return null;
  return diffDays(birthDate, iso);
}

// ---------------------------------------------------------------------------------------------
// Respiratorio

export const MODALITIES = [
  "AA",
  "O2",
  "CN",
  "CNAF",
  "CPAP",
  "NIPPV",
  "BiPAP",
  "VMC",
  "VAFO",
  "ECMO",
] as const;
export type Modality = (typeof MODALITIES)[number];

export type RespEvent = {
  day: number;
  modality: string | null;
  fio2: unknown;
  flow: unknown;
  /** Óxido nítrico inhalado: terapia asociada a VMC o VAFO («Sí» / «No»). */
  ino?: string | null;
};

/** Modalidades en las que se registra iNO (pedido del servicio, 10/12/2026). */
export const INO_MODALITIES = ["VMC", "VAFO"] as const;

export type RespiratorySummary = {
  complete: boolean;
  eventCount: number;
  totals: {
    o2: number;
    cpap: number;
    cn: number;
    cnaf: number;
    vni: number;
    vmc: number;
    vafo: number;
    ino: number;
  };
  maxFio224: number | null;
  o2Day28: string;
  o2At36w: string;
  vmiAt36w: string;
  jensen: string;
  bancalari: string;
  /** true / false / null (falta dato) / "na" (no aplica). */
  hasDbp: boolean | null | "na";
  ventDays: number;
};

const NON_INVASIVE_HIGH = ["CPAP", "NIPPV", "BiPAP", "CNAF"];

export function deriveRespiratory(
  events: readonly RespEvent[],
  coverage: Coverage,
  s: StayInput,
): RespiratorySummary {
  const sorted = [...events].sort((a, b) => a.day - b.day);
  const lastDay = sorted.at(-1)?.day;
  const stay = Math.max(stayDays(s), lastDay !== undefined ? lastDay + 1 : 0);
  const complete = coverage === "completa";

  const totals = { o2: 0, cpap: 0, cn: 0, cnaf: 0, vni: 0, vmc: 0, vafo: 0, ino: 0 };
  let maxFio224: number | null = null;
  sorted.forEach((ev, i) => {
    const next = i + 1 < sorted.length ? sorted[i + 1]!.day : stay;
    const dur = Math.max(0, next - ev.day);
    const fio2 = num(ev.fio2);
    if (ev.day === 0 && fio2 !== null) maxFio224 = maxFio224 === null ? fio2 : Math.max(maxFio224, fio2);
    if (ev.modality !== "AA") totals.o2 += dur;
    if (ev.modality === "CPAP") totals.cpap += dur;
    if (ev.modality === "CN") totals.cn += dur;
    if (ev.modality === "CNAF") totals.cnaf += dur;
    if (ev.modality === "NIPPV" || ev.modality === "BiPAP") totals.vni += dur;
    if (ev.modality === "VMC") totals.vmc += dur;
    if (ev.modality === "VAFO") totals.vafo += dur;
    // iNO: cuenta los días del tramo de VMC o VAFO en que se indicó.
    if ((ev.modality === "VMC" || ev.modality === "VAFO") && ev.ino === "Sí") totals.ino += dur;
  });

  const at = (day: number) => {
    let cur: RespEvent | null = null;
    for (const ev of sorted) if (ev.day <= day) cur = ev;
    return cur;
  };

  const ga = num(s.gaWeeks);
  const r: Omit<RespiratorySummary, "complete" | "eventCount" | "totals" | "maxFio224" | "ventDays"> = {
    o2Day28: "Desconocido (cronología incompleta)",
    o2At36w: "No aplica",
    vmiAt36w: "No aplica",
    jensen: "No aplica",
    bancalari: "No aplica",
    hasDbp: null,
  };

  if (ga === null) {
    Object.assign(r, {
      o2Day28: "Sin EG registrada",
      o2At36w: "Sin EG registrada",
      vmiAt36w: "Sin EG registrada",
      jensen: "No evaluable: falta la edad gestacional",
      bancalari: "No evaluable: falta la edad gestacional",
    });
  } else if (ga >= 32) {
    r.hasDbp = "na";
    r.o2Day28 = complete ? (stay >= 28 && at(28)?.modality !== "AA" ? "Sí" : "No") : "Incompleta";
  } else if (!complete) {
    Object.assign(r, {
      o2Day28: "Sin confirmar (cronología incompleta)",
      o2At36w: "Sin confirmar",
      vmiAt36w: "Sin confirmar",
      jensen: "Pendiente de cierre de cronología",
      bancalari: "Pendiente de cierre de cronología",
    });
  } else if (s.deceased && stay < 28) {
    Object.assign(r, {
      hasDbp: "na",
      o2Day28: "Fallecido antes del día 28",
      jensen: "No evaluable (fallecido < 28 d)",
      bancalari: "No evaluable",
    });
  } else {
    const day36w = Math.max(0, (36 - ga) * 7 - (num(s.gaDays) ?? 0));
    const m28 = stay >= 28 ? at(28) : null;
    const onO2At28 = Boolean(m28 && m28.modality !== "AA");
    r.o2Day28 = stay < 28 ? "Aún < 28 días" : onO2At28 ? "Sí" : "No";

    if (stay < day36w) {
      Object.assign(r, {
        o2At36w: "Aún < 36 sem EGC",
        vmiAt36w: "Aún < 36 sem EGC",
        jensen: "Pendiente (EGC < 36 sem)",
        bancalari: "Pendiente (EGC < 36 sem)",
      });
    } else {
      const m36 = at(day36w);
      const mod36 = m36?.modality ?? null;
      const onO2At36 = Boolean(m36 && mod36 !== "AA");
      const onVmiAt36 = mod36 === "VMC" || mod36 === "VAFO";
      r.o2At36w = onO2At36 ? "Sí" : "No";
      r.vmiAt36w = onVmiAt36 ? "Sí" : "No";
      const flow = num(m36?.flow);
      const fio2 = num(m36?.fio2);

      if (!onO2At28 && !onO2At36) {
        Object.assign(r, { hasDbp: false, jensen: "Sin DBP", bancalari: "Sin DBP" });
      } else if (onVmiAt36) {
        Object.assign(r, {
          hasDbp: true,
          jensen: "Grado 3 (ventilación mecánica invasiva)",
          bancalari: "Severa",
        });
      } else if (onO2At36 && mod36 === "CN" && flow === null) {
        // Diferencia con la maqueta: allí un flujo sin registrar contaba como 0 (grado 1).
        Object.assign(r, {
          hasDbp: true,
          jensen: "No evaluable: falta el flujo de la cánula a las 36 sem",
          bancalari:
            fio2 === null ? "No evaluable: falta la FiO₂ a las 36 sem" : fio2 >= 30 ? "Severa" : "Moderada",
        });
      } else if (onO2At36 && (NON_INVASIVE_HIGH.includes(mod36 ?? "") || (flow ?? 0) > 2)) {
        Object.assign(r, {
          hasDbp: true,
          jensen: "Grado 2 (cánula > 2 L/min o soporte no invasivo)",
          // Diferencia con la maqueta: allí una FiO₂ sin registrar contaba como 21 %.
          bancalari:
            fio2 === null ? "No evaluable: falta la FiO₂ a las 36 sem" : fio2 >= 30 ? "Severa" : "Moderada",
        });
      } else if (onO2At36) {
        Object.assign(r, { hasDbp: true, jensen: "Grado 1 (cánula <= 2 L/min)", bancalari: "Moderada" });
      } else {
        Object.assign(r, {
          hasDbp: true,
          jensen: "Sin soporte a las 36 sem (O2 al día 28)",
          bancalari: "Leve",
        });
      }
    }
  }

  return {
    complete,
    eventCount: sorted.length,
    totals,
    maxFio224,
    ...r,
    ventDays: totals.vmc + totals.vafo,
  };
}

// ---------------------------------------------------------------------------------------------
// Nutrición

export type NutrEvent = {
  day: number;
  route: string | null;
  event: string | null;
  ccKg: unknown;
  milk: string | null;
  detail?: string | null;
};

export type NutritionSummary = {
  complete: boolean;
  nptDays: number;
  enteralStartDay: number | null;
  startedHumanMilk: boolean | null;
  day100cc: number | null;
  fortificationDay: number | null;
  probioticsDay: number | null;
};

export function deriveNutrition(
  events: readonly NutrEvent[],
  coverage: Coverage,
  s: StayInput,
): NutritionSummary {
  const sorted = [...events].sort((a, b) => a.day - b.day);
  const cc = (e: NutrEvent) => num(e.ccKg) ?? 0;
  const enteralStart = sorted.find((e) => e.route === "Enteral" && cc(e) > 0);
  const reach100 = sorted.find((e) => e.route === "Enteral" && cc(e) >= 100);
  const fort = sorted.find((e) => /fortif/i.test(e.event ?? "") || /fortif/i.test(e.milk ?? ""));
  const nptStart = sorted.find((e) => e.route === "Parenteral" && /inicio/i.test(e.event ?? ""));
  const nptStop = sorted.find((e) => e.route === "Parenteral" && /suspensi/i.test(e.event ?? ""));
  const probiotics = sorted.find((e) => e.event === "Inicio de probióticos");
  let nptDays = 0;
  if (nptStart)
    nptDays = nptStop ? Math.max(1, nptStop.day - nptStart.day) : Math.max(1, stayDays(s) - nptStart.day);
  return {
    complete: coverage === "completa",
    nptDays,
    enteralStartDay: enteralStart ? enteralStart.day : null,
    startedHumanMilk: enteralStart
      ? /materna|calostro/i.test(enteralStart.milk || enteralStart.detail || "")
      : null,
    day100cc: reach100 ? reach100.day : null,
    fortificationDay: fort ? fort.day : null,
    probioticsDay: probiotics ? probiotics.day : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Catéteres

export type Catheter = { type: string | null; insertDay: unknown; removeDay: unknown };

export function deriveCatheters(list: readonly Catheter[], s: StayInput) {
  const byType: Record<string, number> = { CVU: 0, CAU: 0, PICC: 0, CVC: 0 };
  let totalDays = 0;
  const stay = stayDays(s);
  for (const c of list) {
    // Sin fecha de retiro: sigue colocado hasta el egreso o la fecha de corte.
    const end = num(c.removeDay) ?? stay;
    const d = Math.max(0, end - (num(c.insertDay) ?? 0));
    const t = c.type ?? "Otro";
    byType[t] = (byType[t] ?? 0) + d;
    totalDays += d;
  }
  return { count: list.length, totalDays, byType };
}

// ---------------------------------------------------------------------------------------------
// Retinopatía del prematuro

export type RopExam = {
  stage: string | null;
  zone: string | null;
  plus: string | null;
  treatment: string | null;
};

export type RopSummary = {
  inRisk: boolean | null;
  worstStage?: number | null;
  zone?: string | null;
  plus?: string | null;
  treated?: boolean;
  summary: string;
};

/** Población en riesgo de ROP: < 32 semanas o ≤ 1.500 g. */
export function ropInRisk(gaWeeks: unknown, birthWeight: unknown): boolean | null {
  const ga = num(gaWeeks);
  const bw = num(birthWeight);
  if ((ga !== null && ga < 32) || (bw !== null && bw <= 1500)) return true;
  return ga === null || bw === null ? null : false;
}

export function deriveRopWorst(
  exams: readonly RopExam[],
  gaWeeks: unknown,
  birthWeight: unknown,
): RopSummary {
  const inRisk = ropInRisk(gaWeeks, birthWeight);
  if (inRisk === null && !exams.length)
    return {
      inRisk: null,
      worstStage: null,
      treated: false,
      summary: "No se puede definir el riesgo: faltan EG o peso al nacer",
    };
  if (inRisk === false) return { inRisk: false, summary: "Fuera de riesgo (No aplica)" };
  if (!exams.length)
    return {
      inRisk: true,
      worstStage: null,
      treated: false,
      summary: "Sin controles registrados (deuda de registro)",
    };
  let worst = exams[0]!;
  let treated = false;
  for (const ex of exams) {
    if (Number(ex.stage) > Number(worst.stage)) worst = ex;
    if (/láser|laser|anti-vegf|cirug/i.test(ex.treatment ?? "")) treated = true;
  }
  const stage = Number(worst.stage);
  return {
    inRisk: true,
    worstStage: stage,
    zone: worst.zone,
    plus: worst.plus,
    treated,
    summary:
      stage === 0
        ? "Sin ROP (vascularización completa / estadio 0)"
        : `Estadio ${worst.stage} · Zona ${worst.zone} · Plus: ${worst.plus}${treated ? " · Tratada" : ""}`,
  };
}
