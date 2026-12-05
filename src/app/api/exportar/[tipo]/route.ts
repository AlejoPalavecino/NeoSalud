import type { Permission } from "@/server/access/matrix";
import { ROLE_LABELS } from "@/server/access/matrix";
import { hasPermission } from "@/server/access";
import { writeAudit } from "@/server/audit/audit";
import { currentClient, currentSession } from "@/server/auth";
import { todayAR } from "@/server/clinical/today";
import { prisma } from "@/server/db/client";
import { downloadHeaders, toCsv } from "@/server/exports/csv";
import {
  exportDataset,
  fullJson,
  masterCells,
  masterHeader,
  pseudoCells,
  pseudoHeader,
} from "@/server/exports/dataset";
import { DICTIONARY_VERSION, dictionaryRows } from "@/server/exports/dictionary";
import { masterWorkbook } from "@/server/exports/excel";

// Descargas de Exportación (maqueta viewExportacion). Lo identificado exige «exportFull»; el CSV
// pseudonimizado y el diccionario, exportación sin identificación. Cada descarga queda en auditoría
// con el tipo, si es identificada y la cantidad de registros.

export const dynamic = "force-dynamic";

const KINDS = {
  excel: { identified: true },
  "base-csv": { identified: true },
  json: { identified: true },
  "seudonimizado-csv": { identified: false },
  "diccionario-csv": { identified: false },
  "diccionario-json": { identified: false },
} as const;
type Kind = keyof typeof KINDS;

export async function GET(_req: Request, { params }: { params: Promise<{ tipo: string }> }) {
  const session = await currentSession();
  if (!session?.mfaVerified || session.user.mustChangePassword)
    return new Response("No autorizado", { status: 401 });
  const { tipo } = await params;
  if (!(tipo in KINDS)) return new Response("No encontrado", { status: 404 });
  const kind = tipo as Kind;
  const identified = KINDS[kind].identified;
  const allowed: Permission[] = identified ? ["exportFull"] : ["exportFull", "exportPseudonymized"];
  let ok = false;
  for (const p of allowed) ok ||= await hasPermission(session, p);
  if (!ok) return new Response("Tu rol no tiene permiso para esta exportación", { status: 403 });

  const today = todayAR();
  const exportedBy = `${session.user.fullName} (${ROLE_LABELS[session.user.role]})`;
  let body: string | Buffer;
  let filename: string;
  let type: string;
  let rows: number;
  if (kind === "diccionario-csv" || kind === "diccionario-json") {
    const dict = dictionaryRows();
    rows = dict.length;
    if (kind === "diccionario-csv") {
      body = toCsv(
        ["variable", "etiqueta", "modulo", "tipo", "valores_o_regla", "estado"],
        dict.map((d) => [d.key, d.label, d.module, d.type, d.domain, d.status]),
        ";",
      );
      filename = `diccionario_datos_${DICTIONARY_VERSION}.csv`;
      type = "text/csv; charset=utf-8";
    } else {
      body = JSON.stringify({ version: DICTIONARY_VERSION, variables: dict }, null, 2);
      filename = `diccionario_datos_${DICTIONARY_VERSION}.json`;
      type = "application/json; charset=utf-8";
    }
  } else {
    const d = await exportDataset(prisma, today);
    rows = d.master.length;
    if (kind === "excel") {
      body = await masterWorkbook(d, exportedBy);
      filename = `neosalud_excel_maestro_${today}.xlsx`;
      type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    } else if (kind === "base-csv") {
      body = toCsv(masterHeader(d), masterCells(d));
      filename = `neosalud_base_maestra_${today}.csv`;
      type = "text/csv; charset=utf-8";
    } else if (kind === "seudonimizado-csv") {
      body = toCsv(pseudoHeader(d), pseudoCells(d));
      filename = `neosalud_seudonimizado_${today}.csv`;
      type = "text/csv; charset=utf-8";
    } else {
      body = JSON.stringify(fullJson(d, exportedBy), null, 2);
      filename = `neosalud_completo_${today}.json`;
      type = "application/json; charset=utf-8";
    }
  }

  const client = await currentClient();
  await prisma.$transaction((tx) =>
    writeAudit(tx, {
      userId: session.user.id,
      role: session.user.role,
      action: `export.${kind}`,
      entity: "export",
      entityId: kind,
      ip: client.ip,
      diff: { identified, rows },
    }),
  );
  return new Response(typeof body === "string" ? body : new Uint8Array(body), {
    headers: downloadHeaders(filename, type),
  });
}
