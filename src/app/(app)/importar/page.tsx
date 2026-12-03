import Link from "next/link";
import { notFound } from "next/navigation";
import { fmtDate, fmtGa, fmtWeight } from "@/clinical-engine/format";
import { UploadForm } from "@/components/imports/upload-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { fmtDateTime } from "@/components/ui/datetime";
import { requirePagePermission } from "@/server/access";
import { prisma } from "@/server/db/client";
import { showValue, type RowKind } from "@/server/imports/analyze";
import { loadBatch, pendingBatches, type Batch, type BatchRow } from "@/server/imports/batch";
import { IMPORT_COLUMNS } from "@/server/imports/columns";
import { commitBatchAction, decideRowAction, discardBatchAction } from "./actions";

export const metadata = { title: "Importar datos · NeoSalud" };

// Importar planillas (maqueta viewImportar): plantilla oficial .xlsx, carga, verificación de los 3
// identificadores y bandeja de revisión con aprobación por fila. Solo planillas Excel (docs/10 §9).

const KIND: Record<RowKind, [string, string]> = {
  create: ["Nuevo ingreso", "status-hosp"],
  update: ["Actualización", "status-alta"],
  unchanged: ["Sin cambios", "status-warn"],
  blocked: ["Bloqueado 3-ID", "status-danger"],
  error: ["Con errores", "status-danger"],
};

function Stepper({ step }: { step: 1 | 3 }) {
  const items = [
    "Elegir archivo",
    "Verificar identidad (HC, sexo y fecha de nacimiento)",
    "Revisar y confirmar",
  ];
  return (
    <div className="stepper" aria-label="Pasos de importación">
      {items.map((label, i) => {
        const n = i + 1;
        const cls = n === step ? "active" : n < step ? "done" : "";
        return (
          <div key={n} className={`step-item ${cls}`} aria-current={n === step ? "step" : undefined}>
            <span className="step-num">{n}</span>
            {label}
          </div>
        );
      })}
    </div>
  );
}

function Pill({ ok, label, bad }: { ok: boolean; label: string; bad: string }) {
  return (
    <span
      className={`status-pill ${ok ? "status-ok" : "status-danger"}`}
    >{`${label} ${ok ? "OK" : bad}`}</span>
  );
}

function RowCells({ row, batch }: { row: BatchRow; batch: Batch }) {
  const v = row.data.values;
  const [kindLabel, kindCls] = KIND[row.kind];
  const open = batch.status === "pending";
  const approvable = row.kind === "create" || row.kind === "update";
  const color = (level: string) => (level === "warning" ? "var(--warn-ink)" : "var(--danger-ink)");
  return (
    <tr data-row={row.rowNumber}>
      <td className="num">{row.rowNumber}</td>
      <td>
        <span className={`status-pill ${kindCls}`}>{kindLabel}</span>
      </td>
      <td>
        <strong>{row.data.fullName ?? row.data.target?.fullName ?? "Sin nombre"}</strong>
        <div className="field-hint mono">
          {[
            (v.hc as string) ?? "Sin HC",
            (v.sex as string) ?? "sexo —",
            fmtDate(v.birthDate as string) || "nac. —",
            v.gaWeeks !== undefined ? fmtGa(v.gaWeeks, v.gaDays) : null,
            v.birthWeight !== undefined ? fmtWeight(v.birthWeight) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
        {row.data.target && (
          <div className="field-hint">
            Ficha:{" "}
            <Link href={`/pacientes/${row.data.target.code}/ingreso`} className="mono">
              {row.data.target.code}
            </Link>
          </div>
        )}
      </td>
      <td>
        {row.data.idCheck ? (
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <Pill ok={row.data.idCheck.hc} label="HC" bad="Error" />
            <Pill ok={row.data.idCheck.sex} label="Sexo" bad="No coincide" />
            <Pill ok={row.data.idCheck.birthDate} label="F. Nac" bad="No coincide" />
          </div>
        ) : row.kind === "create" ? (
          <span className="field-hint">HC nueva: no hay ficha con qué comparar</span>
        ) : (
          <span className="field-hint">Sin verificar</span>
        )}
      </td>
      <td style={{ maxWidth: 360 }}>
        {row.changes.length > 0 && (
          <ul className="import-changes" aria-label="Archivo contra valor actual">
            {row.changes.map((c) => (
              <li key={c.key}>
                {c.label}: <span className="field-hint">{showValue(c.key, c.current)}</span> →{" "}
                <strong>{showValue(c.key, c.proposed)}</strong>
              </li>
            ))}
          </ul>
        )}
        {row.issues.map((i, k) => (
          <div key={k} style={{ fontSize: 14, color: color(i.level) }}>
            {i.text}
          </div>
        ))}
        {!row.changes.length && !row.issues.length && (
          <span className="field-hint">Sin advertencias · listo para aprobar</span>
        )}
      </td>
      <td>
        {row.resultCode ? (
          <Link className="status-pill status-ok" href={`/pacientes/${row.resultCode}/ingreso`}>
            {row.kind === "create" ? "Creado" : "Actualizado"} {row.resultCode}
          </Link>
        ) : !approvable ? (
          <span className="status-pill status-danger">
            {row.kind === "unchanged" ? "Nada para aplicar" : "No se puede aprobar"}
          </span>
        ) : open ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <form action={decideRowAction.bind(null, batch.id, row.id, "approved")}>
              <button
                className={`btn btn-sm ${row.decision === "approved" ? "btn-primary" : "btn-secondary"}`}
                type="submit"
                aria-pressed={row.decision === "approved"}
                aria-label={`Aprobar fila ${row.rowNumber}`}
              >
                Aprobar
              </button>
            </form>
            <form action={decideRowAction.bind(null, batch.id, row.id, "rejected")}>
              <button
                className={`btn btn-sm ${row.decision === "rejected" ? "btn-danger" : "btn-secondary"}`}
                type="submit"
                aria-pressed={row.decision === "rejected"}
                aria-label={`Rechazar fila ${row.rowNumber}`}
              >
                Rechazar
              </button>
            </form>
          </div>
        ) : (
          <span className="status-pill status-warn">
            {row.decision === "approved" ? "No aplicada" : "Rechazada"}
          </span>
        )}
      </td>
    </tr>
  );
}

function BatchView({ batch }: { batch: Batch }) {
  const approved = batch.rows.filter((r) => r.decision === "approved").length;
  const blocked = batch.rows.filter((r) => r.kind === "blocked").length;
  const errors = batch.rows.filter((r) => r.kind === "error").length;
  const pending = batch.rows.filter(
    (r) => r.decision === "pending" && (r.kind === "create" || r.kind === "update"),
  ).length;
  const created = batch.rows.filter((r) => r.resultCode && r.kind === "create").length;
  const updated = batch.rows.filter((r) => r.resultCode && r.kind === "update").length;
  const open = batch.status === "pending";
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">
            {open ? "Bandeja de revisión" : "Lote confirmado"} · {batch.fileName}
          </h2>
          <p className="panel-sub">
            {batch.rows.length} filas · {blocked} bloqueada(s) por la barrera de 3 identificadores · {errors}{" "}
            con errores · {approved} aprobada(s)
            {open && pending > 0 && ` · ${pending} sin decidir`}
          </p>
        </div>
        {open && (
          <div className="page-actions">
            <form action={discardBatchAction.bind(null, batch.id)}>
              <SubmitButton className="btn btn-secondary btn-sm" pendingText="Descartando…">
                Descartar lote
              </SubmitButton>
            </form>
            <form action={commitBatchAction.bind(null, batch.id)}>
              {approved ? (
                <SubmitButton className="btn btn-primary btn-sm" pendingText="Aplicando lote…">
                  Confirmar lote ({approved})
                </SubmitButton>
              ) : (
                <button className="btn btn-primary btn-sm" type="button" disabled>
                  Confirmar lote (0)
                </button>
              )}
            </form>
          </div>
        )}
      </div>
      {!open && batch.closedAt && (
        <div className="banner banner-ok" role="status" style={{ margin: "0 20px 12px" }}>
          Importación aplicada el {fmtDateTime(batch.closedAt)}: {created} alta(s) y {updated}{" "}
          actualización(es) tras revisión humana. Las filas no aprobadas no se guardaron.
        </div>
      )}
      {open && pending > 0 && (
        <div className="banner banner-info" style={{ margin: "0 20px 12px" }}>
          Al confirmar se aplican solo las filas aprobadas; las que queden sin decidir no se guardan.
        </div>
      )}
      <div className="panel-body tight">
        <div className="table-wrap">
          <table className="clinical-table">
            <thead>
              <tr>
                <th>Fila</th>
                <th>Tipo</th>
                <th>Paciente en archivo</th>
                <th>Verificación 3-ID (HC · Sexo · F. Nac.)</th>
                <th>Observaciones · archivo contra valor actual</th>
                <th>Decisión humana</th>
              </tr>
            </thead>
            <tbody>
              {batch.rows.map((r) => (
                <RowCells key={r.id} row={r} batch={batch} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export default async function ImportarPage({ searchParams }: { searchParams: Promise<{ lote?: string }> }) {
  await requirePagePermission("importFiles");
  const { lote } = await searchParams;
  const batch = lote && /^[0-9a-f-]{36}$/i.test(lote) ? await loadBatch(prisma, lote) : null;
  if (lote && (!batch || batch.status === "discarded")) notFound();
  const pending = batch ? [] : await pendingBatches(prisma);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Importar planillas</h1>
          <p className="page-desc">
            Carga de datos existentes desde Excel, siempre con revisión humana antes de guardar y sin IA. Lo
            que la planilla no trae queda «Sin responder».
          </p>
        </div>
        <div className="page-actions">
          <a className="btn btn-secondary" href="/api/importar/plantilla" download>
            Descargar plantilla .xlsx
          </a>
          {batch && (
            <Link className="btn btn-secondary" href="/importar">
              Subir otra planilla
            </Link>
          )}
        </div>
      </div>

      <Stepper step={batch ? 3 : 1} />

      {batch ? (
        <BatchView batch={batch} />
      ) : (
        <>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Subir planilla del servicio</h2>
                <p className="panel-sub">
                  Columnas: <span className="mono">{IMPORT_COLUMNS.map((c) => c.header).join(", ")}</span>
                </p>
              </div>
            </div>
            <div className="panel-body">
              <div className="grid-equal">
                <UploadForm />
                <div className="option-tile">
                  <strong style={{ display: "block", color: "var(--navy)", marginBottom: 6 }}>
                    Cómo se verifica cada fila
                  </strong>
                  <ul className="field-hint" style={{ margin: 0, paddingLeft: 18 }}>
                    <li>HC nueva: se crea el ingreso con lo que trae la fila (nombre obligatorio).</li>
                    <li>
                      HC existente: sexo y fecha de nacimiento tienen que coincidir con la ficha; si no, la
                      fila queda bloqueada.
                    </li>
                    <li>
                      Una actualización muestra cada dato «archivo contra valor actual» para aprobarlo; no
                      cambia nombre ni nivel de cuidados.
                    </li>
                    <li>Lo vacío nunca se completa con valores por defecto.</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>
          {pending.length > 0 && (
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">Lotes en revisión</h2>
                  <p className="panel-sub">Subidos y todavía sin confirmar ni descartar</p>
                </div>
              </div>
              <div className="panel-body tight">
                <table className="clinical-table">
                  <thead>
                    <tr>
                      <th>Archivo</th>
                      <th>Subido</th>
                      <th>Filas</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {pending.map((b) => (
                      <tr key={b.id}>
                        <td>{b.fileName}</td>
                        <td>{fmtDateTime(b.createdAt)}</td>
                        <td className="num">{b.rows}</td>
                        <td>
                          <Link className="btn btn-secondary btn-sm" href={`/importar?lote=${b.id}`}>
                            Revisar
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
