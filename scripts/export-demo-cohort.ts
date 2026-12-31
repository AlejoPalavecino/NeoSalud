// Exporta la cohorte ficticia de la maqueta (30 pacientes) a prisma/demo-cohort.json para el seed de
// desarrollo. Valida cada sección y cada registro con el esquema del producto y corrige los valores
// heredados de versiones viejas de la maqueta (sin inventar: lo que no tiene equivalente va a «Otro»
// con el texto original, o queda sin dato).
// Uso: pnpm exec tsx scripts/export-demo-cohort.ts
import { writeFileSync } from "node:fs";
import {
  ALL_SECTIONS,
  FIELD_BY_KEY,
  isEmpty,
  SECTION_BY_ID,
  sectionSchema,
  type FieldValue,
} from "@/clinical-schema";
import { RECEPTION_FIELD_KEYS } from "@/clinical-engine/receptions";
import { recordSchema, TIMELINE_IDS, TIMELINES, type TimelineId } from "@/clinical-schema/timelines";
import { maquetaRecords } from "../tests/contrast/lists";
import { loadMaqueta, prepareLikeApp, toValues } from "../tests/contrast/maqueta";

/* eslint-disable @typescript-eslint/no-explicit-any */

const NUTR_EVENT_MAP: Record<string, { event: string; supplement?: string; milk?: string }> = {
  "Inicio lípidos": { event: "Inicio de lípidos" },
  "Suspensión por NEC": { event: "Suspensión de alimentación enteral" },
  "Reinicio enteral": { event: "Reinicio de alimentación enteral" },
  "Inicio hierro + Vit D": { event: "Inicio de suplemento", supplement: "Hierro" },
  "Inicio lactancia": { event: "Inicio de alimentación enteral" },
  "Inicio NPT": { event: "Inicio de nutrición parenteral" },
  Fortificación: { event: "Inicio de fortificación" },
  "Inicio enteral": { event: "Inicio de alimentación enteral" },
  "Pecho exclusivo": { event: "Cambio de tipo de leche", milk: "Calostro / leche materna" },
};

// Valores heredados en secciones, con equivalente inequívoco en las listas actuales.
const SECTION_VALUE_MAP: Record<string, Record<string, string>> = {
  screenOximetry: { Negativa: "Normal" },
  screenRedReflex: { Presente: "Normal", "Presente (post láser)": "Normal" },
  // TET = tubo endotraqueal.
  surfactantRoute: { TET: "Por tubo en ventilación mecánica" },
};

function fixRecord(id: TimelineId, r: Record<string, any>, notes: string[]) {
  const out = { ...r };
  if (id === "nutr") {
    const m = NUTR_EVENT_MAP[out.event];
    if (m) {
      notes.push(`nutr: «${out.event}» → «${m.event}»`);
      out.detail = [out.detail, `(antes: ${out.event})`].filter(Boolean).join(" ");
      out.event = m.event;
      if (m.supplement) out.supplement = m.supplement;
      if (m.milk && !out.milk) out.milk = m.milk;
    }
    if (out.milk === "NPO") {
      notes.push("nutr: leche «NPO» → sin dato");
      out.milk = null;
    }
  }
  if (
    id === "tx" &&
    out.indication &&
    !(TIMELINES.tx.fields.find((f) => f.key === "indication")!.options as string[]).includes(out.indication)
  ) {
    notes.push(`tx: motivo «${out.indication}» → «Otro»`);
    out.indicationOther = out.indication;
    out.indication = "Otro";
  }
  return out;
}

const maqueta = loadMaqueta();
// Como la maqueta al abrirse: respuestas derivadas y tablas seriadas de demostración.
const patients = maqueta.patients().map((p: any) => prepareLikeApp(maqueta, p));

const notes: string[] = [];
const problems: string[] = [];
const cohort = patients.map((p: any) => {
  const values = toValues(p);
  const sections: Record<string, Record<string, FieldValue>> = {};
  for (const s of ALL_SECTIONS) {
    const data: Record<string, FieldValue> = {};
    for (const f of s.fields) {
      let v = values[f.key];
      if (isEmpty(v)) continue;
      if (f.type === "number" && typeof v === "string") v = Number(v);
      if (typeof v === "number" && Number.isNaN(v)) continue; // número ilegible: sin dato
      const mapped = typeof v === "string" ? SECTION_VALUE_MAP[f.key]?.[v] : undefined;
      if (mapped) {
        notes.push(`${f.key}: «${String(v)}» → «${mapped}»`);
        v = mapped;
      }
      data[f.key] = v as FieldValue;
    }
    const res = sectionSchema(s).safeParse(data);
    if (!res.success)
      for (const issue of res.error.issues) {
        const key = String(issue.path[0]);
        problems.push(`${p.id} ${s.id}.${key} = ${JSON.stringify(data[key])}: ${issue.message}`);
        delete data[key];
      }
    if (Object.keys(data).length) sections[s.id] = data;
  }
  const events: { kind: TimelineId; data: Record<string, any> }[] = [];
  for (const id of TIMELINE_IDS) {
    const keys = new Set(TIMELINES[id].fields.map((f) => f.key));
    for (const raw of maquetaRecords(p, id)) {
      const fixed = fixRecord(id, raw, notes);
      const data: Record<string, any> = {};
      for (const [k, v] of Object.entries(fixed)) {
        if (!keys.has(k) || v === "" || v === undefined || v === null) continue;
        data[k] = TIMELINES[id].fields.find((f) => f.key === k)!.type === "number" ? Number(v) : v;
      }
      const res = recordSchema(TIMELINES[id]).safeParse(data);
      if (!res.success)
        problems.push(
          `${p.id} ${id} ${JSON.stringify(data)}: ${res.error.issues.map((i) => i.message).join("; ")}`,
        );
      else events.push({ kind: id, data });
    }
  }
  const a = p.admission ?? {};
  const d = p.discharge ?? {};
  const doc = (x: any) =>
    x && (x.text || x.validated)
      ? {
          body: x.text || "",
          validated: !!x.validated,
          validatedBy: x.validatedBy || null,
          validatedAt: x.validatedAt || null,
          snapshot: x.snapshot ?? null,
        }
      : null;
  return {
    code: p.id,
    fullName: p.fullName,
    status: p.status,
    sector: p.sector || null,
    // Recorrido por niveles (fecha, nivel, motivo) y aislamiento, como la maqueta (ensureCareFields).
    levelHistory: (p.levelHistory ?? []).map((h: any) => ({
      date: h.date,
      level: h.level,
      reason: h.reason || null,
    })),
    isolation: p.isolation?.active
      ? {
          types: [...(p.isolation.types ?? [])],
          reason: p.isolation.reason || null,
          since: p.isolation.since || null,
        }
      : null,
    dischargeDate: p.dischargeDate || null,
    sections,
    meta: {
      diagnoses: a.diagnoses ?? [],
      dischargeDiagnoses: d.diagnoses ?? [],
      dxSnomed: a.dxSnomed ?? {},
      dxCustom: a.dxCustom ?? {},
      indicationProfile: a.indicationProfile || null,
      indicationAddons: a.indicationAddons ?? [],
      neocosurMort: a.neocosurMort || null,
      neocosurHic: a.neocosurHic || null,
      coverage: {
        resp: p.hosp.respCoverage || null,
        nutr: p.hosp.nutrCoverage || null,
        iaas: p.hosp.iaasCoverage || null,
      },
    },
    events,
    series: {
      growth: p.hosp.growthControls ?? null,
      labs: p.hosp.biweeklyControls ?? null,
    },
    documents: { admission: doc(p.admissionDraft), epicrisis: doc(p.epicrisisDraft) },
  };
});

// Libro de recepciones de la maqueta (generateReceptions, mismo sorteo y quién recibió que la app).
// Los internados nacidos en el último mes quedan vinculados a su internación por código.
const receivedBy = (maqueta.data.createSeedState().users ?? [])
  .filter((u: any) => /^(Dra?\.)/.test(u.name))
  .map((u: any) => u.name);
// Los meses anteriores (generateReceptionHistory) llevan los números que siguen: el libro del producto
// numera por año.
const book = maqueta.cohort.generateReceptions(patients, receivedBy);
const history = maqueta.cohort
  .generateReceptionHistory(patients, receivedBy)
  .map((r: any, i: number) => ({ ...r, id: `REC-2026-${String(book.length + 1 + i).padStart(4, "0")}` }));
const receptions = [...book, ...history].map((r: any) => {
  const values: Record<string, FieldValue> = {};
  for (const k of RECEPTION_FIELD_KEYS) {
    const f = FIELD_BY_KEY.get(k)!;
    let v = r.f[k];
    if (isEmpty(v)) continue;
    if (f.type === "number" && typeof v === "string") v = Number(v);
    const res = sectionSchema(SECTION_BY_ID.get(f.sectionId)!).safeParse({ [k]: v });
    if (res.success) values[k] = v;
    else problems.push(`${r.id} ${k} = ${JSON.stringify(v)}: ${res.error.issues[0]?.message}`);
  }
  return {
    code: r.id,
    birthDate: r.date,
    birthTime: r.time || null,
    values,
    destination: r.destination,
    levelId: r.level || null,
    receivedBy: r.receivedBy || null,
    source: r.source,
    status28: r.status28?.state || null,
    deathDate: r.status28?.deathDate || null,
    admissionCode: r.patientId || null,
  };
});

writeFileSync(
  "prisma/demo-cohort.json",
  JSON.stringify(
    {
      source: "maqueta (datos ficticios)",
      exportedAt: "2026-12-03",
      levels: maqueta.data.SECTORS.map((s: any) => ({
        id: s.id,
        name: s.name,
        description: s.full,
        rank: s.rank,
      })),
      cohort,
      receptions,
    },
    null,
    1,
  ) + "\n",
);
console.log(
  `${cohort.length} pacientes, ${receptions.length} recepciones, ${cohort.reduce((n: number, c: any) => n + c.events.length, 0)} registros de cronologías`,
);
console.log(`Correcciones (${notes.length}):\n  ` + [...new Set(notes)].join("\n  "));
console.log(`Datos descartados por no validar (${problems.length}):\n  ` + problems.join("\n  "));
/* eslint-enable @typescript-eslint/no-explicit-any */
