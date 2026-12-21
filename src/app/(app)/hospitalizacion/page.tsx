import Link from "next/link";
import type { SeriesData } from "@/clinical-engine/series";
import { fmtGa, fmtWeight } from "@/clinical-engine/format";
import { hospitalizationDays } from "@/clinical-engine/summary";
import { correctedGaFact, dayOfLife, hospitalizationPending, isActive } from "@/clinical-engine/unit";
import { StatusPill } from "@/components/clinical/format";
import {
  HospitalizationList,
  type HospitalizationListItem,
  type ListFilter,
} from "@/components/hospitalization/hospitalization-list";
import { HospitalizationView } from "@/components/hospitalization/hospitalization-view";
import { hasPermission, requirePagePermission } from "@/server/access";
import { SERIES_SECTION } from "@/server/clinical/events";
import { loadAdmissions, META_SECTION, type MetaData } from "@/server/clinical/record";
import { careLevels } from "@/server/clinical/levels";
import { isolationText, NO_ISOLATION } from "@/clinical-engine/care-levels";
import { CareLevelDialog } from "@/components/clinical/sector-dialog";
import { IsolationDialog } from "@/components/clinical/isolation-dialog";
import { getSettings } from "@/server/config/settings";
import { todayAR } from "@/server/clinical/today";
import { prisma } from "@/server/db/client";

export const metadata = { title: "Hospitalización y epicrisis · NeoSalud" };

// Hospitalización y epicrisis (maqueta viewHE): lista de pacientes y el elegido, con sus pestañas.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ p?: string; f?: string; tab?: string }>;
}) {
  const session = await requirePagePermission("viewClinical");
  const { p, f, tab } = await searchParams;
  const asOf = todayAR();
  const [all, levels, settings] = await Promise.all([
    loadAdmissions(prisma),
    careLevels(prisma),
    getSettings(prisma),
  ]);
  const sorted = [...all].sort(
    (a, b) =>
      Number(isActive(b.record)) - Number(isActive(a.record)) ||
      a.record.fullName.localeCompare(b.record.fullName, "es"),
  );
  const items: HospitalizationListItem[] = sorted.map(({ record: r }) => ({
    code: r.code,
    fullName: r.fullName,
    hc: (r.values.hc as string) ?? null,
    gaWeeks: r.values.gaWeeks ?? null,
    gaDays: r.values.gaDays ?? null,
    birthWeight: r.values.birthWeight ?? null,
    status: r.status,
    active: isActive(r),
    dayOfLife: dayOfLife(r, asOf),
    pending: hospitalizationPending(r, asOf),
  }));

  const chosen =
    (p && sorted.find((a) => a.record.code === p)) || sorted.find((a) => isActive(a.record)) || null;
  // Un egresado elegido no queda oculto por el filtro de internados.
  const filter: ListFilter =
    f === "egresados" || f === "todos" ? f : chosen && !isActive(chosen.record) ? "todos" : "activos";
  const [canEdit, canCreate] = await Promise.all([
    hasPermission(session, "editClinical"),
    hasPermission(session, "createPatient"),
  ]);

  const list = (
    <HospitalizationList
      key={filter}
      items={items}
      selected={chosen?.record.code ?? null}
      initialFilter={filter}
      canCreate={canCreate}
    />
  );
  if (!chosen)
    return (
      <div className="he">
        {list}
        <section className="he-main">
          <div className="empty-state">
            <strong>Elegí un paciente</strong>
          </div>
        </section>
      </div>
    );

  const r = chosen.record;
  const active = isActive(r);
  const dol = dayOfLife(r, asOf);
  const facts = [
    `${fmtGa(r.values.gaWeeks, r.values.gaDays)} semanas`,
    fmtWeight(r.values.birthWeight, "peso sin dato"),
    dol === null ? null : active ? `día ${dol} de vida` : `${hospitalizationDays(r, asOf)} días internado`,
    correctedGaFact(r, asOf),
    active && r.sector ? (levels.find((s) => s.id === r.sector)?.name ?? null) : null,
  ].filter(Boolean);
  const series = chosen.raw.sections.find((s) => s.section === SERIES_SECTION);
  const meta = (chosen.raw.sections.find((s) => s.section === META_SECTION)?.data ?? {}) as MetaData;

  return (
    <div className="he">
      {list}
      <section className="he-main">
        <header className="he-head">
          <div className="he-head-id">
            <h1 className="he-title">{r.fullName}</h1>
            <StatusPill status={r.status} />
            {active && r.isolation?.active && (
              <span className="iso-badge" title={r.isolation.reason ?? undefined}>
                {isolationText(r.isolation)}
              </span>
            )}
          </div>
          <p className="he-facts">
            {facts.join(" · ")} <span className="mono">{(r.values.hc as string) || r.code}</span>
          </p>
          <div className="he-head-actions">
            {/* Los mismos diálogos de la ficha de ingreso (docs/13 PED-31). */}
            {canEdit && active && (
              <>
                <CareLevelDialog
                  code={r.code}
                  fullName={r.fullName}
                  current={r.sector}
                  levels={levels}
                  history={r.levelHistory ?? []}
                  today={asOf}
                  protocolUrl={settings.levelProtocol}
                />
                <IsolationDialog
                  code={r.code}
                  fullName={r.fullName}
                  levelName={r.sector ? (levels.find((s) => s.id === r.sector)?.name ?? null) : null}
                  isolation={r.isolation ?? NO_ISOLATION}
                  today={asOf}
                />
              </>
            )}
            <Link className="btn btn-ghost btn-sm" href={`/pacientes/${encodeURIComponent(r.code)}/ingreso`}>
              Ficha de ingreso
            </Link>
          </div>
        </header>
        <HospitalizationView
          key={r.code}
          code={r.code}
          base={r}
          versions={Object.fromEntries(chosen.raw.sections.map((s) => [s.section, s.version]))}
          meta={meta}
          asOf={asOf}
          canEdit={canEdit}
          initialTab={tab}
          levels={levels}
          eventVersions={Object.fromEntries(chosen.raw.events.map((e) => [e.id, e.version]))}
          epicrisisSigned={chosen.raw.documents.some(
            (d) => d.kind === "epicrisis" && d.status === "validated",
          )}
          series={{ data: (series?.data ?? {}) as SeriesData, version: series?.version ?? 0 }}
        />
      </section>
    </div>
  );
}
