import { notFound } from "next/navigation";
import { AdmissionForm } from "@/components/admission/admission-form";
import { PatientFrame } from "@/components/clinical/patient-frame";
import { indicationsSection } from "@/clinical-engine/drafts";
import { hasPermission, requirePagePermission } from "@/server/access";
import { loadAdmissions, META_SECTION, type MetaData } from "@/server/clinical/record";
import { documentHistory } from "@/server/clinical/documents";
import { financiersByKind, getSettings, listTemplates } from "@/server/config/settings";
import { todayAR } from "@/server/clinical/today";
import { prisma } from "@/server/db/client";

export const metadata = { title: "Ficha de ingreso · NeoSalud" };

export default async function IngresoPage({ params }: { params: Promise<{ code: string }> }) {
  const session = await requirePagePermission("viewClinical");
  const code = decodeURIComponent((await params).code);
  const [a] = await loadAdmissions(prisma, { code });
  if (!a) notFound();
  const [settings, financiers, templates, history, edited, canSign] = await Promise.all([
    getSettings(prisma),
    financiersByKind(prisma),
    listTemplates(prisma, true),
    documentHistory(prisma, a.id, "admission"),
    prisma.indicationSheet.findUnique({ where: { admissionId: a.id }, select: { blocks: true } }),
    hasPermission(session, "signDocuments"),
  ]);
  const toDoc = (d: (typeof history)[number]) => ({
    ...d,
    validatedAt: d.validatedAt?.toISOString() ?? null,
    createdAt: undefined,
  });
  const current = history.filter((d) => d.status !== "amended").at(-1) ?? null;
  const versions = Object.fromEntries(a.raw.sections.map((s) => [s.section, s.version]));
  const meta = (a.raw.sections.find((s) => s.section === META_SECTION)?.data ?? {}) as MetaData;
  return (
    <PatientFrame code={code} current="ingreso">
      <AdmissionForm
        code={code}
        base={a.record}
        versions={versions}
        meta={meta}
        financiers={financiers}
        institution={{ kaiserVersion: settings.kaiserVersion, eosIncidence: settings.eosIncidence }}
        canEdit={await hasPermission(session, "editClinical")}
        signed={current?.status === "validated"}
        sheet={{
          institution: settings.name,
          ready: Boolean(edited?.blocks || (current && indicationsSection(current.body))),
          canEdit: canSign && ["hospitalizado", "ingreso_incompleto"].includes(a.record.status),
        }}
        draft={{
          fullName: a.record.fullName,
          today: todayAR(),
          current: current ? toDoc(current) : null,
          history: history.filter((d) => d.status === "amended").map(toDoc),
          templates: templates.map((t) => ({
            id: t.id,
            name: t.name,
            text: t.text,
            kind: t.kind,
            levels: t.levels,
            requires: t.requires,
            modalities: t.modalities,
            active: t.active,
            example: t.example,
          })),
          canSign,
        }}
      />
    </PatientFrame>
  );
}
