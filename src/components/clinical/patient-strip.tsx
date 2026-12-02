import Link from "next/link";
import { fmtGa, fmtWeight, num } from "@/clinical-engine/format";
import type { PatientHeader } from "@/server/clinical/patient";
import { SectorDialog } from "./sector-dialog";

const STATUS: Record<string, [string, string]> = {
  ingreso_incompleto: ["Ingreso incompleto", "status-incomp"],
  hospitalizado: ["Hospitalizado", "status-hosp"],
  egresado: ["Egresado", "status-egr"],
  fallecido: ["Fallecido", "status-fall"],
};

// Encabezado persistente del paciente (maqueta renderPatientStrip).
export function PatientStrip({
  p,
  current,
  canEdit,
  sectors,
}: {
  p: PatientHeader;
  current: string;
  canEdit: boolean;
  sectors: { id: string; name: string }[];
}) {
  const [label, cls] = STATUS[p.status] ?? [p.status, "status-na"];
  const facts = [
    num(p.gaWeeks) === null ? "EG sin responder" : `${fmtGa(p.gaWeeks, p.gaDays)} semanas`,
    fmtWeight(p.birthWeight, "peso sin responder"),
    p.dayOfLife === null ? null : `día ${p.dayOfLife} de vida`,
    p.active ? (p.sectorName ?? "sin sector") : null,
  ].filter(Boolean);
  return (
    <div className="patient-strip">
      <div className="history-head">
        <Link className="back-link" href="/inicio">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
          Volver a la unidad
        </Link>
        <div className="history-id">
          <h1 className="history-name">{p.fullName}</h1>
          <span className={`status-pill ${cls}`}>{label}</span>
          {canEdit && p.active && (
            <SectorDialog
              code={p.code}
              fullName={p.fullName}
              sectorId={p.sectorId}
              sectors={sectors}
              stays={p.stays}
            />
          )}
        </div>
        <p className="history-facts">
          {facts.join(", ")}{" "}
          <span className="mono history-ids">
            {p.code}
            {p.hc ? `, ${p.hc}` : ""}
          </span>
        </p>
        <nav className="hsteps" aria-label="Pasos de la internación">
          {p.steps.map((s, i) => (
            <Link
              key={s.route}
              className={`hstep ${current === s.route ? "is-current" : ""} hstep-${s.tone}`}
              href={`/pacientes/${p.code}/${s.route}`}
              aria-current={current === s.route ? "step" : undefined}
            >
              <span className="hstep-num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="hstep-text">
                <span className="hstep-title">{s.title}</span>
                <span className="hstep-state">{s.state}</span>
              </span>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
