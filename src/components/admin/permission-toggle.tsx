"use client";

import { permissionAction } from "@/app/(app)/administracion/actions";

// Casilla de permiso: guarda al cambiar (maqueta «Roles y permisos»).
export function PermissionToggle({
  role,
  permission,
  granted,
  locked,
  label,
}: {
  role: string;
  permission: string;
  granted: boolean;
  locked: boolean;
  label: string;
}) {
  return (
    <form action={permissionAction}>
      <input type="hidden" name="role" value={role} />
      <input type="hidden" name="permission" value={permission} />
      <label className="perm-check">
        <input
          type="checkbox"
          name="granted"
          defaultChecked={granted}
          disabled={locked}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
        />
        <span className="sr-only">{label}</span>
        {locked && <span className="field-hint">fijo</span>}
      </label>
    </form>
  );
}
