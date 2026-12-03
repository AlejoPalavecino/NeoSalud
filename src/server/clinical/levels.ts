import type { Db } from "@/server/db/client";

/** Niveles de cuidado activos, de mayor a menor complejidad. */
export async function careLevels(db: Db) {
  const rows = await db.sector.findMany({
    where: { active: true },
    orderBy: [{ rank: "asc" }, { sortOrder: "asc" }],
  });
  return rows.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    rank: s.rank,
    capacity: s.capacity,
  }));
}
