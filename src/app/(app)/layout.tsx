import { ShellFrame, type EnvInfo } from "@/components/shell/shell-frame";
import { NAV_GROUPS } from "@/components/shell/nav";
import { permissionsFor, ROLE_LABELS } from "@/server/access";
import { requireUser } from "@/server/auth";
import { env } from "@/server/env";

function initials(fullName: string) {
  const words = fullName
    .replace(/\(.*?\)/g, "")
    .replace(/^(Dra?\.|Lic\.)\s*/i, "")
    .trim()
    .split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase();
}

function envInfo(): EnvInfo {
  switch (env().NEOSALUD_ENV) {
    case "dev":
      return { title: "Entorno local", detail: "Datos ficticios · Sin IA" };
    case "test":
      return { title: "Entorno de pruebas", detail: "Datos ficticios · Sin IA" };
    case "preprod":
      return { title: "Preproducción", detail: "Datos ficticios · Sin IA" };
    default:
      return null;
  }
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireUser();
  const perms = await permissionsFor(s.user.role);
  const groups = NAV_GROUPS.map((g) => ({
    label: g.label,
    items: g.items.filter((it) => perms.has(it.permission)),
  })).filter((g) => g.items.length > 0);
  return (
    <ShellFrame
      groups={groups}
      env={envInfo()}
      user={{
        fullName: s.user.fullName,
        roleLabel: ROLE_LABELS[s.user.role],
        initials: initials(s.user.fullName),
        license: s.user.license,
      }}
    >
      {children}
    </ShellFrame>
  );
}
