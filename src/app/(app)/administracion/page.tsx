import Link from "next/link";
import { PermissionToggle } from "@/components/admin/permission-toggle";
import { UsersPanel } from "@/components/admin/users-panel";
import { fmtDateTime } from "@/components/ui/datetime";
import {
  LOCKED,
  PERMISSIONS,
  permissionsFor,
  requirePagePermission,
  Role,
  ROLE_LABELS,
  type Permission,
} from "@/server/access";
import { ACTION_GROUPS, auditPage } from "@/server/admin/audit-log";
import { prisma } from "@/server/db/client";
import { Select } from "@/components/ui/select";

export const metadata = { title: "Administración · NeoSalud" };

// Para qué sirve cada rol (maqueta data.js ROLE_INFO).
const ROLE_INFO: Record<Role, string> = {
  HEAD_OF_SERVICE: "Conduce el servicio: carga, firma y administra usuarios y permisos.",
  STAFF_NEONATOLOGIST: "Atiende y documenta la internación completa; firma ingresos y epicrisis.",
  ON_CALL_PHYSICIAN: "Ingresa y evoluciona pacientes en la guardia; firma, sin exportar la base completa.",
  RESIDENT: "Carga ingresos y evoluciones; las firma un médico de planta o de guardia.",
  NURSING: "Ingresa pacientes y registra soporte, accesos, transfusiones y controles; no firma.",
  MANAGEMENT: "Consulta historias, tableros y estadísticas sin modificar nada.",
  IT_ADMIN: "Administra usuarios y revisa la auditoría; no accede a datos clínicos.",
};
const ROLE_ORDER: Role[] = [
  Role.HEAD_OF_SERVICE,
  Role.STAFF_NEONATOLOGIST,
  Role.ON_CALL_PHYSICIAN,
  Role.RESIDENT,
  Role.NURSING,
  Role.MANAGEMENT,
  Role.IT_ADMIN,
];

type Search = {
  tab?: string;
  usuario?: string;
  grupo?: string;
  registro?: string;
  desde?: string;
  hasta?: string;
  pagina?: string;
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requirePagePermission("manageUsers");
  const sp = await searchParams;
  const tab = sp.tab === "roles" || sp.tab === "auditoria" ? sp.tab : "usuarios";
  const canAudit = (await permissionsFor(session.user.role)).has("viewAudit");
  const tabs: [string, string][] = [
    ["usuarios", "Usuarios"],
    ["roles", "Roles y permisos"],
    ...(canAudit ? ([["auditoria", "Auditoría"]] as [string, string][]) : []),
  ];

  let body: React.ReactNode = null;
  if (tab === "usuarios") {
    const users = await prisma.user.findMany({ orderBy: [{ active: "desc" }, { fullName: "asc" }] });
    const last = await prisma.session.groupBy({ by: ["userId"], _max: { lastSeenAt: true } });
    const lastOf = new Map(last.map((l) => [l.userId, l._max.lastSeenAt]));
    body = (
      <UsersPanel
        me={session.user.id}
        roles={ROLE_ORDER.map((r) => ({ id: r, label: ROLE_LABELS[r], info: ROLE_INFO[r] }))}
        users={users.map((u) => ({
          id: u.id,
          username: u.username,
          fullName: u.fullName,
          role: u.role,
          roleLabel: ROLE_LABELS[u.role],
          license: u.license,
          active: u.active,
          hasTotp: Boolean(u.totpSecretEnc),
          lastLogin: lastOf.get(u.id) ? fmtDateTime(lastOf.get(u.id)!) : null,
        }))}
      />
    );
  } else if (tab === "roles") {
    const counts = await prisma.user.groupBy({ by: ["role"], where: { active: true }, _count: true });
    const perms: (readonly [Role, Set<Permission>])[] = await Promise.all(
      ROLE_ORDER.map(async (r) => [r, await permissionsFor(r)] as const),
    );
    const keys = Object.keys(PERMISSIONS) as Permission[];
    body = (
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Roles y permisos</h2>
            <p className="panel-sub">
              Cada cambio se aplica de inmediato a todos los usuarios del rol y queda en auditoría
            </p>
          </div>
        </div>
        <div className="panel-body tight">
          <div className="table-wrap">
            <table className="clinical-table perm-table">
              <thead>
                <tr>
                  <th>Rol</th>
                  {keys.map((k) => (
                    <th key={k}>{PERMISSIONS[k]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {perms.map(([r, set]) => (
                  <tr key={r}>
                    <th scope="row">
                      <strong>{ROLE_LABELS[r]}</strong>
                      <span className="field-hint">
                        {counts.find((c) => c.role === r)?._count ?? 0} usuario(s) activo(s)
                      </span>
                    </th>
                    {keys.map((k) => (
                      <td key={k}>
                        <PermissionToggle
                          role={r}
                          permission={k}
                          granted={set.has(k)}
                          locked={LOCKED[r]?.[k] !== undefined}
                          label={`${ROLE_LABELS[r]}: ${PERMISSIONS[k]}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  } else {
    const users = await prisma.user.findMany({
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
    });
    const a = await auditPage(prisma, {
      userId: sp.usuario || undefined,
      group: sp.grupo || undefined,
      entityId: sp.registro || undefined,
      from: sp.desde || undefined,
      to: sp.hasta || undefined,
      page: Number(sp.pagina) || 1,
    });
    const pageHref = (n: number) => {
      const q = new URLSearchParams({ ...sp, tab: "auditoria", pagina: String(n) } as Record<string, string>);
      return `/administracion?${q.toString()}`;
    };
    body = (
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Bitácora de auditoría ({a.total} registros)</h2>
            <p className="panel-sub">
              Cada alta, cambio clínico, firma, importación o cambio de permisos queda registrado
            </p>
          </div>
        </div>
        <div className="panel-body">
          <form className="form-grid mb-4" method="get">
            <input type="hidden" name="tab" value="auditoria" />
            <div className="field">
              <label htmlFor="au-user">Usuario</label>
              <Select className="select" id="au-user" name="usuario" defaultValue={sp.usuario ?? ""}>
                <option value="">Todos</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </Select>
            </div>
            <div className="field">
              <label htmlFor="au-group">Tipo de acción</label>
              <Select className="select" id="au-group" name="grupo" defaultValue={sp.grupo ?? ""}>
                <option value="">Todas</option>
                {ACTION_GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="field">
              <label htmlFor="au-reg">Registro (ID de paciente)</label>
              <input
                className="input mono"
                id="au-reg"
                name="registro"
                defaultValue={sp.registro ?? ""}
                placeholder="NEO-2026-…"
              />
            </div>
            <div className="field">
              <label htmlFor="au-from">Desde</label>
              <input className="input" id="au-from" name="desde" type="date" defaultValue={sp.desde ?? ""} />
            </div>
            <div className="field">
              <label htmlFor="au-to">Hasta</label>
              <input className="input" id="au-to" name="hasta" type="date" defaultValue={sp.hasta ?? ""} />
            </div>
            <div className="form-actions">
              <button className="btn btn-primary" type="submit">
                Filtrar
              </button>
            </div>
          </form>
          <div className="table-wrap">
            <table className="clinical-table">
              <thead>
                <tr>
                  <th>Fecha y hora</th>
                  <th>Usuario y rol</th>
                  <th>Acción</th>
                  <th>Registro</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {a.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="mono" style={{ whiteSpace: "nowrap" }}>
                      {fmtDateTime(r.at)}
                    </td>
                    <td>
                      <strong>{r.user}</strong>
                      <div className="field-hint">{r.role ? ROLE_LABELS[r.role] : "—"}</div>
                    </td>
                    <td>{r.action}</td>
                    <td className="mono">{r.entityId ?? "—"}</td>
                    <td className="text-sm">
                      {r.diff ? (
                        <code className="break-all">{JSON.stringify(r.diff).slice(0, 220)}</code>
                      ) : (
                        "—"
                      )}
                      {r.ip && <div className="field-hint">IP {r.ip}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {a.pages > 1 && (
            <p className="mt-3 flex items-center gap-3 text-sm">
              {a.page > 1 && <Link href={pageHref(a.page - 1)}>← Anteriores</Link>}
              <span>
                Página {a.page} de {a.pages}
              </span>
              {a.page < a.pages && <Link href={pageHref(a.page + 1)}>Siguientes →</Link>}
            </p>
          )}
        </div>
      </section>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Administración</h1>
          <p className="page-desc">
            Usuarios del servicio, qué puede hacer cada rol y registro de todo lo que se hizo.
          </p>
        </div>
      </div>
      <div className="seg admin-seg" role="tablist" aria-label="Secciones de administración">
        {tabs.map(([id, l]) => (
          <Link
            key={id}
            className={`seg-btn${tab === id ? " is-on" : ""}`}
            href={`/administracion?tab=${id}`}
            role="tab"
            aria-selected={tab === id}
          >
            {l}
          </Link>
        ))}
      </div>
      {body}
    </>
  );
}
