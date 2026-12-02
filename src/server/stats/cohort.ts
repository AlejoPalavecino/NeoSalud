import type { SeriesData } from "@/clinical-engine/series";
import type { CohortRecord } from "@/clinical-engine/stats-tabs";
import { SERIES_SECTION } from "@/server/clinical/events";
import { loadAdmissions } from "@/server/clinical/record";
import type { Db } from "@/server/db/client";

// Cohorte de Estadísticas (maqueta statsCohort): todas las internaciones con su tabla de evaluación
// nutricional seriada.

export async function loadCohort(db: Db): Promise<CohortRecord[]> {
  const all = await loadAdmissions(db);
  return all.map(({ record, raw }) => {
    const series = raw.sections.find((s) => s.section === SERIES_SECTION)?.data as SeriesData | undefined;
    return { ...record, growth: series?.growth ?? {} };
  });
}
