import { notFound } from "next/navigation";
import { PatientFrame } from "@/components/clinical/patient-frame";
import { DischargeForm } from "@/components/discharge/discharge-form";
import { hasPermission, requirePagePermission } from "@/server/access";
import { documentHistory } from "@/server/clinical/documents";
import { loadAdmissions, META_SECTION, type MetaData } from "@/server/clinical/record";
import { todayAR } from "@/server/clinical/today";
import { listTemplates } from "@/server/config/settings";
import { prisma } from "@/server/db/client";

export const metadata = { title: "Egreso y epicrisis · NeoSalud" };

export default async function EgresoPage({ params }: { params: Promise<{ code: string }> }) {
  const session = await requirePagePermission("viewClinical");
  const code = decodeURIComponent((await params).code);
  const [a] = await loadAdmissions(prisma, { code });
  if (!a) notFound();
  const [history, templates] = await Promise.all([
    documentHistory(prisma, a.id, "epicrisis"),
    listTemplates(prisma, true),
  ]);
  const tpl = templates.find((t) => t.kind === "discharge");
  const toDoc = (d: (typeof history)[number]) => ({
    ...d,
    validatedAt: d.validatedAt?.toISOString() ?? null,
    createdAt: undefined,
  });
  const current = history.filter((d) => d.status !== "amended").at(-1) ?? null;
  const versions = Object.fromEntries(a.raw.sections.map((s) => [s.section, s.version]));
  const meta = (a.raw.sections.find((s) => s.section === META_SECTION)?.data ?? {}) as MetaData;
  return (
    <PatientFrame code={code} current="egreso">
      <DischargeForm
        code={code}
        fullName={a.record.fullName}
        base={a.record}
        versions={versions}
        meta={meta}
        today={todayAR()}
        canEdit={await hasPermission(session, "editClinical")}
        canSign={await hasPermission(session, "signDocuments")}
        current={current ? toDoc(current) : null}
        history={history.filter((d) => d.status === "amended").map(toDoc)}
        dischargeTemplate={tpl ? { id: tpl.id, name: tpl.name, text: tpl.text, example: tpl.example } : null}
      />
    </PatientFrame>
  );
}
