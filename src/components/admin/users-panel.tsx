"use client";

import { useActionState, useState } from "react";
import { saveUserAction, userCommandAction, type AdminState } from "@/app/(app)/administracion/actions";
import { Select } from "@/components/ui/select";

export type AdminUser = {
  id: string;
  username: string;
  fullName: string;
  role: string;
  roleLabel: string;
  license: string | null;
  active: boolean;
  hasTotp: boolean;
  lastLogin: string | null;
};

function Notice({ state }: { state: AdminState }) {
  if (!state) return null;
  return (
    <div className="mb-4 flex flex-col gap-2">
      {state.error && (
        <p className="alert alert-danger" role="alert">
          {state.error}
        </p>
      )}
      {state.message && (
        <p className="alert alert-ok" role="status">
          {state.message}
        </p>
      )}
      {state.temporaryPassword && (
        <div className="alert alert-warn" role="status">
          Contraseña temporal de <strong className="mono">{state.forUser}</strong>:{" "}
          <strong className="mono text-lg">{state.temporaryPassword}</strong>
          <br />
          Entregala en persona. Se muestra una sola vez; al ingresar tendrá que cambiarla y configurar el 2FA.
        </div>
      )}
    </div>
  );
}

function UserModal({
  user,
  roles,
  onClose,
  action,
  pending,
}: {
  user: AdminUser | null;
  roles: { id: string; label: string; info: string }[];
  onClose: () => void;
  action: (f: FormData) => void;
  pending: boolean;
}) {
  const [role, setRole] = useState(user?.role ?? "STAFF_NEONATOLOGIST");
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="user-modal-title">
        <form
          action={(f) => {
            action(f);
            onClose();
          }}
        >
          <div className="modal-head">
            <h2 id="user-modal-title">{user ? `Editar usuario · ${user.fullName}` : "Nuevo usuario"}</h2>
            <button className="icon-btn" type="button" aria-label="Cerrar ventana" onClick={onClose}>
              ✕
            </button>
          </div>
          <div className="modal-body">
            <input type="hidden" name="id" value={user?.id ?? ""} />
            <div className="form-grid">
              <div className="field">
                <label htmlFor="us-name">
                  Nombre y apellido <span className="req">*</span>
                </label>
                <input
                  className="input"
                  id="us-name"
                  name="fullName"
                  defaultValue={user?.fullName}
                  placeholder="Ej. Dr. Martín López"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="us-user">
                  Usuario para ingresar <span className="req">*</span>
                </label>
                <input
                  className="input mono"
                  id="us-user"
                  name="username"
                  defaultValue={user?.username}
                  disabled={Boolean(user)}
                  placeholder="Ej. mlopez"
                  autoCapitalize="none"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="us-mat">Matrícula</label>
                <input
                  className="input mono"
                  id="us-mat"
                  name="license"
                  defaultValue={user?.license ?? ""}
                  placeholder="Ej. MN 123.456"
                />
              </div>
              <div className="field">
                <label htmlFor="us-role">
                  Rol <span className="req">*</span>
                </label>
                <Select
                  className="select"
                  id="us-role"
                  name="role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <p className="field-hint mt-2">{roles.find((r) => r.id === role)?.info}</p>
          </div>
          <div className="modal-foot">
            <button className="btn btn-secondary" type="button" onClick={onClose}>
              Cancelar
            </button>
            <button className="btn btn-primary" type="submit" disabled={pending}>
              {user ? "Guardar cambios" : "Dar de alta"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Usuarios del servicio (maqueta viewAdmin, pestaña «Usuarios»).
export function UsersPanel({
  users,
  me,
  roles,
}: {
  users: AdminUser[];
  me: string;
  roles: { id: string; label: string; info: string }[];
}) {
  const [saveState, save, saving] = useActionState(saveUserAction, undefined);
  const [cmdState, command, running] = useActionState(userCommandAction, undefined);
  const [editing, setEditing] = useState<AdminUser | null | undefined>(undefined);
  const [lastShown, setLastShown] = useState<"save" | "cmd">("save");
  const state = lastShown === "save" ? saveState : cmdState;
  const cmd = (u: AdminUser, c: string, label: string, confirmText?: string) => (
    <form
      action={(f) => {
        if (confirmText && !window.confirm(confirmText)) return;
        setLastShown("cmd");
        command(f);
      }}
    >
      <input type="hidden" name="id" value={u.id} />
      <input type="hidden" name="cmd" value={c} />
      <button className="btn btn-ghost btn-sm" type="submit" disabled={running}>
        {label}
      </button>
    </form>
  );
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Usuarios del servicio</h2>
          <p className="panel-sub">
            {users.filter((u) => u.active).length} activos de {users.length}
          </p>
        </div>
        <button className="btn btn-primary btn-sm" type="button" onClick={() => setEditing(null)}>
          Nuevo usuario
        </button>
      </div>
      <div className="panel-body tight">
        <Notice state={state} />
        <div className="table-wrap">
          <table className="clinical-table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Matrícula</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.active ? "" : "is-inactive"}>
                  <td>
                    <strong>{u.fullName}</strong>
                    {u.id === me && <span className="status-pill status-hosp ml-2">sesión actual</span>}
                    <div className="field-hint">
                      <span className="mono">{u.username}</span>
                      {u.hasTotp ? "" : " · 2FA sin configurar"}
                      {u.lastLogin ? ` · último ingreso ${u.lastLogin}` : ""}
                    </div>
                  </td>
                  <td className="mono">{u.license || "—"}</td>
                  <td>{u.roleLabel}</td>
                  <td>
                    {u.active ? (
                      <span className="status-pill status-ok">Activo</span>
                    ) : (
                      <span className="status-pill status-na">Inactivo</span>
                    )}
                  </td>
                  <td className="tl-actions">
                    <div className="flex flex-wrap justify-end gap-1">
                      <button className="btn btn-ghost btn-sm" type="button" onClick={() => setEditing(u)}>
                        Editar
                      </button>
                      {u.id !== me && (
                        <>
                          {cmd(
                            u,
                            "password",
                            "Nueva contraseña",
                            `¿Generar una contraseña temporal para ${u.fullName}? Se cerrarán sus sesiones.`,
                          )}
                          {u.hasTotp &&
                            cmd(
                              u,
                              "totp",
                              "Reiniciar 2FA",
                              `¿Reiniciar el 2FA de ${u.fullName}? Tendrá que configurarlo de nuevo.`,
                            )}
                          {cmd(
                            u,
                            u.active ? "deactivate" : "reactivate",
                            u.active ? "Desactivar" : "Reactivar",
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {editing !== undefined && (
        <UserModal
          user={editing}
          roles={roles}
          onClose={() => setEditing(undefined)}
          action={(f) => {
            setLastShown("save");
            save(f);
          }}
          pending={saving}
        />
      )}
    </section>
  );
}
