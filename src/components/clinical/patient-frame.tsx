import { notFound } from "next/navigation";
import { UnderConstruction } from "@/components/ui/under-construction";
import { hasPermission, requirePagePermission } from "@/server/access";
import { patientHeader } from "@/server/clinical/patient";
import { todayAR } from "@/server/clinical/today";
import { prisma } from "@/server/db/client";
import { PatientStrip } from "./patient-strip";

// Página de un paso del paciente: encabezado persistente + contenido del paso.
export async function PatientFrame({
  code,
  current,
  children,
}: {
  code: string;
  current: "ingreso" | "internacion" | "egreso";
  children?: React.ReactNode;
}) {
  const session = await requirePagePermission("viewClinical");
  const p = await patientHeader(prisma, decodeURIComponent(code), todayAR());
  if (!p) notFound();
  const sectors = await prisma.sector.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  return (
    <div className="-mx-4 -mt-[18px] sm:-mx-7 sm:-mt-7">
      <PatientStrip
        p={p}
        current={current}
        canEdit={await hasPermission(session, "editClinical")}
        sectors={sectors.map((s) => ({ id: s.id, name: s.name }))}
      />
      <div className="px-4 pt-6 sm:px-7">{children}</div>
    </div>
  );
}

export function StepUnderConstruction({ step }: { step: "egreso" }) {
  const info = {
    egreso: {
      title: "Egreso y epicrisis",
      stage: "Etapa 5",
      description: "Datos de egreso, epicrisis generada, firma, enmiendas y PDF.",
      features: [
        "Condición al egreso o fallecimiento",
        "Pesquisas y vacunas",
        "Epicrisis generada desde las cronologías",
      ],
    },
  }[step];
  return <UnderConstruction {...info} />;
}
