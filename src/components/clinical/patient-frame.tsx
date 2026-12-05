import { notFound } from "next/navigation";
import { hasPermission, requirePagePermission } from "@/server/access";
import { careLevels } from "@/server/clinical/levels";
import { patientHeader } from "@/server/clinical/patient";
import { todayAR } from "@/server/clinical/today";
import { getSettings } from "@/server/config/settings";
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
  const today = todayAR();
  const p = await patientHeader(prisma, decodeURIComponent(code), today);
  if (!p) notFound();
  const [levels, settings] = await Promise.all([careLevels(prisma), getSettings(prisma)]);
  return (
    <div className="-mx-4 -mt-[18px] sm:-mx-7 sm:-mt-7">
      <PatientStrip
        p={p}
        current={current}
        canEdit={await hasPermission(session, "editClinical")}
        levels={levels}
        today={today}
        protocolUrl={settings.levelProtocol}
      />
      <div className="px-4 pt-6 sm:px-7">{children}</div>
    </div>
  );
}
