import { TIMELINES, type TimelineId } from "@/clinical-schema/timelines";

// Dónde guarda la maqueta cada cronología. Los diagnósticos por sistema comparten una lista
// (hosp.sysDiagnoses) y se separan por sistema; en el producto, cada sistema es su cronología.

export const MAQUETA_LIST: Record<TimelineId, string> = {
  resp: "respEvents",
  nutr: "nutrEvents",
  iaas: "iaasEpisodes",
  cath: "catheters",
  tx: "transfusions",
  rop: "ropExams",
  surg: "surgeries",
  dxResp: "sysDiagnoses",
  dxCardio: "sysDiagnoses",
  dxInfec: "sysDiagnoses",
  dxNeuro: "sysDiagnoses",
  dxMetab: "sysDiagnoses",
  cardio: "cardioEvents",
  neuroimg: "neuroImaging",
  metab: "metabEvents",
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export function maquetaRecords(p: any, id: TimelineId): any[] {
  const all: any[] = p.hosp?.[MAQUETA_LIST[id]] ?? [];
  const system = TIMELINES[id].system;
  return system ? all.filter((r) => r.system === system) : all;
}
