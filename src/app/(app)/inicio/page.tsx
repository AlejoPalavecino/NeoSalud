import Link from "next/link";
import { redirect } from "next/navigation";
import { UnitMap } from "@/components/clinical/unit-map";
import { hasPermission } from "@/server/access";
import { requireUser } from "@/server/auth";
import { todayAR } from "@/server/clinical/today";
import { unitOverview } from "@/server/clinical/unit";
import { prisma } from "@/server/db/client";

export const metadata = { title: "Inicio · NeoSalud" };

const ACTION_LABEL: Record<string, string> = {
  "admission.create": "Ingreso rápido",
  "admission.sector_changed": "Pase interno de sector",
  "admission.care_level_changed": "Cambio de nivel de cuidados",
  "admission.isolation_set": "Indicación de aislamiento",
  "admission.isolation_ended": "Suspensión de aislamiento",
  "record.section_saved": "Cambio en la ficha",
  "admission.seed_demo": "Carga de datos de demostración",
};

function Kpi({
  label,
  value,
  note,
  href,
  tone,
}: {
  label: string;
  value: number;
  note: string;
  href: string;
  tone?: "action" | "missing" | "";
}) {
  return (
    <Link className={`kpi${tone ? ` kpi-${tone}` : ""}`} href={href}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value num">{value}</span>
      <span className="kpi-note">{note}</span>
    </Link>
  );
}

export default async function InicioPage({
  searchParams,
}: {
  searchParams: Promise<{ dispositivo?: string }>;
}) {
  const s = await requireUser();
  // Administración TI no ve datos clínicos: su inicio es Administración.
  if (!(await hasPermission(s, "viewClinical"))) redirect("/administracion");
  const { dispositivo } = await searchParams;
  const today = todayAR();
  const u = await unitOverview(prisma, today);
  const canCreate = await hasPermission(s, "createPatient");
  const canAudit = await hasPermission(s, "viewAudit");

  const hour = Number(
    new Intl.DateTimeFormat("es-AR", {
      hour: "numeric",
      hour12: false,
      timeZone: "America/Argentina/Buenos_Aires",
    }).format(new Date()),
  );
  const greet = hour < 12 ? "Buen día" : hour < 20 ? "Buenas tardes" : "Buenas noches";
  const dateText = new Date(`${today}T12:00:00Z`).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const timeOf = (d: Date) =>
    new Intl.DateTimeFormat("es-AR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/Argentina/Buenos_Aires",
    }).format(d);

  return (
    <>
      {dispositivo === "nuevo" && (
        <p className="alert alert-info mb-5" role="status">
          Ingresaste desde un dispositivo nuevo. Si no fuiste vos, cambiá la contraseña desde «Mi cuenta» y
          avisá a jefatura.
        </p>
      )}
      <div className="page-header">
        <div>
          <p className="dash-date">{dateText.charAt(0).toUpperCase() + dateText.slice(1)}</p>
          <h1 className="page-title">
            {greet}, {s.user.fullName}
          </h1>
        </div>
        <div className="page-actions">
          {canCreate && (
            <Link className="btn btn-primary" href="/ingresos#ingreso-rapido">
              Ingreso rápido
            </Link>
          )}
        </div>
      </div>

      <div className="kpis">
        <Kpi
          label="Internados"
          value={u.active.length}
          note={
            u.active.length > u.totalBeds
              ? `Sobreocupación: ${u.active.length - u.totalBeds} más que las ${u.totalBeds} cunas`
              : `${u.totalBeds - u.active.length} cunas libres de ${u.totalBeds}`
          }
          href="#mapa"
          tone={u.active.length > u.totalBeds ? "action" : ""}
        />
        <Kpi
          label="Ingresos de hoy"
          value={u.admittedToday.length}
          note={u.admittedToday.length ? `Último: ${u.admittedToday[0]!.fullName}` : "Sin ingresos todavía"}
          href="/ingresos"
        />
        <Kpi
          label="Egresos de hoy"
          value={u.dischargedToday.length}
          note={u.dischargedToday.length ? "Ver en Hospitalización" : "Sin egresos todavía"}
          href="/hospitalizacion"
        />
        <Kpi
          label="Ingresos sin firmar"
          value={u.unsignedAdm.length}
          note={u.unsignedAdm.length ? "Incompletos o sin validar" : "Todo firmado"}
          href="/ingresos"
          tone={u.unsignedAdm.length ? "action" : ""}
        />
        <Kpi
          label="Altas pendientes"
          value={u.pendingEpi.length}
          note={u.pendingEpi.length ? "Epicrisis sin firmar" : "Epicrisis al día"}
          href="/hospitalizacion"
          tone={u.pendingEpi.length ? "action" : ""}
        />
        <Kpi
          label="Con datos por completar"
          value={u.pendingData.length}
          note="Internados con preguntas sin responder"
          href="/hospitalizacion"
          tone={u.pendingData.length ? "missing" : ""}
        />
      </div>

      <div className="dash-cols">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Para resolver</h2>
              <p className="panel-sub">
                Firmas pendientes y registros con problemas, de lo más urgente a lo menos
              </p>
            </div>
          </div>
          <div className="panel-body tight">
            {u.todo.length ? (
              <>
                <ul className="todo-list dash-todo">
                  {u.todo.slice(0, 12).map((t, i) => (
                    <li key={`${t.patient.code}-${i}`}>
                      <Link className="todo-item" href={t.href}>
                        <span className={`todo-mark tone-${t.tone}`} aria-hidden="true" />
                        <span>
                          <strong>{t.patient.fullName}</strong>
                          <span className="todo-text">{t.text}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {u.todo.length > 12 && <p className="field-hint dash-more">y {u.todo.length - 12} más</p>}
              </>
            ) : (
              <p className="empty-state">No hay pendientes.</p>
            )}
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Actividad reciente</h2>
              <p className="panel-sub">Últimos registros de la bitácora</p>
            </div>
            {canAudit && (
              <Link className="btn btn-ghost btn-sm" href="/administracion?tab=auditoria">
                Ver todo
              </Link>
            )}
          </div>
          <div className="panel-body tight">
            {u.recent.length ? (
              <ul className="activity">
                {u.recent.map((a) => (
                  <li key={a.id}>
                    <span className="activity-time mono">{timeOf(a.at)}</span>
                    <span>
                      <strong>{ACTION_LABEL[a.action] ?? a.action}</strong>
                      <span className="todo-text">
                        {a.code} · {a.user}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-state">Todavía no hay actividad.</p>
            )}
          </div>
        </section>
      </div>

      <UnitMap sectors={u.sectors} active={u.active} totalBeds={u.totalBeds} canCreate={canCreate} />
    </>
  );
}
