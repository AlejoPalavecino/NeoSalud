import { describe, expect, it } from "vitest";
import { normalizeRecord, timelineIssues } from "@/clinical-engine/timelines";
import {
  pruneRecord,
  recordSchema,
  TIMELINE_IDS,
  TIMELINES,
  type TimelineId,
} from "@/clinical-schema/timelines";
import { loadMaqueta } from "./maqueta";

// Contraste con la maqueta: normalización y avisos de las 7 cronologías en los 30 pacientes ficticios.

const maqueta = loadMaqueta();
const LIST: Record<TimelineId, string> = {
  resp: "respEvents",
  nutr: "nutrEvents",
  iaas: "iaasEpisodes",
  cath: "catheters",
  tx: "transfusions",
  rop: "ropExams",
  surg: "surgeries",
};

/* eslint-disable @typescript-eslint/no-explicit-any */
const clean = (r: Record<string, any>) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === "" || v === undefined ? null : v]));

const patients = maqueta.patients().map((p: any) => {
  p.hosp ??= {};
  maqueta.timelines.upgradeRecords(p);
  return p;
});

describe("contraste con la maqueta: cronologías", () => {
  it.each(TIMELINE_IDS)("%s: normalización y avisos iguales", (id) => {
    let records = 0;
    for (const p of patients) {
      const list: any[] = p.hosp[LIST[id]] ?? [];
      const mine = list.map((r: any, i: number) =>
        normalizeRecord(id, { ...clean(r), id: r.id ?? `r${i}` }, p.birthDate),
      );
      const theirs = list.map((r: any, i: number) => {
        const copy = { ...r, id: r.id ?? `r${i}` };
        maqueta.timelines.TIMELINES[id].normalize(copy, p);
        return clean(copy);
      });
      expect(mine.map(clean)).toEqual(theirs);
      const theirIssues = maqueta.timelines.TIMELINES[id].issues
        ? maqueta.timelines.TIMELINES[id].issues(
            theirs.map((r: any) => ({ ...r, day: r.day ?? "" })),
            p,
          )
        : [];
      expect(
        timelineIssues(id, mine, { dischargeDate: p.dischargeDate || null }).map((x) => [
          x.recordId,
          x.message,
        ]),
      ).toEqual(theirIssues);
      records += list.length;
    }
    if (id !== "surg") expect(records).toBeGreaterThan(0);
  });
});

// Valores heredados de versiones anteriores de la maqueta que su propia migración nunca llevó a las
// listas actuales. El producto no los acepta; se mapean al cargar la cohorte demo (etapa 2).
// Si aparece uno nuevo, este test falla: o se corrige la maqueta o se agrega acá con su motivo.
const LEGACY_DEMO_VALUES: Record<string, string[]> = {
  "nutr.event": [
    "Inicio lípidos",
    "Suspensión por NEC",
    "Reinicio enteral",
    "Inicio hierro + Vit D",
    "Inicio lactancia",
    "Inicio NPT",
    "Fortificación",
    "Inicio enteral",
    "Pecho exclusivo",
  ],
  "nutr.milk": ["NPO"],
  "tx.indication": ["Hto 24% en sepsis", "Plaquetopenia < 30.000", "Shock séptico"],
};

describe("registros de la cohorte ficticia contra el esquema", () => {
  it.each(TIMELINE_IDS)("%s: solo fallan los valores heredados conocidos", (id) => {
    const found: Record<string, Set<string>> = {};
    for (const p of patients)
      for (const r of p.hosp[LIST[id]] ?? [])
        for (const f of TIMELINES[id].fields) {
          const v = r[f.key];
          if (!f.options || v === undefined || v === "") continue;
          if (!f.options.map((o) => (typeof o === "string" ? o : o[0])).includes(String(v)))
            (found[`${id}.${f.key}`] ??= new Set()).add(String(v));
        }
    for (const [k, v] of Object.entries(found))
      expect([...v].sort(), k).toEqual([...(LEGACY_DEMO_VALUES[k] ?? [])].sort());
    for (const k of Object.keys(LEGACY_DEMO_VALUES).filter((k) => k.startsWith(`${id}.`)))
      expect(found[k], `${k} ya no aparece: sacarlo de la lista`).toBeDefined();
  });

  it("el esquema Zod acepta un registro válido y rechaza uno incompleto", () => {
    const schema = recordSchema(TIMELINES.cath);
    expect(schema.safeParse({ type: "PICC", insertDate: "2026-01-05" }).success).toBe(true);
    expect(schema.safeParse({ type: "PICC" }).success).toBe(false);
    expect(schema.safeParse({ type: "Otro tipo", insertDate: "2026-01-05" }).success).toBe(false);
  });

  it("la poda descarta lo que dejó de corresponder en el registro", () => {
    const { record, discarded } = pruneRecord(TIMELINES.rop, {
      date: "2026-02-01",
      stage: "0",
      zone: "II",
      plus: "No",
    });
    expect(record).toEqual({ date: "2026-02-01", stage: "0" });
    expect(discarded.map((d) => d.key)).toEqual(["zone", "plus"]);
  });
});

/* eslint-enable @typescript-eslint/no-explicit-any */
