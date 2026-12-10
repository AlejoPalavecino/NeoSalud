// Configuración de ejemplo de la maqueta (financiadores y plantillas de indicaciones), marcada como
// ejemplo hasta que el servicio mande las suyas (docs/09 §13.2). Idempotente.
import { readFileSync } from "node:fs";
import type { PrismaClient } from "../src/generated/prisma/client";

type Config = {
  financiers: Record<string, string[]>;
  templates: {
    id: string;
    name: string;
    text: string;
    kind: string;
    levels: string[];
    requires: string | null;
    modalities?: string[];
    active: boolean;
    example?: boolean;
  }[];
};

export async function seedConfig(prisma: PrismaClient) {
  const c = JSON.parse(readFileSync("prisma/demo-config.json", "utf8")) as Config;
  for (const [kind, names] of Object.entries(c.financiers))
    for (const [i, name] of names.entries())
      await prisma.financier.upsert({
        where: { kind_name: { kind, name } },
        update: {},
        create: { kind, name, example: true, sortOrder: i },
      });
  for (const [i, t] of c.templates.entries())
    await prisma.indicationTemplate.upsert({
      where: { id: t.id },
      update: {},
      create: {
        id: t.id,
        name: t.name,
        text: t.text,
        kind: t.kind,
        levels: t.levels,
        requires: t.requires,
        modalities: t.modalities ?? [],
        active: t.active !== false,
        example: t.example ?? true,
        sortOrder: i,
      },
    });
}
