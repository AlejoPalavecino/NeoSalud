"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clinicalContext, timelineContext } from "@/clinical-engine/context";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { ALL_SECTIONS, type FieldValue } from "@/clinical-schema";
import {
  saveMetaAction,
  saveSectionAction,
  type SaveResult,
} from "@/app/(app)/pacientes/[code]/record-actions";
import type { MetaData } from "@/server/clinical/record";

// Estado de la ficha que comparten Ingreso e Internación: valores, guardado automático por sección
// con control de versión, avisos de conflicto y de datos descartados por la poda.

type SaveState = "idle" | "pending" | "saving" | "saved" | "error";
export type Notice = { tone: "warn" | "danger"; text: string; reload?: boolean };

const TYPING_DELAY = 800;

const SECTION_OF = new Map<string, string>();
for (const s of ALL_SECTIONS) for (const f of s.fields) SECTION_OF.set(f.key, s.id);

export function useRecordState({
  code,
  base,
  versions: initialVersions,
  meta: initialMeta,
}: {
  code: string;
  base: ClinicalRecord;
  versions: Record<string, number>;
  meta: MetaData;
}) {
  const [values, setValues] = useState<Record<string, FieldValue>>(base.values as Record<string, FieldValue>);
  const [raw, setRaw] = useState<Record<string, string>>({});
  const [meta, setMeta] = useState<MetaData>(initialMeta);
  const [status, setStatus] = useState<Record<string, SaveState>>({});
  const [notice, setNotice] = useState<Notice | null>(null);

  const versions = useRef<Record<string, number>>({ ...initialVersions });
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const queue = useRef<Record<string, Promise<void>>>({});
  const editSeq = useRef<Record<string, number>>({});
  const seq = useRef(0);
  /** Hasta qué edición tiene el servidor cada sección: lo posterior está solo en esta pantalla. */
  const storedSeq = useRef<Record<string, number>>({});
  // Lo último escrito, disponible en el acto: el guardado no espera a que la pantalla se redibuje.
  const latest = useRef(values);
  const update = useCallback((change: (cur: Record<string, FieldValue>) => Record<string, FieldValue>) => {
    latest.current = change(latest.current);
    setValues(latest.current);
  }, []);
  const unsaved = useCallback(
    (key: string) => (editSeq.current[key] ?? 0) > (storedSeq.current[SECTION_OF.get(key) ?? ""] ?? 0),
    [],
  );

  // Una sección que el servidor cambió por otro camino (p. ej. la dilatación ventricular que se descarta al
  // borrar el último estudio de neuroimagen, docs/12 D20) llega con versión mayor al refrescar: se
  // toman sus valores para no mostrar un dato descartado ni chocar con la versión al guardar.
  useEffect(() => {
    const newer = Object.keys(initialVersions).filter(
      (s) => (initialVersions[s] ?? 0) > (versions.current[s] ?? 0),
    );
    if (!newer.length) return;
    for (const s of newer) versions.current[s] = initialVersions[s]!;
    const keys = new Set(
      ALL_SECTIONS.filter((s) => newer.includes(s.id)).flatMap((s) => s.fields.map((f) => f.key)),
    );
    update((cur) => {
      const next = { ...cur };
      for (const k of keys) {
        if (unsaved(k)) continue;
        const v = (base.values as Record<string, FieldValue>)[k];
        if (v === undefined || v === null) delete next[k];
        else next[k] = v;
      }
      return next;
    });
  }, [initialVersions, base, update, unsaved]);

  const ctx = useMemo(
    () => ({ ...clinicalContext(values), ...timelineContext(base.timelines) }),
    [values, base],
  );
  const rec: ClinicalRecord = useMemo(
    () => ({
      ...base,
      values,
      diagnoses: meta.diagnoses ?? [],
      dxSnomed: meta.dxSnomed ?? {},
      dxCustom: meta.dxCustom ?? {},
      indicationProfile: meta.indicationProfile ?? null,
      indicationAddons: meta.indicationAddons ?? [],
      indicationRespBlock: meta.indicationRespBlock ?? null,
      neocosurMort: meta.neocosurMort ?? null,
      neocosurHic: meta.neocosurHic ?? null,
      coverage: {
        resp: meta.coverage?.resp ?? null,
        nutr: meta.coverage?.nutr ?? null,
        iaas: meta.coverage?.iaas ?? null,
      },
    }),
    [base, values, meta],
  );

  /**
   * Aplica la respuesta del servidor (autoridad), que trae la ficha entera. No pisa lo que se escribió y
   * todavía no se guardó, en esta sección o en otra, ni lo que ya llegó en una respuesta más nueva.
   */
  const applyServer = useCallback(
    (r: Extract<SaveResult, { ok: true }>) => {
      const known = versions.current;
      const old = (section: string) => (r.versions[section] ?? 0) < (known[section] ?? 0);
      update((cur) => {
        const next: Record<string, FieldValue> = {};
        for (const k of new Set([...Object.keys(cur), ...Object.keys(r.values)])) {
          const v = unsaved(k) || old(SECTION_OF.get(k) ?? "") ? cur[k] : r.values[k];
          if (v !== undefined && v !== null) next[k] = v;
        }
        return next;
      });
      if (!old("_meta")) setMeta(r.meta);
      versions.current = {
        ...known,
        ...Object.fromEntries(Object.entries(r.versions).filter(([section]) => !old(section))),
      };
      if (r.discarded.length)
        setNotice({
          tone: "warn",
          text: `Se descartó lo que dependía de una respuesta que cambió: ${r.discarded.map((d) => d.label).join(", ")}. Quedó registrado en la auditoría.`,
        });
    },
    [update, unsaved],
  );

  const saveNow = useCallback(
    (sectionId: string) => {
      const run = async () => {
        const section = ALL_SECTIONS.find((s) => s.id === sectionId)!;
        const data = Object.fromEntries(section.fields.map((f) => [f.key, latest.current[f.key] ?? null]));
        const sentAt = ++seq.current;
        setStatus((s) => ({ ...s, [sectionId]: "saving" }));
        const r = await saveSectionAction(code, sectionId, data, versions.current[sectionId] ?? 0);
        if (r.ok) {
          storedSeq.current[sectionId] = sentAt;
          applyServer(r);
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
      update((cur) => {
        const next = { ...cur };
        if (value === null) delete next[key];
        else next[key] = value;
        return next;
      });
      setRaw((r) => {
        const n = { ...r };
        if (opts?.raw === undefined) delete n[key];
        else n[key] = opts.raw;
        return n;
      });
      const sectionId = SECTION_OF.get(key)!;
      setStatus((s) => ({ ...s, [sectionId]: "pending" }));
      clearTimeout(timers.current[sectionId]);
      timers.current[sectionId] = setTimeout(() => saveNow(sectionId), opts?.immediate ? 0 : TYPING_DELAY);
    },
    [saveNow, update],
  );

  // Avisa si se cierra la página con cambios sin guardar.
  useEffect(() => {
    const t = timers.current;
    const warn = (e: BeforeUnloadEvent) => {
      if (Object.values(t).length && Object.values(status).some((s) => s === "pending" || s === "saving"))
        e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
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
      const r = await saveMetaAction(code, patch, versions.current._meta ?? 0);
      if (r.ok) applyServer(r);
      else setNotice({ tone: "danger", text: r.error, reload: r.conflict });
      return r;
    },
    [applyServer, code],
  );

  const statusPill = useCallback(
    (sectionId: string) => {
      const st = status[sectionId];
      if (!st || st === "idle") return null;
      const text = { pending: "Sin guardar", saving: "Guardando…", saved: "Guardado", error: "No se guardó" }[
        st
      ];
      const cls = { pending: "status-na", saving: "status-na", saved: "status-ok", error: "status-danger" }[
        st
      ];
      return (
        <span className={`status-pill ${cls}`} role="status">
          {text}
        </span>
      );
    },
    [status],
  );

  return { values, raw, meta, ctx, rec, notice, setNotice, onChange, flush, saveMeta, statusPill, status };
}

export function RecordNotices({
  notice,
  onClose,
  canEdit,
}: {
  notice: Notice | null;
  onClose: () => void;
  canEdit: boolean;
}) {
  return (
    <>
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
            <button className="btn btn-ghost btn-sm" type="button" onClick={onClose}>
              Cerrar
            </button>
          </div>
        </div>
      )}
    </>
  );
}
