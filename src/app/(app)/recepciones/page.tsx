import { ReceptionBook } from "@/components/receptions/reception-book";
import { receptionKpis } from "@/clinical-engine/receptions";
import { hasPermission, requirePagePermission } from "@/server/access";
import { careLevels } from "@/server/clinical/levels";
import { todayAR } from "@/server/clinical/today";
import { getSettings } from "@/server/config/settings";
import { prisma } from "@/server/db/client";
import { parseReceptionPeriod, RECEPTION_PERIODS, receptionsSince } from "@/server/receptions/period";
import { listReceptionsWithStatus } from "@/server/receptions/service";

export const metadata = { title: "Recepciones · NeoSalud" };

// Libro de recepción de nacimientos (docs/11 PED-05; maqueta viewRecepciones).
export default async function RecepcionesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePagePermission("viewClinical");
  const today = todayAR();
  const period = parseReceptionPeriod((await searchParams).periodo);
  const since = receptionsSince(period, today);
  const [all, levels, settings, canAdd] = await Promise.all([
    listReceptionsWithStatus(prisma, today),
    careLevels(prisma),
    getSettings(prisma),
    hasPermission(session, "createPatient"),
  ]);
  const list = all.filter((r) => r.birthDate >= since);
  const k = receptionKpis(list);
  const kpi = (label: string, value: string | number, note: string) => (
    <div className="kpi kpi-static">
      <span className="kpi-label">{label}</span>
      <span className="kpi-value num">{value}</span>
      <span className="kpi-note">{note}</span>
    </div>
  );
  return (
    <ReceptionBook
      list={list}
      total={all.length}
      period={period}
      levels={levels.map((l) => ({ id: l.id, name: l.name, description: l.description }))}
      canAdd={canAdd}
      today={today}
      receivedBy={session.user.fullName}
      protocolUrl={settings.levelProtocol}
      kpis={
        <div className="kpis">
          {kpi("Nacimientos recibidos", k.total, RECEPTION_PERIODS.find(([id]) => id === period)![1])}
          {kpi("Reanimación", `${k.resuscitationPct} %`, `${k.resuscitation} de ${k.total}`)}
          {kpi("Internados en Neo", `${k.toNeoPct} %`, `${k.toNeo} de ${k.total}`)}
          {kpi("Prematuros (< 37 sem)", k.preterm, `${k.lowWeight} con menos de 2.500 g`)}
        </div>
      }
    />
  );
}
