import Link from "next/link";
import { computeStatistics, filterCohort } from "@/clinical-engine/statistics";
import {
  byGaTab,
  infectionsTab,
  nutritionTab,
  patientRows,
  populationTab,
  respiratoryTab,
  type CohortRecord,
} from "@/clinical-engine/stats-tabs";
import { PatientsTable } from "@/components/stats/patients-table";
import { StatsFiltersBar } from "@/components/stats/stats-filters";
import {
  ByGaTab,
  InfectionsTab,
  NutritionTab,
  PopulationTab,
  RespiratoryTab,
  SummaryTab,
} from "@/components/stats/stats-views";
import { hasPermission, requirePagePermission } from "@/server/access";
import { careLevels } from "@/server/clinical/levels";
import { todayAR } from "@/server/clinical/today";
import { getSettings } from "@/server/config/settings";
import { prisma } from "@/server/db/client";
import { serviceOccupancy } from "@/clinical-engine/care-levels";
import { loadCohort } from "@/server/stats/cohort";
import { parseStatsQuery, STATS_TABS, statsFilters, statsSearch } from "@/server/stats/query";

export const metadata = { title: "Estadísticas · NeoSalud" };

// Estadísticas (maqueta viewEstadisticas): filtros en la URL, cohorte calculada en el servidor con el
// motor y una pestaña por tema. Cada tasa dice sobre cuántos bebés se calcula.
export default async function EstadisticasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePagePermission("viewStats");
  const today = todayAR();
  const [all, sectors, settings] = await Promise.all([
    loadCohort(prisma),
    careLevels(prisma),
    getSettings(prisma),
  ]);
  const q = parseStatsQuery(
    await searchParams,
    sectors.map((s) => s.id),
  );
  const cohort = filterCohort(all, statsFilters(q, today)) as CohortRecord[];
  const st = computeStatistics(cohort, {}, today);
  const identified = await hasPermission(session, "exportFull");
  const canExport = identified || (await hasPermission(session, "exportPseudonymized"));

  let body: React.ReactNode;
  if (!cohort.length)
    body = (
      <div className="empty-state">
        <strong>Ningún paciente cumple los filtros</strong>Probá ampliar el período o quitar algún filtro.
      </div>
    );
  else if (q.tab === "poblacion")
    body = (
      <PopulationTab
        data={populationTab(cohort, today, sectors)}
        occupancy={serviceOccupancy(
          all.filter((r) => r.status === "hospitalizado" || r.status === "ingreso_incompleto").length,
          settings.serviceBeds,
        )}
      />
    );
  else if (q.tab === "respiratorio") body = <RespiratoryTab data={respiratoryTab(cohort, today)} />;
  else if (q.tab === "infecciones") body = <InfectionsTab data={infectionsTab(cohort)} st={st} />;
  else if (q.tab === "nutricion") body = <NutritionTab data={nutritionTab(cohort, today)} st={st} />;
  else if (q.tab === "por-eg") body = <ByGaTab data={byGaTab(cohort, today)} />;
  else if (q.tab === "pacientes")
    body = canExport ? (
      <PatientsTable
        rows={patientRows(cohort, today)}
        csvHref={`/api/estadisticas/cohorte${statsSearch(q, { tab: "resumen" })}`}
        identified={identified}
      />
    ) : (
      <PatientsTable rows={patientRows(cohort, today)} csvHref="" identified={false} />
    );
  else body = <SummaryTab st={st} />;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Estadísticas</h1>
          <p className="page-desc">
            Análisis de la unidad con filtros. Cada tasa dice sobre cuántos bebés se calcula; un bebé sin el
            dato no se cuenta como sano, se muestra aparte como pendiente.
          </p>
        </div>
      </div>
      <StatsFiltersBar
        q={q}
        today={today}
        sectors={sectors.map((s) => ({ id: s.id, name: s.name }))}
        count={cohort.length}
        total={all.length}
      />
      <div className="seg stats-seg" role="tablist" aria-label="Secciones de estadísticas">
        {STATS_TABS.map(([id, label]) => (
          <Link
            key={id}
            className={`seg-btn${q.tab === id ? " is-on" : ""}`}
            role="tab"
            aria-selected={q.tab === id}
            href={`/estadisticas${statsSearch(q, { tab: id })}`}
            scroll={false}
          >
            {label}
          </Link>
        ))}
      </div>
      {body}
    </>
  );
}
