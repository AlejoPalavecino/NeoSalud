import { ReceptionBook } from "@/components/receptions/reception-book";
import { receptionKpis } from "@/clinical-engine/receptions";
import { hasPermission, requirePagePermission } from "@/server/access";
import { careLevels } from "@/server/clinical/levels";
import { todayAR } from "@/server/clinical/today";
import { getSettings } from "@/server/config/settings";
import { prisma } from "@/server/db/client";
import { listReceptions } from "@/server/receptions/service";

export const metadata = { title: "Recepciones · NeoSalud" };

// Libro de recepción de nacimientos (docs/11 PED-05; maqueta viewRecepciones).
export default async function RecepcionesPage() {
  const session = await requirePagePermission("viewClinical");
  const [list, levels, settings, canAdd] = await Promise.all([
    listReceptions(prisma),
    careLevels(prisma),
    getSettings(prisma),
    hasPermission(session, "createPatient"),
  ]);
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
      levels={levels.map((l) => ({ id: l.id, name: l.name, description: l.description }))}
      canAdd={canAdd}
      today={todayAR()}
      receivedBy={session.user.fullName}
      protocolUrl={settings.levelProtocol}
      kpis={
        <div className="kpis">
          {kpi("Nacimientos recibidos", k.total, "En el libro")}
          {kpi("Reanimación", `${k.resuscitationPct} %`, `${k.resuscitation} de ${k.total}`)}
          {kpi("Internados en Neo", `${k.toNeoPct} %`, `${k.toNeo} de ${k.total}`)}
          {kpi("Prematuros (< 37 sem)", k.preterm, `${k.lowWeight} con menos de 2.500 g`)}
        </div>
      }
    />
  );
}
