"use client";

import { useState } from "react";
import type { InstitutionParams } from "@/clinical-engine/drafts";
import { fmtDate } from "@/clinical-engine/format";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { ADMISSION_SECTIONS, type Field, type Section } from "@/clinical-schema";
import type { MetaData } from "@/server/clinical/record";
import { RecordNotices, useRecordState } from "@/components/record/use-record-state";
import { fold } from "@/components/clinical/format";
import { Calculators, EmbarazoReadout, GrowthTable, PartoReadout } from "./after-blocks";
import { DiagnosesPanel } from "./diagnoses-panel";
import { DraftPanel } from "@/components/record/draft-panel";
import { IndicationSheetPanel } from "@/components/record/indication-sheet";
import { SchemaSection } from "./schema-section";

// Ficha de ingreso (maqueta viewIngreso): secciones del esquema, guardado automático por sección con
// control de versión y el motor en el navegador para ramas y calculadoras.

function sectionKeywords(sec: Section) {
  return [sec.title, sec.sub, ...sec.fields.map((f) => f.label)].join(" ");
}

export type AdmissionFormProps = {
  code: string;
  base: ClinicalRecord;
  versions: Record<string, number>;
  meta: MetaData;
  financiers: Record<string, string[]>;
  institution: InstitutionParams;
  canEdit: boolean;
  /** El ingreso está firmado: diagnósticos y perfil se cambian con una enmienda. */
  signed: boolean;
  /** Hoja de indicaciones para enfermería y farmacia (docs/17 PED-59). */
  sheet: Omit<React.ComponentProps<typeof IndicationSheetPanel>, "code" | "flush">;
  /** Borrador y firma (etapa 3, tareas 5 y 6). */
  draft: Omit<
    React.ComponentProps<typeof DraftPanel>,
    "rec" | "meta" | "saveMeta" | "code" | "canEdit" | "flush" | "kind" | "checks"
  >;
};

export function AdmissionForm({
  code,
  base,
  versions,
  meta: initialMeta,
  financiers,
  institution,
  canEdit,
  signed,
  sheet,
  draft,
}: AdmissionFormProps) {
  const { values, raw, meta, ctx, rec, notice, setNotice, onChange, flush, saveMeta, statusPill } =
    useRecordState({ code, base, versions, meta: initialMeta });
  const [filter, setFilter] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  // Dato único (maqueta fieldControlHtml): lo cargado en Recepciones se muestra leído, no se vuelve a cargar.
  const fromRec = meta.fromReception;
  const lockedHint = (key: string) =>
    fromRec?.keys.includes(key)
      ? `Tomado de Recepciones (${fromRec.code}, ${fmtDate(fromRec.date)}): se carga una sola vez.`
      : undefined;
  const catalogFor = (f: Field) =>
    f.catalog === "financiers" ? financiers[String(values.coverage ?? "")] : undefined;
  const vf = fold(filter.trim());
  return (
    <>
      <div className="page-header">
        <div>
          <p className="step-lead">
            Completá lo que sepas. Lo que quede vacío figura como «Sin responder» en el borrador; algunas
            preguntas aparecen solas según la respuesta anterior. Se guarda solo.
          </p>
        </div>
        <div className="page-actions">
          <input
            className="input"
            style={{ width: 270, maxWidth: "100%" }}
            type="search"
            placeholder="Buscar variable (ej. Chagas, reanimación, DNI)"
            aria-label="Buscar variable"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
      </div>

      <RecordNotices notice={notice} onClose={() => setNotice(null)} canEdit={canEdit} />

      <div className="legend-row" role="note">
        <span>
          <span className="legend-dot is-core" aria-hidden="true" />
          Variable núcleo
        </span>
        <span>
          <span className="badge-confirm">A confirmar</span> Variable propuesta: preguntar al servicio si la
          registra hoy
        </span>
        <span className="field-hint">
          Los campos vacíos quedan como «Sin responder». Nada se completa por defecto.
        </span>
      </div>

      {ADMISSION_SECTIONS.filter((s) => !vf || fold(sectionKeywords(s)).includes(vf)).map((s) => (
        <SchemaSection
          key={s.id}
          section={s}
          values={values}
          raw={raw}
          ctx={ctx}
          disabled={!canEdit}
          open={Boolean(vf) || !collapsed[s.id]}
          onToggle={(open) => setCollapsed((c) => ({ ...c, [s.id]: !open }))}
          onChange={onChange}
          catalogFor={catalogFor}
          status={statusPill(s.id)}
          lockedHint={lockedHint}
          after={
            s.after === "growth" ? (
              <GrowthTable rec={rec} />
            ) : s.after === "embarazo" ? (
              <EmbarazoReadout rec={rec} />
            ) : s.after === "parto" ? (
              <PartoReadout rec={rec} />
            ) : s.after === "calculators" ? (
              <Calculators
                rec={rec}
                institution={institution}
                kaiserOfficial={meta.kaiserOfficial ?? null}
                disabled={!canEdit}
                onOfficial={(key, value) => void saveMeta({ [key]: value })}
              />
            ) : null
          }
        />
      ))}

      {(!vf || fold("diagnosticos cie10 snomed catalogo ingreso").includes(vf)) && (
        <DiagnosesPanel rec={rec} meta={meta} canEdit={canEdit} locked={signed} saveMeta={saveMeta} />
      )}
      <DraftPanel
        {...draft}
        kind="admission"
        code={code}
        rec={rec}
        canEdit={canEdit}
        saveMeta={saveMeta}
        flush={flush}
      />
      <IndicationSheetPanel {...sheet} code={code} flush={flush} />
    </>
  );
}
