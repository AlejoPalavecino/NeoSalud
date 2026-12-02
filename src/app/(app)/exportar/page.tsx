import Link from "next/link";
import { hasPermission, requirePagePermission } from "@/server/access";
import { ROLE_LABELS } from "@/server/access/matrix";
import { todayAR } from "@/server/clinical/today";
import { prisma } from "@/server/db/client";
import { exportDataset } from "@/server/exports/dataset";
import { dictionaryRows } from "@/server/exports/dictionary";
import {
  HOW_TO_READ,
  metadataRows,
  rateRows,
  rateText,
  SHEETS,
  summaryRows,
  type SheetId,
} from "@/server/exports/excel";
import { pseudonym } from "@/server/exports/pseudonym";

export const metadata = { title: "Exportar · NeoSalud" };

// Exportación y diccionario de datos (maqueta viewExportacion): descargas por rol y vista previa de
// las 7 hojas del Excel Maestro, calculadas con el motor a la fecha de hoy.

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <table className="clinical-table">
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Tile({
  title,
  hint,
  href,
  label,
  primary,
  allowed,
}: {
  title: string;
  hint: string;
  href: string;
  label: string;
  primary?: boolean;
  allowed: boolean;
}) {
  return (
    <div className="option-tile">
      <strong>{title}</strong>
      <p className="field-hint" style={{ margin: "4px 0 14px" }}>
        {hint}
      </p>
      {allowed ? (
        <a className={`btn ${primary ? "btn-primary" : "btn-secondary"} btn-sm`} href={href} download>
          {label}
        </a>
      ) : (
        <>
          <button
            className={`btn ${primary ? "btn-primary" : "btn-secondary"} btn-sm`}
            type="button"
            disabled
          >
            {label}
          </button>
          <span className="field-hint" style={{ marginLeft: 8 }}>
            Requiere rol Planta o Jefatura
          </span>
        </>
      )}
    </div>
  );
}

export default async function ExportarPage({ searchParams }: { searchParams: Promise<{ hoja?: string }> }) {
  const session = await requirePagePermission("exportPseudonymized");
  const full = await hasPermission(session, "exportFull");
  const { hoja } = await searchParams;
  const sheet: SheetId = SHEETS.some(([id]) => id === hoja) ? (hoja as SheetId) : "metadatos";
  const d = await exportDataset(prisma, todayAR());
  const exportedBy = `${session.user.fullName} (${ROLE_LABELS[session.user.role]})`;

  let preview: React.ReactNode;
  if (sheet === "metadatos") preview = <Table head={["Campo", "Valor"]} rows={metadataRows(d, exportedBy)} />;
  else if (sheet === "base")
    preview = (
      <Table
        head={[
          "ID",
          "Sexo",
          "EG",
          "Peso (g)",
          "Fenton",
          "INTERGROWTH",
          "Días O2",
          "DBP Jensen",
          "Días-catéter",
          "Estado",
        ]}
        rows={d.master.map((r) => [
          <span key="id" className="mono">
            {full ? r.code : pseudonym(r.code)}
          </span>,
          r.sex,
          r.ga,
          r.birthWeight ?? "",
          r.fenton,
          r.intergrowth,
          r.o2Days,
          r.dbpJensen,
          r.catheterDays,
          r.status,
        ])}
      />
    );
  else if (sheet === "como-leer")
    preview = (
      <Table
        head={["Valor en la celda", "Qué significa", "Cómo tratarlo en el análisis"]}
        rows={HOW_TO_READ.map(([v, m, t]) => [
          <span key="v" className="mono">
            {v}
          </span>,
          m,
          t,
        ])}
      />
    );
  else if (sheet === "diccionario") {
    const dict = dictionaryRows();
    preview = (
      <>
        <p className="field-hint" style={{ margin: "0 0 10px" }}>
          {dict.length} variables: {dict.filter((x) => x.status === "Núcleo").length} núcleo y{" "}
          {dict.filter((x) => x.status === "A confirmar").length} a confirmar con el servicio.
        </p>
        <Table
          head={["Variable", "Etiqueta", "Módulo", "Tipo", "Valores permitidos / regla", "Estado"]}
          rows={dict.map((x) => [
            <span key="k" className="mono">
              {x.key}
            </span>,
            x.label,
            x.module,
            x.type,
            x.domain,
            x.status === "A confirmar" ? (
              <span key="s" className="badge-confirm">
                A confirmar
              </span>
            ) : (
              x.status
            ),
          ])}
        />
      </>
    );
  } else if (sheet === "resumen")
    preview = <Table head={["Indicador", "Resultado", "Detalle"]} rows={summaryRows(d)} />;
  else if (sheet === "tasas")
    preview = (
      <Table
        head={["Morbilidad", "Numerador", "Denominador", "Tasa", "NA (fuera de riesgo)", "SD (deuda)"]}
        rows={rateRows(d).map(([name, t]) => [name, t.yes, t.denom, rateText(t), t.na, t.missing])}
      />
    );
  else
    preview = d.debt.length ? (
      <Table
        head={["ID", "Paciente", "Inconsistencia / Deuda", "Acción sugerida"]}
        rows={d.debt.map((r) => [
          <span key="id" className="mono">
            {r.code}
          </span>,
          r.fullName,
          <span key="i" style={{ color: "var(--warn-ink)" }}>
            {r.issue}
          </span>,
          r.action,
        ])}
      />
    ) : (
      <div className="empty-state">Sin errores ni deuda de registro.</div>
    );

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Exportación y diccionario de datos</h1>
          <p className="page-desc">
            Generación directa desde los datos consolidados. Incluye opción pseudonimizada sin nombres ni DNI
            para reportes externos o investigación. Cada descarga queda en la auditoría.
          </p>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Descargas disponibles</h2>
        </div>
        <div className="panel-body">
          <div className="grid-equal">
            <Tile
              title="Excel Maestro (.xlsx)"
              hint="Un archivo con las 7 hojas de la vista previa: metadatos, base maestra, cómo leer los valores, diccionario, resumen, tasas y deuda de registro."
              href="/api/exportar/excel"
              label="Descargar Excel Maestro"
              primary
              allowed={full}
            />
            <Tile
              title="Base maestra (CSV compatible Excel)"
              hint="Una fila por paciente con variables primarias y derivadas (tamaño al nacer, DBP, días-catéter)."
              href="/api/exportar/base-csv"
              label="Descargar base maestra"
              allowed={full}
            />
            <Tile
              title="CSV pseudonimizado (sin datos filiatorios)"
              hint="Excluye nombres, HC y DNI materno; cada paciente lleva un código estable que no permite volver a él. Apto para redes neonatales, Dirección y estadística."
              href="/api/exportar/seudonimizado-csv"
              label="Descargar CSV pseudonimizado"
              allowed
            />
            <Tile
              title="JSON completo del servicio"
              hint="Incluye pacientes, líneas de tiempo, tablas seriadas y documentos."
              href="/api/exportar/json"
              label="Descargar JSON"
              allowed={full}
            />
            <Tile
              title="Diccionario de datos versionado"
              hint="Todas las variables con dominio, módulo y estado núcleo / a confirmar. Sirve para revisar con el servicio qué se registra."
              href="/api/exportar/diccionario-csv"
              label="Descargar diccionario (.csv)"
              allowed
            />
            <Tile
              title="Diccionario de datos (JSON)"
              hint="El mismo diccionario en JSON, con su versión, para sistemas que lo lean automáticamente."
              href="/api/exportar/diccionario-json"
              label="Descargar diccionario (.json)"
              allowed
            />
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Vista previa de las 7 hojas del Excel Maestro</h2>
            <p className="panel-sub">Lo mismo que trae el archivo .xlsx, calculado a la fecha de hoy</p>
          </div>
        </div>
        <div className="panel-body">
          <div className="system-tabs" role="tablist" aria-label="Hojas del Excel Maestro">
            {SHEETS.map(([id, label]) => (
              <Link
                key={id}
                className={`sys-tab${sheet === id ? " active" : ""}`}
                role="tab"
                aria-selected={sheet === id}
                href={`/exportar?hoja=${id}`}
                scroll={false}
              >
                {id === "errores" ? `${label} (${d.debt.length})` : label}
              </Link>
            ))}
          </div>
          <div className="table-wrap">{preview}</div>
        </div>
      </section>
    </>
  );
}
