"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { fmtGa, fmtWeight } from "@/clinical-engine/format";
import { deriveAnticonvulsants } from "@/clinical-engine/neuro";
import type { ClinicalRecord } from "@/clinical-engine/record";
import {
  appliesTo,
  HOSPITALIZATION_TABS,
  shownPanels,
  tabProgress,
  tabSections,
  type HospitalizationTab,
  type TabPanel,
} from "@/clinical-engine/unit";
import { SchemaSection } from "@/components/admission/schema-section";
import { RecordNotices, useRecordState } from "@/components/record/use-record-state";
import type { MetaData } from "@/server/clinical/record";
import type { SeriesData } from "@/clinical-engine/series";
import { HospitalizationPanel, type PanelContext } from "./panels";
import { useSeries } from "./series-panel";
import type { CareLevel } from "@/clinical-engine/care-levels";
import { HospitalizationSummary } from "./summary";

// Internación por sistema (maqueta viewHE / heTabHtml): pestañas con su avance, las preguntas de
// cada sistema con guardado automático y sus cronologías o tablas seriadas.

export function HospitalizationView({
  code,
  base,
  versions,
  meta: initialMeta,
  asOf,
  canEdit,
  initialTab,
  eventVersions,
  series: initialSeries,
  epicrisisSigned,
  levels,
}: {
  /** Niveles de cuidado (nombres y rank para el recorrido del resumen). */
  levels: CareLevel[];
  code: string;
  base: ClinicalRecord;
  versions: Record<string, number>;
  meta: MetaData;
  /** Fecha de hoy (America/Argentina/Buenos_Aires), para «no aplica» y días de internación. */
  asOf: string;
  canEdit: boolean;
  initialTab?: string;
  /** Versión de cada registro de cronología (control de concurrencia al editar). */
  eventVersions: Record<string, number>;
  /** Tablas seriadas (sección `_series`) y su versión. */
  series: { data: SeriesData; version: number };
  /** La epicrisis vigente está firmada (resumen y alertas). */
  epicrisisSigned: boolean;
}) {
  const { values, raw, ctx, rec, notice, setNotice, onChange, saveMeta, statusPill } = useRecordState({
    code,
    base,
    versions,
    meta: initialMeta,
  });
  const series = useSeries(code, initialSeries);
  const [tabId, setTabId] = useState(
    initialTab && HOSPITALIZATION_TABS.some((t) => t.id === initialTab) ? initialTab : "resumen",
  );
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const choose = (id: string) => {
    setTabId(id);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", id);
    window.history.replaceState(null, "", url);
  };

  const tab = HOSPITALIZATION_TABS.find((t) => t.id === tabId);

  return (
    <>
      <nav className="he-tabs" role="tablist" aria-label="Sistemas">
        <TabButton id="resumen" label="Resumen" on={tabId === "resumen"} onClick={choose} />
        {HOSPITALIZATION_TABS.map((t) => {
          const na = !appliesTo(rec, t.applies, asOf);
          const prog = na ? null : tabProgress(rec, t.id, asOf);
          const badge = na ? (
            <span className="tab-na">no aplica</span>
          ) : prog?.later ? (
            <span className="tab-na">al alta</span>
          ) : prog?.missing ? (
            <span className="tab-pend num" title={`${prog.missing} sin responder`}>
              {prog.missing}
            </span>
          ) : prog?.total ? (
            <span className="tab-ok" aria-label="completo">
              ✓
            </span>
          ) : null;
          // El egreso y la epicrisis tienen su propio paso.
          if (t.id === "epicrisis")
            return (
              <Link key={t.id} className="he-tab" href={`/pacientes/${encodeURIComponent(code)}/egreso`}>
                {t.label}
                {badge}
              </Link>
            );
          return (
            <TabButton
              key={t.id}
              id={t.id}
              label={t.label}
              on={t.id === tabId}
              na={na}
              badge={badge}
              onClick={choose}
            />
          );
        })}
      </nav>

      <RecordNotices notice={notice} onClose={() => setNotice(null)} canEdit={canEdit} />

      <div className="he-body" role="tabpanel">
        {!tab ? (
          <HospitalizationSummary
            rec={rec}
            asOf={asOf}
            onTab={choose}
            code={code}
            epicrisisSigned={epicrisisSigned}
            levels={levels}
          />
        ) : !appliesTo(rec, tab.applies, asOf) ? (
          <div className="empty-state">
            <strong>No aplica a este paciente</strong>
            Se registra en menores de 32 semanas o de 1.500 g; nació con{" "}
            {fmtGa(rec.values.gaWeeks, rec.values.gaDays)} semanas y{" "}
            {fmtWeight(rec.values.birthWeight, "peso sin dato")}.
          </div>
        ) : (
          <TabBody
            tab={tab}
            rec={rec}
            panelCtx={{ code, asOf, canEdit, eventVersions, saveMeta, series }}
            questions={tabSections(rec, tab.id, asOf).map((s) => ({
              id: s.id,
              node: (
                <SchemaSection
                  key={s.id}
                  section={s}
                  values={values}
                  raw={raw}
                  ctx={ctx}
                  disabled={!canEdit}
                  open={!collapsed[s.id]}
                  onToggle={(open) => setCollapsed((c) => ({ ...c, [s.id]: !open }))}
                  onChange={onChange}
                  catalogFor={() => undefined}
                  status={statusPill(s.id)}
                  after={s.id === "h-neuro" ? <AnticonvulsantNote values={values} /> : undefined}
                />
              ),
            }))}
          />
        )}
      </div>
    </>
  );
}

/** El fármaco que queda tiene que figurar entre los usados: se avisa, no se corrige solo (docs/13 D29). */
function AnticonvulsantNote({ values }: { values: ClinicalRecord["values"] }) {
  const { unlisted } = deriveAnticonvulsants(values);
  if (!unlisted.length) return null;
  return (
    <div className="banner banner-warn" style={{ marginTop: 16 }}>
      <div>
        Queda con <strong>{unlisted.join(", ").toLowerCase()}</strong>, que no figura entre los
        anticonvulsivantes 1 a 3: revisá los usados o el que queda.
      </div>
    </div>
  );
}

function TabButton({
  id,
  label,
  on,
  na,
  badge,
  onClick,
}: {
  id: string;
  label: string;
  on: boolean;
  na?: boolean;
  badge?: React.ReactNode;
  onClick: (id: string) => void;
}) {
  return (
    <button
      className={`he-tab${on ? " is-on" : ""}${na ? " is-na" : ""}`}
      type="button"
      role="tab"
      aria-selected={on}
      data-tab={id}
      onClick={() => onClick(id)}
    >
      {label}
      {badge}
    </button>
  );
}

function TabBody({
  tab,
  rec,
  panelCtx,
  questions,
}: {
  tab: HospitalizationTab;
  rec: ClinicalRecord;
  panelCtx: PanelContext;
  questions: readonly { id: string; node: React.ReactNode }[];
}) {
  // Cada registro aparece cuando la pregunta que lo habilita vale «Sí». Va antes de las preguntas
  // (before), justo después de una sección dada (after) o al final.
  const shown = shownPanels(rec, tab);
  const placed = (x: TabPanel) => Boolean(x.after && questions.some((q) => q.id === x.after));
  const render = (x: TabPanel) => <HospitalizationPanel key={x.id} panel={x} rec={rec} ctx={panelCtx} />;
  const panels = (before: boolean) =>
    shown.filter((x) => Boolean(x.before) === before && !placed(x)).map(render);
  return (
    <>
      {panels(true)}
      {questions.map((q) => (
        <Fragment key={q.id}>
          {q.node}
          {shown.filter((x) => x.after === q.id).map(render)}
        </Fragment>
      ))}
      {panels(false)}
    </>
  );
}
