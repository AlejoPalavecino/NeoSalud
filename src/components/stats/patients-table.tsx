"use client";

import { useRouter } from "next/navigation";
import type { PatientRow } from "@/clinical-engine/stats-tabs";
import { StatusPill } from "@/components/clinical/format";

// Pacientes de la cohorte (maqueta statsTabHtml «pacientes»): cada fila abre el paciente en
// Hospitalización y epicrisis; la cohorte se descarga en CSV.
export function PatientsTable({
  rows,
  csvHref,
  identified,
}: {
  rows: PatientRow[];
  /** Vacío si el rol no puede exportar. */
  csvHref: string;
  identified: boolean;
}) {
  const router = useRouter();
  const open = (code: string) => router.push(`/hospitalizacion?p=${encodeURIComponent(code)}&tab=resumen`);
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Pacientes de la cohorte</h2>
          <p className="panel-sub">
            {rows.length} paciente(s). Tocá una fila para abrirlo en Hospitalización y epicrisis
          </p>
        </div>
        {csvHref && (
          <a className="btn btn-secondary btn-sm" href={csvHref} download>
            {identified ? "Descargar CSV" : "Descargar CSV sin nombres"}
          </a>
        )}
      </div>
      <div className="panel-body tight">
        <div className="table-wrap">
          <table className="clinical-table rows-clickable">
            <thead>
              <tr>
                <th>Paciente</th>
                <th>EG</th>
                <th>Peso</th>
                <th>Sexo</th>
                <th>Ingreso</th>
                <th>Días</th>
                <th>Estado</th>
                <th>DBP</th>
                <th>Sepsis tardía</th>
                <th>NEC</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.code}
                  tabIndex={0}
                  onClick={() => open(r.code)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      open(r.code);
                    }
                  }}
                >
                  <td>
                    <strong>{r.name}</strong>
                  </td>
                  <td className="num">{r.ga}</td>
                  <td className="num">{r.weight}</td>
                  <td>{r.sex}</td>
                  <td className="num">{r.admit}</td>
                  <td className="num">{r.days}</td>
                  <td>
                    <StatusPill status={r.status} />
                  </td>
                  <td>{r.dbp}</td>
                  <td>{r.late}</td>
                  <td>{r.nec}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
