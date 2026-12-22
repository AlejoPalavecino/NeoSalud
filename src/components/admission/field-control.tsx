"use client";

import { optionLabel, optionValue, YESNO_OTHER, type Field, type FieldValue } from "@/clinical-schema";
import { Select } from "@/components/ui/select";

// Un campo de la ficha con el mismo control que la maqueta (maqueta/app.js fieldControlHtml).

export type FieldProps = {
  field: Field;
  value: FieldValue | undefined;
  /** Texto en edición de los campos numéricos (para no perder «36,» mientras se escribe). */
  raw?: string;
  disabled: boolean;
  parentLabel?: string;
  parentValue?: string;
  /** Lista del catálogo para los «combo» (financiadores según la cobertura). */
  catalog?: string[];
  /** Dato único: vino de Recepciones al internar. Se muestra leído con este aviso. */
  lockedHint?: string;
  onChange: (key: string, value: FieldValue, opts?: { raw?: string; immediate?: boolean }) => void;
};

const isEmpty = (v: FieldValue | undefined) =>
  v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length);

export function displayValue(f: Field, v: FieldValue | undefined): string {
  if (isEmpty(v)) return "";
  if (Array.isArray(v)) return v.join(", ");
  const o = [...(f.options ?? []), ...(f.legacy ?? [])].find((x) => optionValue(x) === String(v));
  return o ? optionLabel(o) : String(v);
}

export function FieldControl({
  field: f,
  value: v,
  raw,
  disabled: disabledProp,
  parentLabel,
  parentValue,
  catalog,
  lockedHint,
  onChange,
}: FieldProps) {
  const id = `fx-${f.key}`;
  const disabled = disabledProp || Boolean(lockedHint);
  let control: React.ReactNode;

  if (f.type === "yesno") {
    const other = typeof v === "string" && (YESNO_OTHER as readonly string[]).includes(v);
    const seg = (val: string) => (
      <button
        className={`yn-btn${v === val ? " is-on" : ""}`}
        type="button"
        aria-pressed={v === val}
        disabled={disabled}
        onClick={() => onChange(f.key, v === val ? null : val, { immediate: true })}
      >
        {val}
      </button>
    );
    control = (
      <div className="yn" role="group" aria-labelledby={`${id}-lab`}>
        {seg("No")}
        {seg("Sí")}
        <Select
          className={`select yn-other${other ? " is-on" : ""}`}
          id={id}
          aria-label={`${f.label}: otra respuesta`}
          disabled={disabled}
          value={other ? String(v) : ""}
          onChange={(e) => onChange(f.key, e.target.value || null, { immediate: true })}
        >
          <option value="">{other ? "Quitar" : "Otra…"}</option>
          {YESNO_OTHER.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      </div>
    );
  } else if (f.type === "checkgroup") {
    const list = Array.isArray(v) ? (v as readonly string[]) : [];
    const toggle = (o: string, checked: boolean) => {
      let next = checked ? [...list, o] : list.filter((x) => x !== o);
      // «Sin patología» es excluyente: desmarca las demás, y marcar otra la desmarca.
      if (f.exclusive)
        next = checked && o === f.exclusive ? [o] : checked ? next.filter((x) => x !== f.exclusive) : next;
      const order = (f.options ?? []).map(optionValue);
      next.sort((a, b) => order.indexOf(a) - order.indexOf(b));
      onChange(f.key, next.length ? next : null, { immediate: true });
    };
    control = (
      <div className="check-grid" role="group" aria-labelledby={`${id}-lab`}>
        {/* Un valor cargado que no está en la lista se muestra igual y se puede quitar. */}
        {[
          ...(f.options ?? []),
          ...list.filter((x) => !(f.options ?? []).some((o) => optionValue(o) === x)),
        ].map((opt, i) => {
          const o = optionValue(opt);
          return (
            <label
              key={o}
              className={`check-item${list.includes(o) ? " is-on" : ""}${o === f.exclusive ? " is-exclusive" : ""}`}
            >
              <input
                type="checkbox"
                id={`${id}-${i}`}
                checked={list.includes(o)}
                disabled={disabled}
                onChange={(e) => toggle(o, e.target.checked)}
              />
              <span>{optionLabel(opt)}</span>
            </label>
          );
        })}
      </div>
    );
  } else if (f.type === "combo") {
    control = (
      <>
        <input
          className="input"
          id={id}
          type="text"
          list={`${id}-list`}
          value={typeof v === "string" ? v : ""}
          placeholder="Buscar o escribir"
          autoComplete="off"
          disabled={disabled}
          onChange={(e) => onChange(f.key, e.target.value || null)}
        />
        <datalist id={`${id}-list`}>
          {(catalog ?? []).map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      </>
    );
  } else if (f.type === "select") {
    const opts = (f.options ?? []).map((o) => [optionValue(o), optionLabel(o)] as const);
    // Un valor cargado que no está en la lista (de otra versión o importado) se muestra igual.
    const cur = isEmpty(v) ? "" : String(v);
    const legacyLabel = (f.legacy ?? []).find(([val]) => val === cur)?.[1];
    const extra =
      cur && !opts.some(([val]) => val === cur)
        ? [[cur, legacyLabel ?? `${cur} (valor cargado)`] as const]
        : [];
    control = (
      <Select
        className="select"
        id={id}
        disabled={disabled}
        value={cur}
        onChange={(e) => onChange(f.key, e.target.value || null, { immediate: true })}
      >
        <option value="">Sin responder</option>
        {[...opts, ...extra].map(([val, lab]) => (
          <option key={val} value={val}>
            {lab}
          </option>
        ))}
      </Select>
    );
  } else if (f.type === "textarea") {
    control = (
      <textarea
        className="textarea"
        id={id}
        rows={3}
        placeholder={f.placeholder ?? "Sin responder"}
        disabled={disabled}
        value={typeof v === "string" ? v : ""}
        onChange={(e) => onChange(f.key, e.target.value || null)}
      />
    );
  } else if (f.type === "number") {
    const shown = raw ?? (isEmpty(v) ? "" : String(v).replace(".", ","));
    control = (
      <input
        className={`input num${f.mono ? " mono" : ""}`}
        id={id}
        type="text"
        inputMode="decimal"
        placeholder={f.placeholder ?? "Sin responder"}
        disabled={disabled}
        value={shown}
        onChange={(e) => {
          const text = e.target.value;
          const n = Number(text.replace(",", "."));
          onChange(f.key, text.trim() === "" ? null : Number.isFinite(n) ? n : (v ?? null), { raw: text });
        }}
        aria-describedby={f.min !== undefined || f.max !== undefined ? `${id}-range` : undefined}
      />
    );
  } else {
    control = (
      <input
        className={`input${f.mono ? " mono" : ""}`}
        id={id}
        type={f.type === "date" || f.type === "time" ? f.type : "text"}
        placeholder={f.placeholder ?? "Sin responder"}
        disabled={disabled}
        value={typeof v === "string" ? v : ""}
        onChange={(e) =>
          onChange(f.key, e.target.value || null, { immediate: f.type === "date" || f.type === "time" })
        }
      />
    );
  }

  const wide = f.type === "textarea" || f.type === "checkgroup" ? " field-wide" : "";
  return (
    <div
      className={`field${isEmpty(v) ? " is-empty" : ""}${wide}${f.rowStart ? " row-start" : ""}${parentLabel ? " is-branch" : ""}`}
      title={parentLabel ? `Se muestra porque «${parentLabel}» es «${parentValue}»` : undefined}
    >
      <label htmlFor={id} id={`${id}-lab`}>
        {parentLabel && (
          <span className="branch-mark" aria-hidden="true">
            ↳
          </span>
        )}
        {f.label}
        {!f.core && !f.optional && (
          <>
            {" "}
            <span
              className="badge-confirm"
              title="Variable propuesta: confirmar con el servicio si se registra"
            >
              A confirmar
            </span>
          </>
        )}
      </label>
      {control}
      {(f.min !== undefined || f.max !== undefined) && f.type === "number" && (
        <span className="sr-only" id={`${id}-range`}>
          Entre {f.min ?? "—"} y {f.max ?? "—"}
        </span>
      )}
      {lockedHint ? (
        <span className="field-hint from-reception">{lockedHint}</span>
      ) : (
        f.help && <span className="field-hint">{f.help}</span>
      )}
    </div>
  );
}
