"use client";

import { memo, useLayoutEffect, useRef, useState } from "react";
import {
  columnPercents,
  HOURS,
  sheetGrid,
  type GridCell,
  type GridRow,
} from "@/clinical-engine/indication-grid";
import {
  cellLabel,
  doseProposal,
  rowLabel,
  type BlockId,
  type EditableKey,
  type SheetBlock,
  type SheetInfo,
  type SheetRow,
} from "@/clinical-engine/indication-sheet";
import { ADMIN_ROUTES } from "@/reference-data/routes";

// La hoja de indicaciones en pantalla, con el mismo dibujo que el PDF. Editable: cada celda es un control.

export type SheetEdit = {
  cell: (block: BlockId, row: number, key: EditableKey, value: string, weight?: number) => void;
  hour: (block: BlockId, row: number, hour: number) => void;
  add: (block: BlockId) => void;
  remove: (block: BlockId, row: number) => void;
};

const ROUTES = ADMIN_ROUTES.map(([, abbr]) => abbr as string);

/** Texto que crece con lo escrito. Se guarda al salir de la celda. */
function TextCell({
  value,
  label,
  onCommit,
}: {
  value: string;
  label: string;
  onCommit: (v: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(value);
  const [last, setLast] = useState(value);
  if (last !== value) {
    setLast(value);
    setText(value);
  }
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);
  return (
    <textarea
      ref={ref}
      className="sheet-in"
      rows={1}
      maxLength={2000}
      aria-label={label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text.trim() !== value && onCommit(text.trim())}
    />
  );
}

function EveryCell({
  value,
  label,
  onCommit,
}: {
  value: string;
  label: string;
  onCommit: (v: string) => void;
}) {
  return (
    <input
      // La clave reinicia la celda si el valor cambia por fuera (volver a traer del ingreso).
      key={value}
      className="sheet-in"
      autoComplete="off"
      maxLength={40}
      aria-label={label}
      defaultValue={value}
      onBlur={(e) => e.target.value.trim() !== value && onCommit(e.target.value.trim())}
    />
  );
}

/** Flechas izquierda y derecha entre las horas de un renglón. */
function moveHour(e: React.KeyboardEvent<HTMLButtonElement>) {
  const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (!step) return;
  e.preventDefault();
  const all = [...e.currentTarget.closest("tr")!.querySelectorAll<HTMLButtonElement>(".sheet-hour")];
  all[all.indexOf(e.currentTarget) + step]?.focus();
}

function CellControl({
  cell,
  block,
  index,
  row,
  weightG,
  edit,
}: {
  cell: GridCell;
  block: BlockId;
  index: number;
  row: SheetRow;
  weightG: number | null;
  edit: SheetEdit;
}) {
  const name = rowLabel({ id: block }, row, index);
  const kind = cell.edit!;
  if (kind === "n")
    return (
      <span className="sheet-n">
        {cell.text}
        <button
          className="sheet-rm"
          type="button"
          aria-label={`Quitar ${name}`}
          onClick={() => edit.remove(block, index)}
        >
          ×
        </button>
      </span>
    );
  if (kind === "hour") {
    const on = row.hours.includes(cell.hour!);
    const stop = cell.hour === (row.hours[0] ?? HOURS[0]);
    return (
      <button
        className="sheet-hour"
        type="button"
        role="checkbox"
        aria-checked={on}
        tabIndex={stop ? 0 : -1}
        aria-label={`${name} a las ${cell.hour} h`}
        onKeyDown={moveHour}
        onClick={() => edit.hour(block, index, cell.hour!)}
      >
        {on ? "X" : ""}
      </button>
    );
  }
  if (kind === "section") return null;
  const label = `${name}: ${cellLabel(kind)}`;
  const commit = (v: string) => edit.cell(block, index, kind, v);
  if (kind === "route") {
    const options = row.route && !ROUTES.includes(row.route) ? [row.route, ...ROUTES] : ROUTES;
    return (
      <select
        className="sheet-in"
        aria-label={label}
        value={row.route}
        onChange={(e) => commit(e.target.value)}
      >
        <option value="" />
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  }
  if (kind === "every") return <EveryCell value={row.every} label={label} onCommit={commit} />;
  const dose = kind === "detail" ? doseProposal(row.detail, weightG, row.every) : null;
  return (
    <>
      <TextCell value={row[kind]} label={label} onCommit={commit} />
      {dose && (
        <button
          className="sheet-use"
          type="button"
          onClick={() => edit.cell(block, index, "detail", dose.text, weightG ?? undefined)}
        >
          Usar {dose.items.map((i) => i.to).join(" y ")}
        </button>
      )}
    </>
  );
}

type RowProps = {
  grid: GridRow;
  /** Renglón de la hoja; null en el encabezado, los títulos y las firmas. */
  row: SheetRow | null;
  institution: string;
  weightG: number | null;
  edit: SheetEdit | null;
};

/** Un cambio en un renglón redibuja solo ese renglón: la hoja tiene unas 900 celdas. */
const sameRow = (a: RowProps, b: RowProps) =>
  a.row === b.row &&
  a.row !== null &&
  a.edit === b.edit &&
  a.weightG === b.weightG &&
  a.grid.min === b.grid.min &&
  a.grid.ref?.row === b.grid.ref?.row &&
  a.grid.cells[0]!.text === b.grid.cells[0]!.text;

const Row = memo(function Row({ grid, row, institution, weightG, edit }: RowProps) {
  const block = grid.ref?.block;
  return (
    <tr style={{ "--h": grid.min } as React.CSSProperties}>
      {grid.cells.map((c) => (
        <td
          key={c.from}
          className={`if-${c.style}`}
          colSpan={c.to > c.from ? c.to - c.from + 1 : undefined}
          rowSpan={c.rowSpan}
        >
          {c.logo ? (
            <strong>{institution}</strong>
          ) : edit && c.edit === "section" && block ? (
            <span className="sheet-sec">
              {c.text}
              {block !== "fen" && (
                <button className="sheet-add" type="button" onClick={() => edit.add(block)}>
                  Agregar renglón
                </button>
              )}
            </span>
          ) : edit && c.edit && row && block ? (
            <CellControl
              cell={c}
              block={block}
              index={grid.ref!.row!}
              row={row}
              weightG={weightG}
              edit={edit}
            />
          ) : (
            c.text
          )}
        </td>
      ))}
    </tr>
  );
}, sameRow);

export function SheetTable({
  info,
  blocks,
  institution,
  edit,
}: {
  info: SheetInfo;
  blocks: SheetBlock[];
  institution: string;
  /** null = solo lectura. */
  edit: SheetEdit | null;
}) {
  const grid = sheetGrid(info, blocks);
  const rowOf = (g: GridRow) =>
    g.ref?.row === undefined ? null : blocks.find((b) => b.id === g.ref!.block)!.rows[g.ref.row]!;
  const draw = (rows: GridRow[]) =>
    rows.map((g, i) => (
      <Row
        key={g.ref ? `${g.ref.block}-${g.ref.row ?? "t"}` : `f-${i}`}
        grid={g}
        row={rowOf(g)}
        institution={institution}
        weightG={info.weightG}
        edit={edit}
      />
    ));
  return (
    <div
      className={`sheet-wrap${edit ? " is-edit" : ""}`}
      role="region"
      aria-label="Hoja de indicaciones"
      tabIndex={0}
    >
      <table className="ind-form">
        <colgroup>
          {columnPercents(grid).map((w, i) => (
            <col key={i} style={{ width: w }} />
          ))}
        </colgroup>
        <thead>{draw(grid.head)}</thead>
        <tbody>{draw(grid.body)}</tbody>
      </table>
    </div>
  );
}
