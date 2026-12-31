import { buildModel, type BedPeriod, type IndicatorModel } from "@/clinical-engine/indicators";
import { loadAdmissions } from "@/server/clinical/record";
import type { Db } from "@/server/db/client";
import { listReceptions, toBirthRecord } from "@/server/receptions/service";

// Datos del Tablero (docs/17 PED-66): internaciones, libro de recepciones y camas de cada fecha.

export async function loadIndicatorModel(db: Db, beds: BedPeriod[], today: string): Promise<IndicatorModel> {
  const [admissions, receptions] = await Promise.all([loadAdmissions(db), listReceptions(db)]);
  return buildModel({
    records: admissions.map((a) => a.record),
    births: receptions.map(toBirthRecord),
    beds,
    today,
  });
}
