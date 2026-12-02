"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clinicalContext } from "@/clinical-engine/context";
import type { InstitutionParams } from "@/clinical-engine/drafts";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { ADMISSION_SECTIONS, type Field, type FieldValue, type Section } from "@/clinical-schema";
import {
  saveMetaAction,
  saveSectionAction,
  type SaveResult,
} from "@/app/(app)/pacientes/[code]/ingreso/actions";
import type { MetaData } from "@/server/clinical/record";
import { fold } from "@/components/clinical/format";
import { Calculators, EmbarazoReadout, GrowthTable, PartoReadout } from "./after-blocks";
import { DiagnosesPanel } from "./diagnoses-panel";
import { DraftPanel } from "./draft-panel";
import { SchemaSection } from "./schema-section";

// Ficha de ingreso (maqueta viewIngreso): secciones del esquema, guardado automático por sección con
// control de versión y el motor en el navegador para ramas y calculadoras.

type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

const TYPING_DELAY = 800;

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
  /** Borrador y firma (etapa 3, tareas 5 y 6). */
  draft: Omit<
    React.ComponentProps<typeof DraftPanel>,
    "rec" | "meta" | "saveMeta" | "code" | "canEdit" | "flush"
  >;
};

export function AdmissionForm({
  code,
  base,
  versions: initialVersions,
  meta: initialMeta,
  financiers,
  institution,
  canEdit,
  signed,
  draft,
}: AdmissionFormProps) {
  const [values, setValues] = useState<Record<string, FieldValue>>(base.values as Record<string, FieldValue>);
  const [raw, setRaw] = useState<Record<string, string>>({});
  const [meta, setMeta] = useState<MetaData>(initialMeta);
  const [filter, setFilter] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState<Record<string, SaveState>>({});
  const [notice, setNotice] = useState<{ tone: "warn" | "danger"; text: string; reload?: boolean } | null>(
    null,
  );

  const versions = useRef<Record<string, number>>({ ...initialVersions });
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const queue = useRef<Record<string, Promise<void>>>({});
  const editSeq = useRef<Record<string, number>>({});
  const seq = useRef(0);
  const latest = useRef(values);
  useEffect(() => {
    latest.current = values;
  }, [values]);

  const ctx = useMemo(() => clinicalContext(values), [values]);
  const rec: ClinicalRecord = useMemo(
    () => ({
      ...base,
      values,
      diagnoses: meta.diagnoses ?? [],
      dxSnomed: meta.dxSnomed ?? {},
      dxCustom: meta.dxCustom ?? {},
      indicationProfile: meta.indicationProfile ?? null,
      neocosurMort: meta.neocosurMort ?? null,
      neocosurHic: meta.neocosurHic ?? null,
    }),
    [base, values, meta],
  );

  const sectionOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of ADMISSION_SECTIONS) for (const f of s.fields) m.set(f.key, s.id);
    return m;
  }, []);

  /** Aplica la respuesta del servidor (autoridad) sin pisar lo que se siguió escribiendo. */
  const applyServer = useCallback((r: Extract<SaveResult, { ok: true }>, sentAt: number) => {
    versions.current = { ...versions.current, ...r.versions };
    setValues((cur) => {
      const next: Record<string, FieldValue> = {};
      const keys = new Set([...Object.keys(cur), ...Object.keys(r.values)]);
      for (const k of keys) {
        const editedAfter = (editSeq.current[k] ?? 0) > sentAt;
        const v = editedAfter ? cur[k] : r.values[k];
        if (v !== undefined && v !== null) next[k] = v;
      }
      return next;
    });
    setMeta(r.meta);
    if (r.discarded.length)
      setNotice({
        tone: "warn",
        text: `Se descartó lo que dependía de una respuesta que cambió: ${r.discarded.map((d) => d.label).join(", ")}. Quedó registrado en la auditoría.`,
      });
  }, []);

  const saveNow = useCallback(
    (sectionId: string) => {
      const run = async () => {
        const section = ADMISSION_SECTIONS.find((s) => s.id === sectionId)!;
        const data = Object.fromEntries(section.fields.map((f) => [f.key, latest.current[f.key] ?? null]));
        const sentAt = ++seq.current;
        setStatus((s) => ({ ...s, [sectionId]: "saving" }));
        const r = await saveSectionAction(code, sectionId, data, versions.current[sectionId] ?? 0);
        if (r.ok) {
          applyServer(r, sentAt);
          setStatus((s) => ({ ...s, [sectionId]: "saved" }));
        } else {
          setStatus((s) => ({ ...s, [sectionId]: "error" }));
          setNotice({ tone: "danger", text: r.error, reload: r.conflict });
        }
      };
      queue.current[sectionId] = (queue.current[sectionId] ?? Promise.resolve()).then(run, run);
    },
    [applyServer, code],
  );

  const onChange = useCallback(
    (key: string, value: FieldValue, opts?: { raw?: string; immediate?: boolean }) => {
      editSeq.current[key] = ++seq.current;
      setValues((cur) => {
        const next = { ...cur };
        if (value === null) delete next[key];
        else next[key] = value;
        latest.current = next;
        return next;
      });
      setRaw((r) => {
        const n = { ...r };
        if (opts?.raw === undefined) delete n[key];
        else n[key] = opts.raw;
        return n;
      });
      const sectionId = sectionOf.get(key)!;
      setStatus((s) => ({ ...s, [sectionId]: "pending" }));
      clearTimeout(timers.current[sectionId]);
      timers.current[sectionId] = setTimeout(() => saveNow(sectionId), opts?.immediate ? 0 : TYPING_DELAY);
    },
    [saveNow, sectionOf],
  );

  // Guarda lo pendiente si se cierra o cambia de página.
  useEffect(() => {
    const t = timers.current;
    const flush = (e: BeforeUnloadEvent) => {
      if (Object.values(t).length && Object.values(status).some((s) => s === "pending" || s === "saving"))
        e.preventDefault();
    };
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, [status]);

  /** Guarda ya todo lo pendiente y espera a que termine (antes de generar el borrador o firmar). */
  const flush = useCallback(async () => {
    for (const [sectionId, t] of Object.entries(timers.current)) {
      clearTimeout(t);
      delete timers.current[sectionId];
      if (status[sectionId] === "pending") saveNow(sectionId);
    }
    await Promise.all(Object.values(queue.current));
  }, [saveNow, status]);

  const saveMeta = useCallback(
    async (patch: Partial<MetaData>) => {
      const sentAt = ++seq.current;
      const r = await saveMetaAction(code, patch, versions.current._meta ?? 0);
      if (r.ok) applyServer(r, sentAt);
      else setNotice({ tone: "danger", text: r.error, reload: r.conflict });
      return r;
    },
    [applyServer, code],
  );

  const catalogFor = (f: Field) =>
    f.catalog === "financiers" ? financiers[String(values.coverage ?? "")] : undefined;
  const vf = fold(filter.trim());
  const statusPill = (id: string) => {
    const st = status[id];
    if (!st || st === "idle") return null;
    const text = { pending: "Sin guardar", saving: "Guardando…", saved: "Guardado", error: "No se guardó" }[
      st
    ];
    const cls = { pending: "status-na", saving: "status-na", saved: "status-ok", error: "status-danger" }[st];
    return (
      <span className={`status-pill ${cls}`} role="status">
        {text}
      </span>
    );
  };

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

      {!canEdit && (
        <div className="banner banner-info" role="note">
          Tu rol es de solo consulta en la ficha: podés ver los datos pero no modificarlos.
        </div>
      )}
      {notice && (
        <div className={`banner banner-${notice.tone}`} role="alert">
          <div>{notice.text}</div>
          <div className="flex gap-2">
            {notice.reload && (
              <button className="btn btn-secondary btn-sm" type="button" onClick={() => location.reload()}>
                Recargar datos
              </button>
            )}
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => setNotice(null)}>
              Cerrar
            </button>
          </div>
        </div>
      )}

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
        code={code}
        rec={rec}
        meta={meta}
        canEdit={canEdit}
        saveMeta={saveMeta}
        flush={flush}
      />
    </>
  );
}
