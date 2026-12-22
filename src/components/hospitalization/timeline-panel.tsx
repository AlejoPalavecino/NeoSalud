"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { ClinicalRecord } from "@/clinical-engine/record";
import {
  sortedTimeline,
  TIMELINE_COLUMNS,
  timelineDerived,
  timelineLegacyNote,
} from "@/clinical-engine/timeline-view";
import { timelineIssues, type NormalizedRecord } from "@/clinical-engine/timelines";
import {
  recordConditionMet,
  TIMELINES,
  type TimelineField,
  type TimelineId,
} from "@/clinical-schema/timelines";
import { deleteEventAction, saveEventAction } from "@/app/(app)/pacientes/[code]/internacion/actions";
import type { MetaData } from "@/server/clinical/record";
import { Select } from "@/components/ui/select";
import { catalogMatch, DIAGNOSES } from "@/reference-data/diagnoses";

// Una cronología en pantalla (maqueta timelineHtml y renderTimelineEditor): tabla, franja calculada,
// cobertura, avisos con «Ir al registro» y editor para agregar, editar o eliminar.

type Draft = Record<string, string>;

const COVERAGE_KEY: Partial<Record<TimelineId, "resp" | "nutr" | "iaas">> = {
  resp: "resp",
  nutr: "nutr",
  iaas: "iaas",
};

export function TimelinePanel({
  kind,
  rec,
  code,
  asOf,
  canEdit,
  eventVersions,
  saveMeta,
}: {
  kind: TimelineId;
  rec: ClinicalRecord;
  code: string;
  asOf: string;
  canEdit: boolean;
  eventVersions: Record<string, number>;
  saveMeta: (patch: Partial<MetaData>) => Promise<unknown>;
}) {
  const cfg = TIMELINES[kind];
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const list = sortedTimeline(rec.timelines[kind]);
  const issues = timelineIssues(kind, rec.timelines[kind], { dischargeDate: rec.dischargeDate });
  const withIssue = new Set(issues.map((i) => i.recordId));
  const legacy = timelineLegacyNote(kind, rec);
  const covKey = COVERAGE_KEY[kind];
  const complete = covKey ? rec.coverage[covKey] === "completa" : false;
  const ctx = { birthDate: (rec.values.birthDate as string) || null, dischargeDate: rec.dischargeDate, asOf };

  // Diagnósticos por sistema: atajos que abren el formulario precargado, sin los ya cargados.
  const taken = new Set(list.map((r) => foldText(String(r.dx ?? ""))));
  const suggestions = canEdit ? (cfg.suggestions ?? []).filter((sg) => !taken.has(foldText(sg))) : [];
  const derived = timelineDerived(kind, rec, asOf);

  const open = (id: string | null, preset = "") => {
    if (id) {
      const r = rec.timelines[kind].find((x) => x.id === id);
      if (!r) return;
      setEditing({ id, draft: toDraft(r) });
      return;
    }
    const today = rec.dischargeDate && rec.dischargeDate < asOf ? rec.dischargeDate : asOf;
    const fresh: Draft =
      kind === "resp"
        ? {
            date: today,
            precision: "Solo fecha",
            event: rec.timelines.resp.length ? "" : "Inicio de soporte",
          }
        : kind === "cath"
          ? { insertDate: today }
          : cfg.system && preset
            ? { date: today, dx: preset }
            : { date: today };
    setEditing({ id: null, draft: fresh });
  };

  return (
    <section className="panel tl-panel" id={`tl-${kind}`} data-panel={kind}>
      <div className="panel-head">
        <div>
          <h2 className="panel-title">
            {cfg.title} <span className="tl-count num">{list.length}</span>
          </h2>
          <p className="panel-sub">{cfg.sub}</p>
        </div>
        <div className="page-actions">
          {covKey && (
            <div className="coverage-toggle" role="group" aria-label="Cobertura de la cronología">
              <button
                className={`coverage-btn ${!complete ? "active-incomp" : ""}`}
                type="button"
                aria-pressed={!complete}
                disabled={!canEdit}
                onClick={() => void saveMeta({ coverage: { [covKey]: "incompleta" } })}
              >
                Incompleta
              </button>
              <button
                className={`coverage-btn ${complete ? "active-comp" : ""}`}
                type="button"
                aria-pressed={complete}
                disabled={!canEdit}
                onClick={() => void saveMeta({ coverage: { [covKey]: "completa" } })}
              >
                Completa al corte
              </button>
            </div>
          )}
          {canEdit && (
            <button className="btn btn-primary btn-sm" type="button" onClick={() => open(null)}>
              {cfg.addLabel}
            </button>
          )}
        </div>
      </div>
      <div className="panel-body">
        {covKey && !complete && (
          <div className="banner banner-warn">
            <div>
              Cronología <strong>incompleta</strong>: no se deduce un «No» que podría ser falso y cuenta como
              deuda de registro en Estadísticas hasta que confirmes el corte.
            </div>
          </div>
        )}
        {legacy && (
          <div className="banner banner-info">
            <div>{legacy}</div>
          </div>
        )}
        {issues.length > 0 && (
          <div className="banner banner-danger tl-issues" role="alert">
            <div>
              <strong>
                {complete
                  ? "La cronología está marcada completa pero tiene problemas:"
                  : "Revisá estos registros:"}
              </strong>
              <ul>
                {issues.map((i) => (
                  <li key={`${i.recordId}-${i.message}`}>
                    {i.message}{" "}
                    {canEdit && (
                      <button className="link-btn" type="button" onClick={() => open(i.recordId)}>
                        Ir al {cfg.item}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {derived.length > 0 && (
          <div className="derived-strip">
            {derived.map(([l, v]) => (
              <div className="derived-item" key={l}>
                <span className="derived-label">{l}</span>
                <span className="derived-val">{v}</span>
              </div>
            ))}
          </div>
        )}
        {suggestions.length > 0 && (
          <div className="dx-suggest" role="group" aria-label="Sugerencias de diagnóstico">
            <span className="field-hint">Sugerencias (abren el formulario; no se agregan solas):</span>
            {suggestions.map((sg) => (
              <button key={sg} className="chip" type="button" onClick={() => open(null, sg)}>
                {sg}
              </button>
            ))}
          </div>
        )}
        {list.length ? (
          <div className="table-wrap">
            <table className="clinical-table tl-table">
              <thead>
                <tr>
                  {TIMELINE_COLUMNS[kind].map(([h]) => (
                    <th key={h}>{h}</th>
                  ))}
                  <th>
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className={withIssue.has(r.id) ? "has-issue" : ""}>
                    {TIMELINE_COLUMNS[kind].map(([h, fn], i) => (
                      <td key={h} className={i === 0 ? "mono" : undefined}>
                        {fn(r, ctx)}
                      </td>
                    ))}
                    <td className="tl-actions">
                      {canEdit && (
                        <button className="btn btn-ghost btn-sm" type="button" onClick={() => open(r.id)}>
                          Editar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <strong>Sin registros</strong>
            {canEdit ? `Usá «${cfg.addLabel}» para cargar el primero.` : ""}
          </div>
        )}
      </div>
      {editing && (
        <TimelineEditor
          kind={kind}
          code={code}
          id={editing.id}
          initial={editing.draft}
          version={editing.id ? (eventVersions[editing.id] ?? 1) : 0}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

function toDraft(r: NormalizedRecord): Draft {
  const out: Draft = {};
  for (const [k, v] of Object.entries(r)) if (v !== null && v !== undefined) out[k] = String(v);
  return out;
}

const optionPairs = (f: TimelineField) =>
  (f.options ?? []).map((o) => (typeof o === "string" ? ([o, o] as const) : o));

const tileCode = (v: string) => v.replace("O2", "O₂");

const foldText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

function dxHintText(v: string) {
  if (!v.trim()) return "Del catálogo toma CIE-10 y SNOMED CT; si no está, se guarda como texto libre.";
  const m = catalogMatch(v);
  return m
    ? `Del catálogo: CIE-10 ${m.code}${m.snomed ? ` · SNOMED CT ${m.snomed}` : ""}`
    : "No está en el catálogo: se guarda como texto libre, sin código.";
}

function TimelineEditor({
  kind,
  code,
  id,
  initial,
  version,
  onClose,
}: {
  kind: TimelineId;
  code: string;
  id: string | null;
  initial: Draft;
  version: number;
  onClose: () => void;
}) {
  const cfg = TIMELINES[kind];
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(initial);
  const [error, setError] = useState<{ text: string; conflict?: boolean } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDivElement>(null);
  const fields = cfg.fields.filter((f) => recordConditionMet(draft, f.showIf));
  // Un evento migrado de una pregunta vieja puede seguir sin fecha (docs/12 D15).
  const migrated = draft.migrated === "Sí";
  const required = (f: TimelineField) => !!f.required && !(f.legacyOptional && migrated);

  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>("input, select, button.tile")?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const set = (key: string, value: string) =>
    setDraft((d) => {
      const n = { ...d };
      if (value === "") delete n[key];
      else n[key] = value;
      return n;
    });

  const save = () => {
    const missing = fields.filter((f) => required(f) && !draft[f.key]);
    if (missing.length) {
      setError({ text: `Falta completar: ${missing.map((f) => f.label).join(", ")}.` });
      document.getElementById(`tlf-${missing[0]!.key}`)?.focus();
      return;
    }
    // Lo que quedó oculto por una respuesta no se envía; el servidor también lo descarta.
    const input = Object.fromEntries(fields.filter((f) => draft[f.key]).map((f) => [f.key, draft[f.key]!]));
    start(async () => {
      const r = await saveEventAction(code, kind, input, id ? { id, version } : null);
      if (!r.ok) setError({ text: r.error, conflict: r.conflict });
      else {
        onClose();
        router.refresh();
      }
    });
  };

  const remove = () => {
    if (!id) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    start(async () => {
      const r = await deleteEventAction(code, id);
      if (!r.ok) setError({ text: r.error });
      else {
        onClose();
        router.refresh();
      }
    });
  };

  const title = cfg.system
    ? `${id ? "Editar" : "Agregar"} diagnóstico · ${cfg.system}`
    : `${id ? "Editar" : "Agregar"} ${cfg.item} · ${cfg.title.split(" · ")[0]!.toLowerCase()}`;
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="tl-title" ref={dialog}>
        <div className="modal-head">
          <h2 id="tl-title">{title}</h2>
          <button className="icon-btn" type="button" aria-label="Cerrar ventana" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          {error && (
            <div className="banner banner-danger" role="alert">
              <div>{error.text}</div>
              {error.conflict && (
                <button className="btn btn-secondary btn-sm" type="button" onClick={() => location.reload()}>
                  Recargar datos
                </button>
              )}
            </div>
          )}
          <div className="form-grid tl-form">
            {fields.map((f) => (
              <EditorField
                key={f.key}
                f={f}
                required={required(f)}
                value={draft[f.key] ?? ""}
                onChange={(v) => set(f.key, v)}
              />
            ))}
          </div>
        </div>
        <div className="modal-foot">
          {id && (
            <button
              className={`btn ${confirmDelete ? "btn-danger" : "btn-ghost"} tl-delete`}
              type="button"
              disabled={pending}
              onClick={remove}
            >
              {confirmDelete ? "Confirmar eliminación" : "Eliminar"}
            </button>
          )}
          <button className="btn btn-secondary" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" type="button" disabled={pending} onClick={save}>
            {pending ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}

function EditorField({
  f,
  required,
  value,
  onChange,
}: {
  f: TimelineField;
  required: boolean;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = `tlf-${f.key}`;
  let control: React.ReactNode;
  if (f.type === "tiles") {
    control = (
      <div className="tiles" role="radiogroup" aria-labelledby={`${id}-lab`}>
        {/* Opciones discontinuadas (BiPAP): solo aparecen si el registro ya las tiene cargadas. */}
        {optionPairs(f)
          .filter(([val]) => !(f.legacy ?? []).includes(val) || value === val)
          .map(([val, label]) => (
            <button
              key={val}
              className={`tile${value === val ? " is-on" : ""}`}
              type="button"
              role="radio"
              aria-checked={value === val}
              onClick={() => onChange(value === val ? "" : val)}
            >
              <strong>{tileCode(val)}</strong>
              <span>{label}</span>
            </button>
          ))}
      </div>
    );
  } else if (f.type === "dx") {
    // Catálogo como lista desplegable; lo que no coincide queda como texto libre, sin código (D10).
    control = (
      <>
        <input
          className="input"
          id={id}
          type="text"
          list={`${id}-list`}
          autoComplete="off"
          placeholder="Escribí para buscar en el catálogo o cargá texto libre"
          aria-describedby={`${id}-hint`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <datalist id={`${id}-list`}>
          {DIAGNOSES.map((d) => (
            <option key={d.code} value={d.label} label={d.code} />
          ))}
        </datalist>
        <span className="field-hint" id={`${id}-hint`} aria-live="polite">
          {dxHintText(value)}
        </span>
      </>
    );
  } else if (f.type === "select") {
    // Opciones discontinuadas («Otro» del ductus): solo si el registro ya las tiene cargadas.
    const opts = optionPairs(f)
      .filter(([v]) => !(f.legacy ?? []).includes(v) || value === v)
      .map(([v, l]) => [v, l] as [string, string]);
    // Un valor viejo que ya no está en la lista se muestra para no perderlo en silencio.
    if (value && !opts.some(([v]) => v === value)) opts.push([value, `${value} (valor cargado)`]);
    control = (
      <Select className="select" id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Sin consignar</option>
        {opts.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </Select>
    );
  } else {
    const type = f.type === "number" || f.type === "date" || f.type === "time" ? f.type : "text";
    control = (
      <input
        className={`input${f.type === "number" ? " num" : ""}`}
        id={id}
        type={type}
        inputMode={f.type === "number" ? "decimal" : undefined}
        min={f.min}
        max={f.max}
        step={f.step ?? (f.type === "number" ? "any" : undefined)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  return (
    <div className={`field${f.wide || f.type === "tiles" ? " field-wide" : ""}`}>
      <label htmlFor={id} id={`${id}-lab`}>
        {f.label}
        {required && (
          <>
            {" "}
            <span className="req" aria-label="obligatorio">
              *
            </span>
          </>
        )}
      </label>
      {control}
    </div>
  );
}
