// Seed de desarrollo y demostración: un usuario ficticio por rol (docs/01 §4).
// Bloqueado en producción (ADR-003: arranque 100 % limpio).
import "dotenv/config";
import { createPrisma } from "../src/server/db/client";
import { writeAudit } from "../src/server/audit/audit";
import { encrypt } from "../src/server/security/crypto";
import { hashPassword } from "../src/server/security/password";
import { DEMO_PASSWORD, DEMO_TOTP_SECRET, DEMO_USERS } from "./demo-users";
import { seedCohort } from "./seed-cohort";
import { seedConfig } from "./seed-config";

async function main() {
  const envName = process.env.NEOSALUD_ENV ?? "dev";
  if (envName === "prod") {
    console.error("Seed demo bloqueado: NEOSALUD_ENV=prod. Producción arranca sin datos de demostración.");
    process.exit(1);
  }
  const key = process.env.NEOSALUD_SECRET_KEY;
  if (!key) throw new Error("Falta NEOSALUD_SECRET_KEY");

  const prisma = createPrisma(process.env.DATABASE_URL);
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  let created = 0;

  for (const u of DEMO_USERS) {
    const with2fa = u.username !== "nuevo";
    await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { username: u.username } });
      if (existing) return;
      created++;
      const user = await tx.user.create({
        data: {
          username: u.username,
          fullName: u.fullName,
          role: u.role,
          license: u.license ?? null,
          passwordHash,
          mustChangePassword: !with2fa,
          totpSecretEnc: with2fa ? encrypt(DEMO_TOTP_SECRET, key) : null,
          totpEnabledAt: with2fa ? new Date() : null,
        },
      });
      await writeAudit(tx, {
        action: "user.seed",
        entity: "user",
        entityId: user.id,
        diff: { username: u.username, role: u.role, env: envName },
      });
    });
  }
  console.log(
    `Seed ${envName}: ${created} usuarios ficticios creados, ${DEMO_USERS.length - created} ya existían (contraseña «${DEMO_PASSWORD}»).`,
  );
  await seedConfig(prisma);
  const cohort = await seedCohort(prisma);
  console.log(`Cohorte ficticia: ${cohort.created} internaciones creadas de ${cohort.total}.`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
