import {
  CATHETER_TYPES,
  NUTR_EVENT_ROUTE,
  NUTR_WITH_VOLUME,
  type RecordValue,
  type TimelineId,
  type TimelineRecord,
  TIMELINES,
} from "@/clinical-schema/timelines";
import { catalogMatch } from "@/reference-data/diagnoses";
import { dayOfLife } from "./hospitalization";

// Normalización y avisos de las cronologías (portado de maqueta/timelines.js: normalize, issues).

export type NormalizedRecord = Record<string, RecordValue> & { id: string };

const empty = (v: RecordValue | undefined) => v === null || v === undefined || v === "";
const dash = (v: RecordValue | undefined) => (empty(v) ? "—" : String(v));

/** Evento convertido desde una pregunta vieja (MEC-B): la marca la pone la migración (docs/12 D22). */
export const isMigrated = (r: Readonly<Record<string, RecordValue | undefined>>) =>
  r.migrated === "Sí" || (r.migrated as unknown) === true;

/** Completa los campos que usan los cálculos: día de vida, vía nutricional, días del catéter… */
export function normalizeRecord(
  id: TimelineId,
  r: TimelineRecord & { id: string },
  birthDate: string | null,
): NormalizedRecord {
  const out: NormalizedRecord = { ...(r as NormalizedRecord) };
  const day = (iso: RecordValue | undefined) =>
    typeof iso === "string" && iso ? dayOfLife(birthDate, iso) : null;
  switch (id) {
    case "cath":
      out.insertDay = day(r.insertDate);
      out.removeDay = day(r.removeDate);
      break;
    case "nutr":
      out.day = day(r.date);
      out.route = NUTR_EVENT_ROUTE[String(r.event ?? "")] ?? (empty(r.route) ? null : r.route!);
      // Régimen cero o suspensión enteral: el aporte es 0 por definición del evento, no un dato inventado.
      if (r.event === "Régimen cero" || /suspensión de alimentación/i.test(String(r.event ?? "")))
        out.ccKg = 0;
      break;
    case "iaas":
      out.day = day(r.date);
      out.catheterRelated = r.focus === "Asociado a catéter" ? "Sí" : "No";
      break;
    case "rop":
      out.day = day(r.date);
      out.stage = empty(r.stage) ? null : String(r.stage);
      break;
    default:
      out.day = day(r.date);
  }
  // Diagnóstico por sistema: el sistema lo fija la cronología; los códigos salen del catálogo y lo
  // que no coincide queda como texto libre, sin códigos (D10). No se guardan: se derivan al leer.
  const system = TIMELINES[id].system;
  if (system) {
    out.system = system;
    const text = empty(r.dx) ? "" : String(r.dx).trim();
    const m = catalogMatch(text);
    out.dx = m ? m.label : text;
    out.cie = m ? m.code : null;
    out.snomed = m?.snomed ?? null;
  }
  return out;
}

export type Issue = { recordId: string; message: string };

const catheterLabel = (v: RecordValue | undefined) => CATHETER_TYPES.find(([k]) => k === v)?.[1] ?? dash(v);

/** Problemas a revisar en una cronología (se muestran con «Ir al registro»). */
export function timelineIssues(
  id: TimelineId,
  list: readonly NormalizedRecord[],
  ctx: { dischargeDate: string | null },
): Issue[] {
  const out: Issue[] = [];
  const push = (r: NormalizedRecord, message: string) => out.push({ recordId: r.id, message });
  switch (id) {
    case "resp": {
      const sorted = [...list].sort((a, b) => Number(a.day) - Number(b.day));
      sorted.forEach((r, i) => {
        const n = `Cambio ${i + 1} (día ${dash(r.day)})`;
        if (empty(r.modality)) push(r, `${n}: falta elegir la modalidad respiratoria`);
        if (!empty(r.modality) && r.modality !== "AA" && empty(r.fio2)) push(r, `${n}: falta la FiO₂`);
        if (r.precision === "Fecha y hora" && empty(r.time))
          push(r, `${n}: se indicó fecha y hora pero falta la hora`);
        if (ctx.dischargeDate && typeof r.date === "string" && r.date > ctx.dischargeDate)
          push(r, `${n}: la fecha es posterior al egreso`);
        const prev = sorted[i - 1];
        if (prev && prev.day === r.day && prev.modality === r.modality)
          push(r, `${n}: repite la modalidad del cambio anterior el mismo día`);
      });
      break;
    }
    case "nutr":
      for (const r of list)
        if ((NUTR_WITH_VOLUME as readonly string[]).includes(String(r.event)) && empty(r.ccKg))
          push(r, `Día ${dash(r.day)}: «${r.event}» sin aporte en cc/kg/día`);
      break;
    case "iaas":
      for (const r of list)
        if (r.cultureConfirmed === "Sí" && empty(r.germ))
          push(r, `Día ${dash(r.day)}: cultivo positivo sin microorganismo`);
      break;
    case "cath":
      for (const r of list)
        if (
          typeof r.removeDate === "string" &&
          r.removeDate &&
          typeof r.insertDate === "string" &&
          r.removeDate < r.insertDate
        )
          push(r, `${catheterLabel(r.type)}: el retiro es anterior a la instalación`);
      break;
    case "metab":
    case "neuroimg":
    case "cardio": {
      // Eventos migrados de una pregunta vieja: sin fecha hasta que alguien la complete (D15).
      const label = id === "neuroimg" ? "Estudio" : "Evento";
      for (const r of list)
        if (isMigrated(r) && empty(r.date))
          push(r, `${label} sin fecha (dato anterior a la cronología): completá la fecha si la conocés`);
      if (id === "cardio")
        for (const r of list)
          if (
            r.dap === "Sí" &&
            !empty(r.dapTx) &&
            r.dapTx !== "Ninguno" &&
            empty(r.dapCycle) &&
            !isMigrated(r)
          )
            push(r, `Día ${dash(r.day)}: tratamiento del ductus sin n.º de ciclo`);
      break;
    }
  }
  return out;
}
