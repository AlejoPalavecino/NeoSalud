import { AdmissionList, type AdmissionListItem } from "@/components/clinical/admission-list";
import { QuickAdmissionForm } from "@/components/clinical/quick-admission-form";
import { hasPermission, requirePagePermission } from "@/server/access";
import { todayAR } from "@/server/clinical/today";
import { unitOverview } from "@/server/clinical/unit";
import { prisma } from "@/server/db/client";

export const metadata = { title: "Ingreso · NeoSalud" };

export default async function IngresosPage({ searchParams }: { searchParams: Promise<{ sector?: string }> }) {
  const session = await requirePagePermission("viewClinical");
  const { sector } = await searchParams;
  const today = todayAR();
  const unit = await unitOverview(prisma, today);
  const canCreate = await hasPermission(session, "createPatient");
  const items: AdmissionListItem[] = [
    ...unit.unsignedAdm.map((p) => ({
      ...p,
      group: "pending" as const,
      note: p.status === "ingreso_incompleto" ? "Ingreso incompleto" : "Sin firmar",
    })),
    ...unit.active
      .filter((p) => p.admissionSigned && p.status !== "ingreso_incompleto")
      .map((p) => ({ ...p, group: "signed" as const, note: "Firmado" })),
  ];
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ingreso</h1>
          <p className="page-desc">
            El ingreso rápido abre la cuna con lo mínimo; la ficha completa (antecedentes, parto, reanimación
            y diagnósticos) se termina después y se firma.
          </p>
        </div>
      </div>
      <div className="ing-grid">
        {canCreate && (
          <section className="panel" id="ingreso-rapido">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Ingreso rápido</h2>
                <p className="panel-sub">
                  Solo el nombre es obligatorio. Lo que no completes queda «Sin responder»: la app nunca
                  inventa datos clínicos
                </p>
              </div>
            </div>
            <div className="panel-body">
              <QuickAdmissionForm
                sectors={unit.sectors.map((s) => ({ id: s.id, name: s.name, description: s.description }))}
                presetSector={sector}
                today={today}
                protocolUrl={unit.levelProtocol}
              />
            </div>
          </section>
        )}
        <AdmissionList items={items} />
      </div>
    </>
  );
}
