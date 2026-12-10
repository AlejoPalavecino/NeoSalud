import Link from "next/link";
import { redirect } from "next/navigation";
import { UnitMap } from "@/components/clinical/unit-map";
import { GuardFill, GuardSign } from "@/components/clinical/guard";
import { fmtDate, fmtGa, fmtWeight, num } from "@/clinical-engine/format";
import { hasPermission } from "@/server/access";
import { signChecks } from "@/server/clinical/documents";
import { loadAdmissions, META_SECTION, type MetaData } from "@/server/clinical/record";
import { financiersByKind } from "@/server/config/settings";
import { requireUser } from "@/server/auth";
import { todayAR } from "@/server/clinical/today";
import { unitOverview, type GuardItem } from "@/server/clinical/unit";
import { prisma } from "@/server/db/client";

export const metadata = { title: "Inicio · NeoSalud" };

const ACTION_LABEL: Record<string, string> = {
  "admission.create": "Ingreso rápido",
  "admission.sector_changed": "Pase interno de sector",
  "admission.care_level_changed": "Cambio de nivel de cuidados",
  "admission.isolation_set": "Indicación de aislamiento",
  "admission.isolation_ended": "Suspensión de aislamiento",
  "record.section_saved": "Cambio en la ficha",
  "record.branch_discarded": "Descarte de rama por cambio de cronología",
  "admission.seed_demo": "Carga de datos de demostración",
};

function Kpi({
  label,
  value,
  note,
  tone,
  bar,
}: {
  label: string;
  value: React.ReactNode;
  note: string;
  tone?: "action" | "missing" | "";
  bar?: number;
}) {
  return (
    <div className={`kpi kpi-static${tone ? ` kpi-${tone}` : ""}`}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value num">{value}</span>
      <span className="kpi-note">{note}</span>
      {bar !== undefined && (
        <span className="kpi-bar" aria-hidden="true">
          <i style={{ width: `${Math.min(100, Math.round(bar))}%` }} />
        </span>
      )}
    </div>
  );
}

const GROUPS = [
  ["firmar", "Firmar"],
  ["completar", "Completar"],
  ["revisar", "Revisar"],
] as const;

export default async function InicioPage({
  searchParams,
}: {
  searchParams: Promise<{ dispositivo?: string; p?: string; i?: string }>;
}) {
  const s = await requireUser();
  // Administración TI no ve datos clínicos: su inicio es Administración.
  if (!(await hasPermission(s, "viewClinical"))) redirect("/administracion");
  const { dispositivo, p: selKey, i: selIdx } = await searchParams;
  const today = todayAR();
  const u = await unitOverview(prisma, today);
  const canCreate = await hasPermission(s, "createPatient");
  const canAudit = await hasPermission(s, "viewAudit");
  const canEdit = await hasPermission(s, "editClinical");
  const canSign = await hasPermission(s, "signDocuments");

  // Pendiente elegido: el de la URL; si ya se resolvió, el que quedó en su lugar (pasa solo al siguiente).
  const items = u.guard;
  const sel: GuardItem | undefined =
    items.find((it) => it.key === selKey) ?? items[Math.min(Number(selIdx) || 0, items.length - 1)];
  const idx = sel ? items.indexOf(sel) : -1;
  const next = sel ? (items[idx + 1] ?? (idx > 0 ? items[0] : undefined)) : undefined;
  const hrefOf = (it: GuardItem, i: number) => `/inicio?p=${encodeURIComponent(it.key)}&i=${i}`;
  const nextHref = next ? `/inicio?p=${encodeURIComponent(next.key)}&i=${idx}` : `/inicio?i=${idx}`;
  const count = (g: GuardItem["group"]) => items.filter((it) => it.group === g).length;
  const sectorName = (id: string | null) =>
    u.sectors.find((x) => x.id === id)?.name ?? "sin nivel de cuidados";
  const supportMix = Object.entries(
    u.onSupport.reduce<Record<string, number>>((acc, m) => ({ ...acc, [m]: (acc[m] ?? 0) + 1 }), {}),
  )
    .map(([m, n]) => `${m} ${n}`)
    .join(", ");
  const withMissing = u.active.filter((p) => p.missingAdmission).length;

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
          <p className="dash-date">
            {dateText.charAt(0).toUpperCase() + dateText.slice(1)}, {s.user.fullName}
          </p>
          <h1 className="page-title">Mi guardia</h1>
        </div>
        <div className="page-actions">
          {canCreate && (
            <Link className="btn btn-primary" href="/ingresos#ingreso-rapido">
              Ingreso rápido
            </Link>
          )}
        </div>
      </div>

      <div className="kpis kpis-4">
        <Kpi
          label="Para resolver"
          value={items.length}
          note={
            items.length
              ? `${count("firmar")} para firmar, ${count("completar")} para completar, ${count("revisar")} para revisar`
              : "Nada pendiente en tu guardia"
          }
          tone={items.length ? "action" : ""}
        />
        <Kpi
          label="Ocupación"
          value={`${u.active.length} de ${u.totalBeds}`}
          note={
            u.active.length > u.totalBeds
              ? `Sobreocupación: ${u.active.length - u.totalBeds} más que las cunas`
              : `${u.totalBeds - u.active.length} ${u.totalBeds - u.active.length === 1 ? "cuna libre" : "cunas libres"}`
          }
          tone={u.active.length > u.totalBeds ? "action" : ""}
          bar={(100 * u.active.length) / Math.max(1, u.totalBeds)}
        />
        <Kpi
          label="Con soporte respiratorio"
          value={u.onSupport.length}
          note={
            u.onSupport.length
              ? `${supportMix}, según el último cambio registrado`
              : "Nadie con soporte registrado"
          }
        />
        <Kpi
          label="Datos sin responder"
          value={u.missingAdmissionTotal}
          note={
            withMissing
              ? `Datos núcleo del ingreso en ${withMissing} ${withMissing === 1 ? "bebé" : "bebés"}`
              : "Ingresos completos"
          }
          tone={u.missingAdmissionTotal ? "missing" : ""}
        />
      </div>

      <div className="guard">
        <section className="panel guard-tray" aria-label="Pendientes de la guardia">
          {items.length ? (
            GROUPS.map(([g, title]) => {
              const list = items.filter((it) => it.group === g);
              return list.length ? (
                <div key={g}>
                  <h2 className="guard-group">
                    <span>{title}</span> <span className="num">{list.length}</span>
                  </h2>
                  <ul className="guard-list">
                    {list.map((it) => (
                      <li key={it.key}>
                        <Link
                          className={`guard-item${it === sel ? " is-on" : ""}`}
                          href={hrefOf(it, items.indexOf(it))}
                          scroll={false}
                          aria-current={it === sel ? "true" : undefined}
                        >
                          <span className={`todo-mark tone-${it.tone}`} aria-hidden="true" />
                          <span className="guard-who">
                            <strong>{it.patient.fullName}</strong>
                            <span className="todo-text">{it.text}</span>
                          </span>
                          <span className={`guard-chip tone-${it.tone}`}>{it.verb}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })
          ) : (
            <p className="empty-state guard-empty">
              No te queda nada pendiente. Lo nuevo aparece acá apenas se cargue.
            </p>
          )}
        </section>
        {sel ? (
          <GuardPanel
            it={sel}
            next={next}
            nextHref={next ? nextHref : null}
            today={today}
            canEdit={canEdit}
            canSign={canSign}
            // Igual que la maqueta (guardPanel): EG, peso, día de vida y nivel de cuidados o egreso.
            facts={[
              num(sel.patient.gaWeeks) === null
                ? "EG sin responder"
                : `EG ${fmtGa(sel.patient.gaWeeks, sel.patient.gaDays)}`,
              fmtWeight(sel.patient.birthWeight, "peso sin responder"),
              sel.patient.dayOfLife === null ? null : `día ${sel.patient.dayOfLife}`,
              sel.patient.active
                ? sectorName(sel.patient.sectorId)
                : sel.patient.dischargeDate
                  ? `egreso ${fmtDate(sel.patient.dischargeDate)}`
                  : null,
            ]
              .filter(Boolean)
              .join(", ")}
          />
        ) : (
          <section className="panel guard-panel guard-done">
            <div className="guard-body">
              <span className="guard-done-mark" aria-hidden="true">
                ✓
              </span>
              <h2 className="guard-title">Guardia al día</h2>
              <p className="panel-sub">No hay firmas, datos ni cronologías pendientes.</p>
            </div>
          </section>
        )}
      </div>

      <UnitMap sectors={u.sectors} active={u.active} totalBeds={u.totalBeds} canCreate={canCreate} />

      <details className="panel guard-activity">
        <summary className="panel-head">
          <div>
            <h2 className="panel-title">Actividad reciente</h2>
            <p className="panel-sub">Últimos registros de la bitácora</p>
          </div>
        </summary>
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
          {canAudit && (
            <Link className="btn btn-ghost btn-sm" href="/administracion?tab=auditoria">
              Ver toda la bitácora
            </Link>
          )}
        </div>
      </details>
    </>
  );
}

// Panel de acción (maqueta guardPanel): lo justo para resolver el pendiente, con la banda del bebé arriba.
async function GuardPanel({
  it,
  next,
  nextHref,
  today,
  canEdit,
  canSign,
  facts,
}: {
  it: GuardItem;
  next: GuardItem | undefined;
  nextHref: string | null;
  today: string;
  canEdit: boolean;
  canSign: boolean;
  facts: string;
}) {
  const p = it.patient;
  let body: React.ReactNode;

  if (it.kind === "adm" || it.kind === "epi") {
    const kind = it.kind === "adm" ? "admission" : "epicrisis";
    const doc = it.kind === "adm" ? "ingreso" : "epicrisis";
    // Los mismos controles que exige la firma en el servidor (validateDocument → signBlockers), con
    // nombre y en el orden de la maqueta (admissionSignChecks / epicrisisSignChecks).
    const checks = await signChecks(prisma, p.id, kind, today);
    const ready = checks.every((c) => c.ok);
    body = (
      <>
        <h2 className="guard-title">Firmar {doc}</h2>
        <p className="panel-sub">Los mismos controles que en la ficha. Si se cumplen, firmás desde acá.</p>
        <ul className="guard-checks">
          {checks.map((c) => (
            <li key={c.label} className={c.ok ? "is-ok" : "is-todo"}>
              <span className="guard-check" aria-hidden="true">
                {c.ok ? "✓" : "!"}
              </span>
              {c.label}
              <span className="sr-only">{c.ok ? ": cumplido" : `: falta. ${c.message}`}</span>
            </li>
          ))}
        </ul>
        {it.kind === "adm" && p.missingAdmission > 0 && (
          <p className="guard-note">
            Quedan {p.missingAdmission} {p.missingAdmission === 1 ? "dato núcleo" : "datos núcleo"} sin
            responder. No impiden firmar: quedan como «Sin responder», nunca como «No».
          </p>
        )}
        {!canSign && (
          <p className="guard-note">
            {canEdit
              ? "Tu rol puede cargar datos pero no firmar documentos."
              : "Tu rol consulta los pendientes: no carga datos ni firma documentos."}
          </p>
        )}
        <div className="guard-actions">
          {canSign && ready && (
            <GuardSign code={p.code} kind={kind} fullName={p.fullName} nextHref={nextHref} />
          )}
          <Link className={`btn ${canSign && ready ? "btn-secondary" : "btn-primary"}`} href={it.href}>
            {ready ? `Ver ${doc} completo` : "Abrir la ficha para prepararlo"}
          </Link>
        </div>
        <p className="guard-note">
          Al firmar, el documento queda validado. Para corregirlo después se crea una enmienda con su motivo.
        </p>
      </>
    );
  } else if (it.kind === "fill") {
    const [a] = await loadAdmissions(prisma, { code: p.code });
    const financiers = await financiersByKind(prisma);
    const versions = Object.fromEntries((a?.raw.sections ?? []).map((x) => [x.section, x.version]));
    const meta = (a?.raw.sections.find((x) => x.section === META_SECTION)?.data ?? {}) as MetaData;
    body = (
      <>
        <h2 className="guard-title">Completar ingreso</h2>
        <p className="panel-sub">
          Solo {p.missingAdmission === 1 ? "el dato que falta" : `los ${p.missingAdmission} datos que faltan`}
          . Se guarda en la ficha de {p.fullName.split(" ")[0]} apenas lo cargás; lo que dejes vacío queda
          «Sin responder».
        </p>
        {a && (
          <GuardFill
            key={p.code}
            code={p.code}
            base={a.record}
            versions={versions}
            meta={meta}
            financiers={financiers}
            canEdit={canEdit}
            nextHref={nextHref}
            nextName={next ? next.patient.fullName.split(" ")[0]! : null}
          />
        )}
      </>
    );
  } else {
    body = (
      <>
        <h2 className="guard-title">
          {it.kind === "resp" ? "Revisar cronología respiratoria" : "Revisar cronología"}
        </h2>
        <p className="panel-sub">{it.text}.</p>
        <p className="guard-note">
          {it.kind === "resp"
            ? "La cobertura respiratoria todavía no está confirmada. Registrá el último cambio de soporte o confirmá la cobertura para cerrarla."
            : "Corregí el registro en su cronología: los días, totales y resúmenes se recalculan solos."}
        </p>
        <div className="guard-actions">
          <Link className="btn btn-primary" href={it.href}>
            Abrir la cronología
          </Link>
        </div>
      </>
    );
  }

  return (
    <section className="panel guard-panel" aria-label={`Resolver: ${it.text} de ${p.fullName}`}>
      <div className="guard-band">
        <div className="guard-band-id">
          <h2>{p.fullName}</h2>
          <p>{facts}</p>
        </div>
        <Link className="btn btn-sm guard-band-btn" href={it.href}>
          Abrir ficha
        </Link>
      </div>
      <div className="guard-body">{body}</div>
      <div className="guard-foot">
        {next && nextHref ? (
          <>
            <span>
              Siguiente: <strong>{next.patient.fullName}</strong>,{" "}
              {next.text.charAt(0).toLowerCase() + next.text.slice(1)}
            </span>
            <Link className="btn btn-ghost btn-sm" href={nextHref} scroll={false}>
              Saltar
            </Link>
          </>
        ) : (
          <span>Es el último pendiente de tu guardia.</span>
        )}
      </div>
    </section>
  );
}
