import { monthsOf } from "@/clinical-engine/indicators";
import { ChartTips } from "@/components/dashboard/chart-tips";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { requirePagePermission } from "@/server/access";
import { todayAR } from "@/server/clinical/today";
import { getSettings } from "@/server/config/settings";
import { prisma } from "@/server/db/client";
import { loadIndicatorModel } from "@/server/stats/dashboard";
import { parseDashboardQuery } from "@/server/stats/dashboard-query";

export const metadata = { title: "Tablero · NeoSalud" };

// Tablero de indicadores (docs/17 PED-66; maqueta viewTablero). Filtros en la URL, cálculo en el servidor.
export default async function TableroPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePagePermission("viewStats");
  const { beds } = await getSettings(prisma);
  const model = await loadIndicatorModel(prisma, beds, todayAR());
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Tablero</h1>
          <p className="page-desc">
            Actividad y resultados del servicio, con las fórmulas del diccionario de indicadores del
            29/12/2026.
          </p>
        </div>
      </div>
      <DashboardView
        model={model}
        q={parseDashboardQuery(await searchParams, monthsOf(model))}
        bedPeriods={{ count: beds.length, first: beds[0]!.beds }}
      />
      <ChartTips />
    </>
  );
}
