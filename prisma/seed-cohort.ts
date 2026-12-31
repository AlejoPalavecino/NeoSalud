// Carga la cohorte ficticia de la maqueta (prisma/demo-cohort.json) en la base de desarrollo o demo.
// Idempotente: si una internación ya existe por código, no la toca. Nunca en producción.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { FieldValue } from "../src/clinical-schema";
import { PLACEHOLDER } from "../src/clinical-engine/drafts";
import { generateAdmissionDraft, generateEpicrisisDraft } from "../src/clinical-engine/drafts";
import type { PrismaClient } from "../src/generated/prisma/client";
import { writeAudit } from "../src/server/audit/audit";
import { dateAt, syncPromoted } from "../src/server/clinical/census";
import { SERIES_SECTION } from "../src/server/clinical/events";
import { loadAdmission, META_SECTION } from "../src/server/clinical/record";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Cohort = {
  levels: { id: string; name: string; description: string; rank: number }[];
  cohort: any[];
  receptions?: any[];
};

// Firmantes de la maqueta → usuarios demo.
const SIGNERS: Record<string, string> = {
  "Dra. Carolina Méndez": "jefatura",
  "Dra. Elena Torres": "planta",
  "Dr. Lucas Benítez": "guardia",
};

const parseDateTime = (s: string | null) =>
  s ? new Date(s.replace(" ", "T") + (s.length > 10 ? ":00Z" : "T12:00:00Z")) : null;
const dateOf = (s: unknown) =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : null;

export async function seedCohort(prisma: PrismaClient, asOf = "2026-11-22") {
  const {
    levels,
    cohort,
    receptions = [],
  } = JSON.parse(readFileSync("prisma/demo-cohort.json", "utf8")) as Cohort;
  // Niveles de cuidado (la migración ya los crea; acá solo se asegura que existan).
  for (const [i, s] of levels.entries())
    await prisma.sector.upsert({
      where: { id: s.id },
      update: {},
      create: { ...s, sortOrder: i },
    });
  // Incidencia local de sepsis precoz de la maqueta (0,5 / 1.000, «A confirmar» con el servicio).
  await prisma.institutionSettings.updateMany({
    where: { id: 1, eosIncidence: null },
    data: { eosIncidence: 0.5 },
  });

  const users = await prisma.user.findMany({ select: { id: true, username: true } });
  const userId = (username: string) => users.find((u) => u.username === username)?.id ?? null;
  let created = 0;

  for (const c of cohort) {
    if (await prisma.admission.findUnique({ where: { code: c.code } })) continue;
    await prisma.$transaction(async (tx) => {
      const values: Record<string, FieldValue> = Object.assign({}, ...Object.values(c.sections));
      const patient = await tx.patient.create({ data: { fullName: c.fullName } });
      const admission = await tx.admission.create({
        data: {
          code: c.code,
          patientId: patient.id,
          status: c.status,
          sectorId: c.sector,
          dischargeDate: dateOf(c.dischargeDate),
          isolationActive: Boolean(c.isolation),
          isolationTypes: c.isolation?.types ?? [],
          isolationReason: c.isolation?.reason ?? null,
          isolationSince: dateOf(c.isolation?.since),
        },
      });
      for (const [section, data] of Object.entries(c.sections))
        await tx.recordSection.create({ data: { admissionId: admission.id, section, data: data as object } });
      await tx.recordSection.create({
        data: { admissionId: admission.id, section: META_SECTION, data: c.meta },
      });
      // Tablas seriadas de demostración (maqueta seedSeries), sin celdas vacías.
      const series = Object.fromEntries(
        Object.entries((c.series ?? {}) as Record<string, Record<string, Record<string, unknown>>>)
          .map(([which, table]) => [
            which,
            Object.fromEntries(
              Object.entries(table ?? {})
                .map(([row, cells]) => [
                  row,
                  Object.fromEntries(Object.entries(cells).filter(([, v]) => v !== "" && v !== null)),
                ])
                .filter(([, cells]) => Object.keys(cells as object).length),
            ),
          ])
          .filter(([, table]) => Object.keys(table as object).length),
      );
      if (Object.keys(series).length)
        await tx.recordSection.create({
          data: { admissionId: admission.id, section: SERIES_SECTION, data: series },
        });
      for (const e of c.events)
        await tx.clinicalEvent.create({
          data: {
            admissionId: admission.id,
            kind: e.kind,
            data: e.data,
            occurredOn: dateOf(e.data.date ?? e.data.insertDate),
          },
        });
      // Recorrido por niveles: cada período termina donde empieza el siguiente (o al egreso). Un
      // segundo de diferencia por orden conserva la secuencia si dos cambios caen el mismo día.
      const hist = c.levelHistory as { date: string; level: string; reason: string | null }[];
      const at = (i: number) => new Date(dateAt(hist[i]!.date).getTime() + i * 1000);
      for (const [i, h] of hist.entries())
        await tx.sectorStay.create({
          data: {
            admissionId: admission.id,
            sectorId: h.level,
            reason: h.reason,
            startAt: at(i),
            endAt: i + 1 < hist.length ? at(i + 1) : c.dischargeDate ? dateAt(c.dischargeDate) : null,
          },
        });
      await syncPromoted(tx, admission.id, values);

      // Borradores y firmados de la maqueta. Si la maqueta marcaba firmado sin texto, se genera con el
      // motor y los marcadores se completan con una leyenda de demostración (sin afirmar hallazgos).
      const loaded = (await loadAdmission(tx, admission.id))!;
      for (const kind of ["admission", "epicrisis"] as const) {
        const d = c.documents[kind];
        if (!d) continue;
        let body: string = d.body;
        if (!body)
          body = (
            kind === "admission"
              ? generateAdmissionDraft(loaded.record, {
                  templates: [],
                  institution: { kaiserVersion: "2024", eosIncidence: 0.5 },
                })
              : generateEpicrisisDraft(loaded.record, asOf)
          ).replaceAll(PLACEHOLDER, "[completado en la demostración]");
        const validated = d.validated && !body.includes(PLACEHOLDER);
        await tx.clinicalDocument.create({
          data: {
            admissionId: admission.id,
            kind,
            status: validated ? "validated" : "draft",
            body,
            snapshot: d.snapshot ?? undefined,
            validatedById: validated ? userId(SIGNERS[d.validatedBy] ?? "jefatura") : null,
            validatedAt: validated ? parseDateTime(d.validatedAt) : null,
            contentSha256: validated ? createHash("sha256").update(body).digest("hex") : null,
          },
        });
      }
      await writeAudit(tx, { action: "admission.seed_demo", entity: "admission", entityId: c.code });
    });
    created++;
  }
  // El correlativo sigue después del último código cargado.
  const year = 2026;
  const max = Math.max(0, ...cohort.map((c) => Number(String(c.code).slice(-6))));
  await prisma.$executeRaw`INSERT INTO "admission_counters" ("year", "last") VALUES (${year}, ${max})
    ON CONFLICT ("year") DO UPDATE SET "last" = GREATEST("admission_counters"."last", ${max})`;

  // Libro de recepciones de la maqueta (ficticio). Las internadas quedan vinculadas por código; como en
  // la maqueta, la vinculación de la demo no bloquea campos en la ficha (eso lo hace «Internar»).
  for (const r of receptions) {
    if (await prisma.reception.findUnique({ where: { code: r.code } })) continue;
    const linked = r.admissionCode
      ? await prisma.admission.findUnique({ where: { code: r.admissionCode }, select: { id: true } })
      : null;
    await prisma.reception.create({
      data: {
        code: r.code,
        birthDate: dateOf(r.birthDate)!,
        birthTime: r.birthTime,
        data: r.values,
        destination: r.destination,
        levelId: r.levelId,
        receivedBy: r.receivedBy,
        source: r.source,
        status28: r.status28,
        deathDate: dateOf(r.deathDate),
        admissionId: linked?.id ?? null,
        createdById: userId("guardia"),
      },
    });
  }
  const maxRec = Math.max(0, ...receptions.map((r) => Number(String(r.code).slice(-4))));
  await prisma.$executeRaw`INSERT INTO "reception_counters" ("year", "last") VALUES (${year}, ${maxRec})
    ON CONFLICT ("year") DO UPDATE SET "last" = GREATEST("reception_counters"."last", ${maxRec})`;
  return { created, total: cohort.length, receptions: receptions.length };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
