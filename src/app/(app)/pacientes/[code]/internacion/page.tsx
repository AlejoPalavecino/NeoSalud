import { notFound } from "next/navigation";
import { PatientFrame } from "@/components/clinical/patient-frame";
import { HospitalizationView } from "@/components/hospitalization/hospitalization-view";
import { hasPermission, requirePagePermission } from "@/server/access";
import { loadAdmissions, META_SECTION, type MetaData } from "@/server/clinical/record";
import type { SeriesData } from "@/clinical-engine/series";
import { SERIES_SECTION } from "@/server/clinical/events";
import { careLevels } from "@/server/clinical/levels";
import { todayAR } from "@/server/clinical/today";
import { prisma } from "@/server/db/client";

export const metadata = { title: "Internación · NeoSalud" };

export default async function InternacionPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await requirePagePermission("viewClinical");
  const code = decodeURIComponent((await params).code);
  const { tab } = await searchParams;
  const [a] = await loadAdmissions(prisma, { code });
  if (!a) notFound();
  const versions = Object.fromEntries(a.raw.sections.map((s) => [s.section, s.version]));
  const seriesSection = a.raw.sections.find((s) => s.section === SERIES_SECTION);
  const meta = (a.raw.sections.find((s) => s.section === META_SECTION)?.data ?? {}) as MetaData;
  return (
    <PatientFrame code={code} current="internacion">
      <HospitalizationView
        code={code}
        base={a.record}
        versions={versions}
        meta={meta}
        asOf={todayAR()}
        canEdit={await hasPermission(session, "editClinical")}
        initialTab={tab}
        epicrisisSigned={a.raw.documents.some((d) => d.kind === "epicrisis" && d.status === "validated")}
        series={{ data: (seriesSection?.data ?? {}) as SeriesData, version: seriesSection?.version ?? 0 }}
        levels={await careLevels(prisma)}
        eventVersions={Object.fromEntries(a.raw.events.map((e) => [e.id, e.version]))}
      />
    </PatientFrame>
  );
}
