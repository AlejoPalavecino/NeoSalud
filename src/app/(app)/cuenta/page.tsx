import Link from "next/link";
import { ROLE_LABELS } from "@/server/access";
import { auth, requireUser } from "@/server/auth";
import { recentSecurityEvents } from "@/server/auth/account";
import { describeUserAgent, fmtDateTime } from "@/components/ui/datetime";
import { revokeOtherSessionsAction, revokeSessionAction } from "./actions";

export const metadata = { title: "Mi cuenta · NeoSalud" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ clave?: string }> }) {
  const s = await requireUser();
  const { clave } = await searchParams;
  const [sessions, events] = await Promise.all([
    auth.listSessions(s.user.id),
    recentSecurityEvents(s.user.id),
  ]);
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="page-title">Mi cuenta</h1>
        <p className="page-desc">
          {s.user.fullName} · {ROLE_LABELS[s.user.role]}
          {s.user.license && <span className="mono"> · {s.user.license}</span>}
        </p>
      </div>

      {clave === "ok" && (
        <p className="alert alert-ok" role="status">
          Contraseña cambiada. Se cerraron tus otras sesiones.
        </p>
      )}
      <div className="panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Contraseña</h2>
            <p className="text-sm text-muted">Al cambiarla se cierran tus otras sesiones.</p>
          </div>
          <Link href="/ingresar/cambiar-clave" className="btn btn-secondary">
            Cambiar contraseña
          </Link>
        </div>
      </div>

      <div className="panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Sesiones abiertas</h2>
            <p className="text-sm text-muted">Si ves una que no reconocés, cerrala y cambiá la contraseña.</p>
          </div>
          {sessions.length > 1 && (
            <form action={revokeOtherSessionsAction}>
              <button type="submit" className="btn btn-secondary">
                Cerrar todas las demás
              </button>
            </form>
          )}
        </div>
        <ul className="mt-4 divide-y divide-border">
          {sessions.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="text-sm">
                <p className="font-semibold text-navy">
                  {describeUserAgent(x.userAgent)}
                  {x.id === s.id && <span className="badge ml-2">Esta sesión</span>}
                </p>
                <p className="text-muted">
                  Inicio {fmtDateTime(x.createdAt)} · última actividad {fmtDateTime(x.lastSeenAt)}
                  {x.ip && <span className="mono"> · {x.ip}</span>}
                </p>
              </div>
              {x.id !== s.id && (
                <form action={revokeSessionAction}>
                  <input type="hidden" name="sessionId" value={x.id} />
                  <button type="submit" className="btn btn-danger">
                    Cerrar sesión
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="panel p-6">
        <h2 className="text-lg font-semibold">Actividad de seguridad reciente</h2>
        {events.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Sin registros.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-sm">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{e.label}</span>
                <span className="text-muted">
                  {fmtDateTime(e.at)}
                  {e.ip && <span className="mono"> · {e.ip}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
