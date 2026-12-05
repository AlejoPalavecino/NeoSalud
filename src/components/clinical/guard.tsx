"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtDate } from "@/clinical-engine/format";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { admissionMissingCore } from "@/clinical-engine/unit";
import { ADMISSION_SECTIONS, fieldVisible, type Field } from "@/clinical-schema";
import type { MetaData } from "@/server/clinical/record";
import { FieldControl } from "@/components/admission/field-control";
import { RecordNotices, useRecordState } from "@/components/record/use-record-state";
import { SignDialog } from "@/components/record/sign-dialog";

// Panel de acción de Mi guardia (maqueta guardPanel): resolver un pendiente sin salir del Inicio.
// Completar usa el mismo estado y guardado que la ficha (useRecordState → saveSectionAction, con versión,
// poda de ramas y auditoría); firmar usa el mismo diálogo y la misma acción que el borrador de la ficha.

const ADMISSION_FIELDS: readonly Field[] = ADMISSION_SECTIONS.flatMap((s) => s.fields);

export function GuardFill({
  code,
  base,
  versions,
  meta: initialMeta,
  financiers,
  canEdit,
  nextHref,
  nextName,
}: {
  code: string;
  base: ClinicalRecord;
  versions: Record<string, number>;
  meta: MetaData;
  financiers: Record<string, string[]>;
  canEdit: boolean;
  nextHref: string | null;
  nextName: string | null;
}) {
  const router = useRouter();
  const { values, raw, meta, ctx, rec, notice, setNotice, onChange, flush } = useRecordState({
    code,
    base,
    versions,
    meta: initialMeta,
  });
  // Los que faltaban al abrir siguen a la vista aunque ya se hayan respondido; se suman los que abre una rama.
  const [initial] = useState(() => admissionMissingCore(base).map((f) => f.key));
  const now = admissionMissingCore(rec).map((f) => f.key);
  const keys = [...initial, ...now.filter((k) => !initial.includes(k))];
  const fields = keys
    .map((k) => ADMISSION_FIELDS.find((f) => f.key === k))
    .filter((f): f is Field => Boolean(f) && fieldVisible(values, f!, ctx));
  const left = now.length;

  const fromRec = meta.fromReception;
  const lockedHint = (key: string) =>
    fromRec?.keys.includes(key)
      ? `Tomado de Recepciones (${fromRec.code}, ${fmtDate(fromRec.date)}): se carga una sola vez.`
      : undefined;
  const catalogFor = (f: Field) =>
    f.catalog === "financiers" ? financiers[String(values.coverage ?? "")] : undefined;

  const go = async (href: string | null) => {
    await flush();
    if (href) router.replace(href, { scroll: false });
    router.refresh();
  };

  return (
    <>
      <RecordNotices notice={notice} onClose={() => setNotice(null)} canEdit={canEdit} />
      <div className="form-grid guard-fields">
        {fields.map((f) => (
          <FieldControl
            key={f.key}
            field={f}
            value={values[f.key]}
            raw={raw[f.key]}
            disabled={!canEdit}
            catalog={catalogFor(f)}
            lockedHint={lockedHint(f.key)}
            onChange={onChange}
          />
        ))}
      </div>
      <p className="guard-note" role="status">
        {left
          ? `${left === 1 ? "Queda 1 dato" : `Quedan ${left} datos`} sin responder.${canEdit ? " Se guarda solo apenas lo cargás." : " Tu rol puede ver la ficha pero no cargar datos."}`
          : "Ingreso completo: ya no quedan datos núcleo sin responder."}
      </p>
      {canEdit && (
        <div className="guard-actions">
          <button className="btn btn-primary" type="button" onClick={() => go(nextHref)}>
            {nextName ? `Guardar y seguir con ${nextName}` : "Guardar"}
          </button>
        </div>
      )}
    </>
  );
}

export function GuardSign({
  code,
  kind,
  fullName,
  nextHref,
}: {
  code: string;
  kind: "admission" | "epicrisis";
  fullName: string;
  nextHref: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const doc = kind === "admission" ? "ingreso" : "epicrisis";
  return (
    <>
      <button className="btn btn-primary" type="button" onClick={() => setOpen(true)}>
        Firmar {doc}
      </button>
      {open && (
        <SignDialog
          code={code}
          kind={kind}
          title={`Firmar ${doc} · ${fullName}`}
          onClose={() => setOpen(false)}
          onSigned={() => {
            setOpen(false);
            router.replace(nextHref ?? "/inicio", { scroll: false });
            router.refresh();
          }}
        />
      )}
    </>
  );
}
