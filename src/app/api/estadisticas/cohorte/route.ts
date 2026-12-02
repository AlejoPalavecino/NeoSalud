import { filterCohort } from "@/clinical-engine/statistics";
import { patientRows } from "@/clinical-engine/stats-tabs";
import { hasPermission } from "@/server/access";
import { writeAudit } from "@/server/audit/audit";
import { currentClient, currentSession } from "@/server/auth";
import { todayAR } from "@/server/clinical/today";
import { prisma } from "@/server/db/client";
import { downloadHeaders, toCsv } from "@/server/exports/csv";
import { pseudonym } from "@/server/exports/pseudonym";
import { loadCohort } from "@/server/stats/cohort";
import { parseStatsQuery, statsFilters } from "@/server/stats/query";

// CSV de la cohorte filtrada de Estadísticas (maqueta btn-stats-csv). Con exportación identificada
// sale con ID y nombre; si no, con seudónimo y sin nombre. Cada descarga queda en auditoría.

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await currentSession();
  if (!session?.mfaVerified || session.user.mustChangePassword)
    return new Response("No autorizado", { status: 401 });
  const identified = await hasPermission(session, "exportFull");
  if (
    !(await hasPermission(session, "viewStats")) ||
    !(identified || (await hasPermission(session, "exportPseudonymized")))
  )
    return new Response("No autorizado", { status: 403 });

  const today = todayAR();
  const [all, sectors] = await Promise.all([
    loadCohort(prisma),
    prisma.sector.findMany({ select: { id: true } }),
  ]);
  const q = parseStatsQuery(
    Object.fromEntries(new URL(req.url).searchParams),
    sectors.map((s) => s.id),
  );
  const filters = statsFilters(q, today);
  const rows = patientRows(filterCohort(all, filters), today);
  const csv = toCsv(
    [
      "id",
      "paciente",
      "eg",
      "peso",
      "sexo",
      "ingreso",
      "dias_internacion",
      "estado",
      "dbp",
      "sepsis_tardia",
      "nec",
    ],
    rows.map((r) => [
      identified ? r.code : pseudonym(r.code),
      identified ? r.name : "",
      r.ga,
      r.weight,
      r.sex,
      r.admit,
      r.days,
      r.status,
      r.dbp,
      r.late,
      r.nec,
    ]),
  );
  const client = await currentClient();
  await prisma.$transaction((tx) =>
    writeAudit(tx, {
      userId: session.user.id,
      role: session.user.role,
      action: "export.cohort_csv",
      entity: "export",
      entityId: "estadisticas",
      ip: client.ip,
      diff: { identified, rows: rows.length, filters },
    }),
  );
  return new Response(csv, {
    headers: downloadHeaders(`neosalud_cohorte_${today}.csv`, "text/csv; charset=utf-8"),
  });
}
