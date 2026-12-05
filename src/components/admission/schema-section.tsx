"use client";

import {
  fieldVisible,
  type Context,
  type Field,
  type FieldValue,
  type Section,
  type Values,
} from "@/clinical-schema";
import { displayValue, FieldControl, type FieldProps } from "./field-control";

// Una sección de la ficha (maqueta schemaSectionHtml): los subcampos de una rama van pegados debajo
// de su campo padre, marcados con ↳; los bloques de una casilla (patologías obstétricas) van juntos,
// con su título, debajo de la grilla.

const isEmpty = (v: FieldValue | undefined) =>
  v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length);

export function SchemaSection({
  section,
  values,
  raw,
  ctx,
  disabled,
  open,
  onToggle,
  onChange,
  catalogFor,
  after,
  status,
  lockedHint,
}: {
  section: Section;
  values: Values;
  raw: Record<string, string>;
  ctx: Context;
  disabled: boolean;
  open: boolean;
  onToggle: (open: boolean) => void;
  onChange: FieldProps["onChange"];
  catalogFor: (f: Field) => string[] | undefined;
  after?: React.ReactNode;
  status?: React.ReactNode;
  /** Aviso de los campos tomados de Recepciones (dato único): esos campos se muestran leídos. */
  lockedHint?: (key: string) => string | undefined;
}) {
  const visible = section.fields.filter((f) => fieldVisible(values, f, ctx));
  if (!visible.length) return null;
  const inSection = new Set(section.fields.map((f) => f.key));
  const opensBranch = (f: Field) =>
    Boolean(f.showIf && "key" in f.showIf && !("notEq" in f.showIf) && inSection.has(f.showIf.key));
  const childrenOf = (key: string) =>
    visible.filter((f) => opensBranch(f) && (f.showIf as { key: string }).key === key);

  const control = (f: Field, parent?: Field) => (
    <FieldControl
      key={f.key}
      field={f}
      value={values[f.key]}
      raw={raw[f.key]}
      disabled={disabled}
      parentLabel={parent?.label}
      parentValue={parent ? displayValue(parent, values[parent.key]) : undefined}
      catalog={catalogFor(f)}
      lockedHint={lockedHint?.(f.key)}
      onChange={onChange}
    />
  );
  const renderBranch = (list: Field[], parent?: Field): React.ReactNode[] =>
    list.flatMap((f) => {
      const kids = childrenOf(f.key).filter((k) => !k.group);
      return [control(f, parent), ...(kids.length ? renderBranch(kids, f) : [])];
    });

  const grouped = visible.filter((f) => f.group);
  const groupNames = [...new Set(grouped.map((f) => f.group!))];
  const groupBlocks = groupNames.map((g) => (
    <div className="sub-block field-wide" key={g}>
      <h3 className="sub-block-title">
        <span className="branch-mark" aria-hidden="true">
          ↳
        </span>
        {g}
      </h3>
      <div className="form-grid">{grouped.filter((f) => f.group === g).map((f) => control(f))}</div>
    </div>
  ));

  const roots = visible.filter((f) => !f.group && !opensBranch(f));
  const filled = visible.filter((f) => !isEmpty(values[f.key])).length;
  const toConfirm = visible.filter((f) => !f.core && !f.optional).length;

  return (
    <details
      className="panel form-section"
      data-section={section.id}
      open={open}
      onToggle={(e) => onToggle(e.currentTarget.open)}
    >
      <summary className="panel-head">
        <div>
          <h2 className="panel-title">{section.title}</h2>
          <p className="panel-sub">{section.sub}</p>
        </div>
        <div className="section-meta">
          {status}
          <span
            className={`status-pill ${filled === visible.length ? "status-ok" : filled ? "status-warn" : "status-na"} num`}
          >
            {filled}/{visible.length} completos
          </span>
          {toConfirm > 0 && <span className="badge-confirm">{toConfirm} a confirmar</span>}
          <svg
            className="section-chevron"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </div>
      </summary>
      <div className="panel-body">
        <div className="form-grid">
          {roots.flatMap((f) => {
            const kids = childrenOf(f.key).filter((k) => !k.group);
            return [control(f), ...renderBranch(kids, f), ...(f.type === "checkgroup" ? groupBlocks : [])];
          })}
        </div>
        {after}
      </div>
    </details>
  );
}
