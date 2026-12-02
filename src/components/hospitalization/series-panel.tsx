"use client";

import { useCallback, useRef, useState } from "react";
import { fmtDate } from "@/clinical-engine/format";
import type { ClinicalRecord } from "@/clinical-engine/record";
import {
  growthVelocities,
  SERIES,
  seriesRows,
  type SeriesData,
  type SeriesId,
  type SeriesRow,
} from "@/clinical-engine/series";
import { saveSeriesAction } from "@/app/(app)/pacientes/[code]/internacion/actions";

// Tablas de controles seriados (maqueta seriesHtml): evaluación nutricional con velocidades
// calculadas y exámenes quincenales del prematuro con aviso fuera de la ventana.

export type SeriesState = {
  data: SeriesData;
  error: string | null;
  saving: boolean;
  save: (which: SeriesId, rowId: string, row: Record<string, string>) => void;
};

/** Estado de las dos tablas: comparten la sección `_series`, así que se guardan de a una. */
export function useSeries(code: string, initial: { data: SeriesData; version: number }): SeriesState {
  const [data, setData] = useState<SeriesData>(initial.data);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const version = useRef(initial.version);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const save = useCallback(
    (which: SeriesId, rowId: string, row: Record<string, string>) => {
      const run = async () => {
        setSaving(true);
        const r = await saveSeriesAction(code, which, rowId, row, version.current);
        setSaving(false);
        if (r.ok) {
          version.current = r.version;
          setData(r.data);
          setError(null);
        } else setError(r.error);
      };
      queue.current = queue.current.then(run, run);
    },
    [code],
  );
  return { data, error, saving, save };
}

const asText = (row: SeriesRow | undefined) =>
  Object.fromEntries(
    Object.entries(row ?? {})
      .filter(([, v]) => v !== null && v !== undefined)
      .map(([k, v]) => [k, String(v)]),
  );

export function SeriesPanel({
  which,
  rec,
  asOf,
  canEdit,
  series,
}: {
  which: SeriesId;
  rec: ClinicalRecord;
  asOf: string;
  canEdit: boolean;
  series: SeriesState;
}) {
  const def = SERIES[which];
  const table = series.data[which] ?? {};
  // Lo que se está escribiendo en cada fila (se guarda al salir de la celda).
  const [draft, setDraft] = useState<Record<string, Record<string, string>>>({});
  const rows = seriesRows(which, rec, table, asOf);
  const vel = which === "growth" ? growthVelocities(rec, table) : {};
  const outOfWindow = rows.filter((r) => r.outOfWindow).map((r) => r.label);

  const valueOf = (rowId: string, key: string) =>
    draft[rowId]?.[key] ??
    (table[rowId]?.[key] === null || table[rowId]?.[key] === undefined ? "" : String(table[rowId]![key]));
  const edit = (rowId: string, key: string, value: string) =>
    setDraft((d) => ({
      ...d,
      [rowId]: { ...(d[rowId] ?? sent.current[rowId] ?? asText(table[rowId])), [key]: value },
    }));
  // Lo último enviado por fila: la fila completa se arma desde acá, no desde los datos guardados,
  // para no perder un valor cuyo guardado todavía no volvió.
  const sent = useRef<Record<string, Record<string, string>>>({});
  const commit = (rowId: string) => {
    const row = draft[rowId];
    if (!row) return;
    const before = sent.current[rowId] ?? asText(table[rowId]);
    const changed = Object.keys({ ...row, ...before }).some((k) => (row[k] ?? "") !== (before[k] ?? ""));
    if (!changed) return;
    sent.current[rowId] = row;
    series.save(which, rowId, row);
  };

  const cell = (rowId: string, label: string, key: string, inputLabel: string) => (
    <td key={key}>
      <input
        className="input input-cell num"
        type="number"
        step="any"
        inputMode="decimal"
        aria-label={`${label} · ${inputLabel}`}
        value={valueOf(rowId, key)}
        disabled={!canEdit}
        onChange={(e) => edit(rowId, key, e.target.value)}
        onBlur={() => commit(rowId)}
      />
    </td>
  );

  return (
    <section className="panel" id={`series-${which}`} data-panel={which}>
      <div className="panel-head">
        <div>
          <h2 className="panel-title">
            {which === "growth" ? "Evaluación nutricional seriada" : "Exámenes quincenales del prematuro"}
          </h2>
          <p className="panel-sub">
            {which === "growth"
              ? "Los z-score se copian de la calculadora Fenton; las velocidades (columnas sombreadas) se calculan contra el control anterior o el nacimiento"
              : `Cada control tiene su día esperado con margen de ± ${def.window} días; fuera de la ventana el dato vale pero no es comparable`}
          </p>
        </div>
        {series.saving && (
          <span className="status-pill status-na" role="status">
            Guardando…
          </span>
        )}
      </div>
      <div className="panel-body tight">
        {series.error && (
          <div className="banner banner-danger" role="alert">
            <div>{series.error}</div>
            <button className="btn btn-secondary btn-sm" type="button" onClick={() => location.reload()}>
              Recargar datos
            </button>
          </div>
        )}
        {outOfWindow.length > 0 && (
          <div className="banner banner-warn">
            <div>Fuera de la ventana: {outOfWindow.join(", ")}.</div>
          </div>
        )}
        <div className="table-wrap series-wrap">
          <table className="clinical-table series-table">
            <thead>
              <tr>
                <th>Control</th>
                <th>Fecha</th>
                {def.inputs.map(([k, l, u]) => (
                  <th key={k}>
                    {l}
                    {u && <span className="th-unit">{u}</span>}
                  </th>
                ))}
                {which === "growth" && (
                  <>
                    <th className="calc">
                      Ganancia<span className="th-unit">g/kg/día</span>
                    </th>
                    <th className="calc">
                      Ganancia<span className="th-unit">g/semana</span>
                    </th>
                    <th className="calc">
                      Talla<span className="th-unit">cm/semana</span>
                    </th>
                    <th className="calc">
                      CC<span className="th-unit">cm/semana</span>
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const v = vel[r.id] ?? {};
                const num = (x: number | undefined) => (x === undefined ? "—" : String(x).replace(".", ","));
                return (
                  <tr
                    key={r.id}
                    data-row={r.id}
                    className={`${r.future ? "is-future" : ""}${r.outOfWindow ? " has-issue" : ""}`}
                  >
                    <th scope="row">
                      <span>{r.label}</span>
                      <span className="field-hint">esperado {fmtDate(r.expectedDate)}</span>
                    </th>
                    <td>
                      <input
                        className="input input-cell"
                        type="date"
                        aria-label={`${r.label} · fecha`}
                        value={valueOf(r.id, "date")}
                        disabled={!canEdit}
                        onChange={(e) => edit(r.id, "date", e.target.value)}
                        onBlur={() => commit(r.id)}
                      />
                      {r.outOfWindow && <span className="cell-warn">{r.outOfWindow}</span>}
                    </td>
                    {def.inputs.map(([k, l]) => cell(r.id, r.label, k, l))}
                    {which === "growth" && (
                      <>
                        <td className="num calc">{num(v.gkgd)}</td>
                        <td className="num calc">{num(v.gweek)}</td>
                        <td className="num calc">{num(v.lweek)}</td>
                        <td className="num calc">{num(v.hcweek)}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
