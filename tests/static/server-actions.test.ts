import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Toda Server Action exportada debe verificar la sesión y el permiso antes de hacer nada
// (docs/10 §5). Solo las acciones del propio ingreso están exentas: se usan antes de tener sesión
// completa y verifican la sesión parcial por su cuenta.
const GUARDS = ["requirePermission(", "requireUser("];
const EXEMPT = new Set([
  "src/app/(auth)/ingresar/actions.ts:loginAction",
  "src/app/(auth)/ingresar/actions.ts:verifyCodeAction",
  "src/app/(auth)/ingresar/actions.ts:confirmEnrollmentAction",
  "src/app/(auth)/ingresar/actions.ts:finishEnrollmentAction",
  "src/app/(auth)/ingresar/actions.ts:changePasswordAction",
  "src/app/(auth)/ingresar/actions.ts:logoutAction",
]);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    // Barras normales también en Windows, para que coincida con la lista de exentas.
    const p = join(dir, name).replace(/\\/g, "/");
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(name) ? [p] : [];
  });
}

function exportedActions(source: string): { name: string; body: string }[] {
  const out: { name: string; body: string }[] = [];
  const re = /export\s+async\s+function\s+(\w+)\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    const start = source.indexOf("{", source.indexOf(")", m.index));
    let depth = 0;
    let i = start;
    for (; i < source.length; i++) {
      if (source[i] === "{") depth++;
      else if (source[i] === "}" && --depth === 0) break;
    }
    out.push({ name: m[1]!, body: source.slice(start, i) });
  }
  return out;
}

describe("Server Actions", () => {
  const actionFiles = files("src").filter((f) => /^\s*["']use server["']/.test(readFileSync(f, "utf8")));

  it("existen archivos de acciones para revisar", () => {
    expect(actionFiles.length).toBeGreaterThan(0);
  });

  it("cada acción exportada verifica sesión y permiso", () => {
    const missing: string[] = [];
    for (const f of actionFiles) {
      for (const a of exportedActions(readFileSync(f, "utf8"))) {
        const id = `${f}:${a.name}`;
        if (EXEMPT.has(id)) continue;
        if (!GUARDS.some((g) => a.body.includes(g))) missing.push(id);
      }
    }
    expect(missing, `Acciones sin requirePermission/requireUser:\n${missing.join("\n")}`).toEqual([]);
  });
});

describe("Rutas de la API", () => {
  // Las de salud no exponen datos: las usan Docker, el despliegue y el monitoreo sin sesión.
  const PUBLIC = ["src/app/api/health/route.ts", "src/app/api/health/base/route.ts"];
  const SESSION = [
    "currentSession(",
    "handleDocumentDownload(",
    "handleSummaryDownload(",
    "handleIndicationsDownload(",
  ];

  it("cada ruta verifica la sesión, salvo las de salud", () => {
    const routes = files("src/app/api").filter((f) => f.endsWith("/route.ts"));
    expect(routes.length).toBeGreaterThan(PUBLIC.length);
    const open = routes.filter((f) => !SESSION.some((g) => readFileSync(f, "utf8").includes(g)));
    expect(open.sort()).toEqual([...PUBLIC].sort());
  });
});
