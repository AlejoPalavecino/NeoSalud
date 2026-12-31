import { num } from "./format";
import type { ClinicalRecord } from "./record";

// Indicadores asistenciales y de gestión del Tablero (docs/17 PED-66), portados de maqueta/indicators.js
// y contrastados con ella (tests/contrast/indicators.test.ts). Siguen el «Diccionario institucional de
// indicadores y fórmulas» del 29/12/2026: los códigos (R04, O05…) son los de ese documento.
//
// Tres reglas que valen para todo:
//  - Denominador 0 = «No calculable», nunca 0 %. Lo que falta se informa aparte, no se cuenta como «No».
//  - Cada uno tiene su unidad: evento obstétrico (madre), recién nacido o episodio de internación.
//  - Días-paciente: presentes al cierre del día más los que entraron y salieron ese día. No incluye el día
//    de egreso. Los días con soporte sí lo incluyen: nunca se usan para la ocupación.

const DAY_MS = 86_400_000;
const dn = (iso: string) => Math.round(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY_MS);
export const isoOf = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);
const fold = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
const digits = (s: unknown) => String(s ?? "").replace(/\D/g, "");

// ------------------------------------------------------------------------------- Clasificación

/** Grupo: id, etiqueta, desde, hasta (sin incluirlo). */
export type Band = readonly [id: string, label: string, from: number, to: number];

/** Edad gestacional al nacer, en días. */
export const GA_GROUPS: readonly Band[] = [
  ["ext", "Extremadamente prematuro (< 28)", 0, 196],
  ["muy", "Muy prematuro (28 a 31+6)", 196, 224],
  ["mod", "Prematuro moderado (32 a 33+6)", 224, 238],
  ["tar", "Prematuro tardío (34 a 36+6)", 238, 259],
  ["ter", "Término (37 a 41+6)", 259, 294],
  ["pos", "Postérmino (≥ 42)", 294, Infinity],
];

/** Peso al nacer, en gramos. */
export const WT_BANDS: readonly Band[] = [
  ["w0", "< 500 g", 0, 500],
  ["w1", "500 a 749 g", 500, 750],
  ["w2", "750 a 999 g", 750, 1000],
  ["w3", "1.000 a 1.499 g", 1000, 1500],
  ["w4", "1.500 a 1.999 g", 1500, 2000],
  ["w5", "2.000 a 2.499 g", 2000, 2500],
  ["w6", "2.500 a 3.999 g", 2500, 4000],
  ["w7", "≥ 4.000 g", 4000, Infinity],
];

export const inBand = (bands: readonly Band[], v: number | null) =>
  v === null ? null : (bands.find(([, , a, b]) => v >= a && v < b)?.[0] ?? null);

export function gaDaysOf(values: Readonly<Record<string, unknown>>): number | null {
  const w = num(values.gaWeeks);
  return w === null ? null : w * 7 + (num(values.gaDays) ?? 0);
}

/**
 * Microprematuro (corrección del médico, 29/12/2026): menos de 26 semanas o menos de 750 g. Con un solo
 * dato alcanza para decir que sí; para decir que no hacen falta los dos.
 */
export function isMicro(ga: number | null, wt: number | null): boolean | null {
  if ((ga !== null && ga < 182) || (wt !== null && wt < 750)) return true;
  return ga === null || wt === null ? null : false;
}

export type IndicatorFilters = {
  origin?: "all" | "in" | "out";
  ga?: "all" | "<28" | "<32" | "<37" | ">=37";
  weight?: "all" | "<1000" | "<1500" | "<2500" | ">=2500";
};
type Classified = { inborn: boolean | null; ga: number | null; wt: number | null };

const cut = (f: string, v: number | null, k: number) =>
  v === null ? false : f.startsWith("<") ? v < Number(f.slice(1)) * k : v >= Number(f.slice(2)) * k;

function passes(x: Classified, f: IndicatorFilters) {
  if (f.origin && f.origin !== "all" && x.inborn !== (f.origin === "in")) return false;
  if (f.ga && f.ga !== "all" && !cut(f.ga, x.ga, 7)) return false;
  return !(f.weight && f.weight !== "all" && !cut(f.weight, x.wt, 1));
}
export const isFiltered = (f: IndicatorFilters) =>
  [f.origin, f.ga, f.weight].some((v) => v !== undefined && v !== "all");

// ------------------------------------------------------------------------------- Estado a los 28 días

/** Una recepción del libro de nacimientos, como la consume el tablero. */
export type BirthRecord = {
  id: string;
  /** Fecha de nacimiento. */
  date: string;
  destination: string;
  values: Readonly<Record<string, unknown>>;
  /** Código de la internación creada desde la recepción. */
  admissionCode: string | null;
  /** Respuesta del equipo: Vivo, Fallecido o vacío (sin responder). */
  status28: string | null;
  deathDate: string | null;
};

export type Status28 =
  | { state: "dead"; age: number; derived: boolean }
  | { state: "alive"; derived: boolean }
  | { state: "pending"; due: string; derived: false }
  | { state: "unknown"; derived: false };

const admitOf = (r: ClinicalRecord) =>
  isDate(r.values.admitDate) ? r.values.admitDate : isDate(r.values.birthDate) ? r.values.birthDate : null;

/** Última internación del bebé: si reingresó, el desenlace puede estar ahí. */
export function lastEpisode(
  records: readonly ClinicalRecord[],
  rec: ClinicalRecord | null,
): ClinicalRecord | null {
  const hc = rec ? digits(rec.values.hc) : "";
  if (!rec || !hc) return rec;
  return records
    .filter((x) => digits(x.values.hc) === hc && x.values.birthDate === rec.values.birthDate && admitOf(x))
    .reduce((a, b) => (admitOf(b)! >= (admitOf(a) ?? "") ? b : a), rec);
}

/** Lo que la app ya sabe manda; después, lo que respondió el equipo. `derived` = no se responde a mano. */
export function status28(
  birth: Pick<BirthRecord, "date" | "destination" | "status28" | "deathDate">,
  rec: ClinicalRecord | null,
  today: string,
): Status28 {
  const born = dn(birth.date);
  const dead = (age: number, derived: boolean): Status28 =>
    age < 28 ? { state: "dead", age, derived } : { state: "alive", derived };
  if (birth.destination === "Fallecido en sala de partos") return dead(0, true);
  if (rec) {
    const out = rec.dischargeDate ? dn(rec.dischargeDate) : null;
    if (rec.status === "fallecido" && out !== null) return dead(out - born, true);
    if ((out ?? dn(today)) - born >= 28) return { state: "alive", derived: true };
  }
  if (birth.status28 === "Fallecido" && birth.deathDate) return dead(dn(birth.deathDate) - born, false);
  if (birth.status28 === "Vivo") return { state: "alive", derived: false };
  return dn(today) < born + 28
    ? { state: "pending", due: isoOf(born + 28), derived: false }
    : { state: "unknown", derived: false };
}

// ------------------------------------------------------------------------------- Modelo

const RESP: readonly (readonly [string, string, readonly string[]])[] = [
  ["AA", "Aire ambiente", ["AA"]],
  ["O2", "Oxígeno de bajo flujo", ["O2", "CN"]],
  ["CNAF", "Alto flujo", ["CNAF"]],
  ["CPAP", "CPAP", ["CPAP"]],
  ["NIPPV", "NIPPV", ["NIPPV", "BiPAP"]],
  ["VMC", "Ventilación convencional", ["VMC"]],
  ["VAFO", "Alta frecuencia", ["VAFO"]],
  ["ECMO", "ECMO", ["ECMO"]],
];
const respRank = (m: unknown) => RESP.findIndex(([, , list]) => list.includes(String(m ?? "")));
/** Básicos, UTI (1 y 2) y UCI: el número más alto es la mayor complejidad. */
const LEVEL: Readonly<Record<string, number>> = { CE: 0, UTI2: 1, UTI1: 1, UCI: 2 };
const NOT_BIRTH_STAY = ["Consultorio", "Guardia"];

type Span = { from: number; to: number };
type Episode = Classified & {
  rec: ClinicalRecord;
  birthRow: BirthRecord | null;
  admit: number;
  birth: string | null;
  out: number | null;
  /** Último día de atención: el egreso o hoy. */
  last: number;
  hc: string;
  condition: string;
  reason: string;
  temp: number | null;
  prev: Episode | null;
  /** Primer ingreso de este recién nacido. */
  first: boolean;
  levels: { day: number; level: number }[];
  resp: { day: number; rank: number }[];
  lines: (Span & { type: string })[];
  npt: Span[];
  dva: (Span & { open: boolean })[];
};
type Birth = Classified & {
  row: BirthRecord;
  episode: Episode | null;
  day: number;
  event: string;
  outcome: Status28;
};
export type BedPeriod = { from: string | null; beds: number };
export type IndicatorModel = {
  episodes: Episode[];
  births: Birth[];
  bedsOn: (day: number) => number | null;
  today: number;
  start: number;
  /** Nacidos acá internados que no figuran en Recepciones. */
  bookGap: number;
};

const dated = (rows: readonly Readonly<Record<string, unknown>>[]) =>
  rows
    .filter((r) => isDate(r.date))
    .map((r, i) => ({ r, i, day: dn(r.date as string) }))
    .sort(
      (a, b) => a.day - b.day || String(a.r.time ?? "").localeCompare(String(b.r.time ?? "")) || a.i - b.i,
    );

export function buildModel(input: {
  records: readonly ClinicalRecord[];
  births: readonly BirthRecord[];
  beds: readonly BedPeriod[];
  today: string;
}): IndicatorModel {
  const { records, births: rows } = input;
  const today = dn(input.today);
  const byAdmission = new Map(rows.filter((r) => r.admissionCode).map((r) => [r.admissionCode, r]));
  // Una internación cargada a mano se vincula por DNI de la madre, fecha de nacimiento y sexo.
  const birthRowOf = (rec: ClinicalRecord) => {
    const linked = byAdmission.get(rec.code);
    const dni = digits(rec.values.motherDni);
    if (linked || !dni) return linked ?? null;
    return (
      rows.find(
        (r) =>
          !r.admissionCode &&
          r.date === rec.values.birthDate &&
          digits(r.values.motherDni) === dni &&
          (!r.values.sex || !rec.values.sex || r.values.sex === rec.values.sex),
      ) ?? null
    );
  };

  const episodes = records
    .filter((rec) => admitOf(rec) !== null)
    .map((rec): Episode => {
      const v = rec.values;
      const closed = rec.status === "egresado" || rec.status === "fallecido";
      const out = closed && rec.dischargeDate ? dn(rec.dischargeDate) : null;
      const last = out ?? today;
      const birthRow = birthRowOf(rec);
      const here =
        birthRow !== null ||
        (v.origin === "Intramuros" &&
          ["Sala de partos", "Internación conjunta"].includes(String(v.originSector)));
      const npt: Span[] = [];
      let open: Span | null = null;
      for (const { r, day } of dated(rec.timelines.nutr).filter((x) => x.r.route === "Parenteral")) {
        if (/suspensi/i.test(String(r.event ?? ""))) {
          if (open) open.to = day;
          open = null;
        } else if (!open) {
          open = { from: day, to: last };
          npt.push(open);
        }
      }
      const cardio = dated(rec.timelines.cardio);
      return {
        rec,
        birthRow,
        admit: dn(admitOf(rec)!),
        birth: isDate(v.birthDate) ? v.birthDate : null,
        out,
        last,
        hc: digits(v.hc),
        inborn: here ? true : v.origin && v.origin !== "Intramuros" ? false : null,
        ga: gaDaysOf(v),
        wt: num(v.birthWeight),
        condition: !closed ? "" : rec.status === "fallecido" ? "Fallecido" : String(v.condition ?? ""),
        reason: String(v.transferReason ?? ""),
        temp: num(v.tempC),
        prev: null,
        first: true,
        levels: (rec.levelHistory ?? [])
          .filter((h) => isDate(h.date) && LEVEL[h.level] !== undefined)
          .map((h) => ({ day: dn(h.date), level: LEVEL[h.level]! }))
          .sort((a, b) => a.day - b.day),
        resp: dated(rec.timelines.resp)
          .map(({ r, day }) => ({ day, rank: respRank(r.modality) }))
          .filter((x) => x.rank >= 0),
        lines: rec.timelines.cath
          .filter((c) => isDate(c.insertDate))
          .map((c) => ({
            type: String(c.type ?? ""),
            from: dn(c.insertDate as string),
            to: isDate(c.removeDate) ? dn(c.removeDate) : last,
          })),
        npt,
        // DVA sin último día: solo se cuenta el día registrado y se avisa.
        dva: cardio.flatMap(({ r, day }, i) => {
          if (r.dva !== "Sí") return [];
          const stop = cardio.slice(i + 1).find((x) => x.r.dva === "No");
          const to = isDate(r.dvaEnd) ? dn(r.dvaEnd) : stop ? stop.day : null;
          return [{ from: day, to: to ?? day, open: to === null }];
        }),
      };
    })
    .sort((a, b) => a.admit - b.admit);

  episodes.forEach((e, i) => {
    e.prev = e.hc
      ? (episodes.slice(0, i).findLast((x) => x.hc === e.hc && x.birth === e.birth) ?? null)
      : null;
    e.first = !e.prev && e.rec.values.readmission !== "Sí";
  });

  const births = rows
    .filter((r) => isDate(r.date))
    .map((row): Birth => {
      const own = episodes.filter((e) => e.birthRow === row);
      const episode = own.find((e) => e.first) ?? own[0] ?? null;
      return {
        row,
        episode,
        day: dn(row.date),
        event: row.id,
        inborn: true,
        ga: gaDaysOf(row.values),
        wt: num(row.values.birthWeight),
        outcome: status28(row, lastEpisode(records, episode?.rec ?? null), input.today),
      };
    })
    .sort((a, b) => a.day - b.day);
  // Un evento obstétrico = misma madre y nacimientos en el mismo día o el siguiente. Sin madre, uno por bebé.
  const seen: { key: string; day: number; id: string }[] = [];
  for (const b of births) {
    const key = digits(b.row.values.motherDni) || fold(b.row.values.motherName);
    const same = key ? seen.find((x) => x.key === key && b.day - x.day <= 1) : undefined;
    if (same) b.event = same.id;
    else seen.push({ key, day: b.day, id: b.event });
  }

  const beds = [...input.beds].sort((a, b) => (a.from ?? "").localeCompare(b.from ?? ""));
  const bedsOn = (day: number) => {
    const iso = isoOf(day);
    return (beds.findLast((x) => !x.from || x.from <= iso) ?? beds[0])?.beds ?? null;
  };
  const days = [...episodes.map((e) => e.admit), ...births.map((b) => b.day)];
  const start = days.length ? dn(`${isoOf(Math.min(...days)).slice(0, 7)}-01`) : today;
  return {
    episodes,
    births,
    bedsOn,
    today,
    start,
    bookGap: episodes.filter((e) => e.inborn && e.first && !e.birthRow).length,
  };
}

// ------------------------------------------------------------------------------- Períodos

export type PeriodKind = "month" | "ytd" | "r12";
export type Period = {
  kind: PeriodKind;
  /** AAAA-MM. */
  ym: string;
  from: number;
  to: number;
  wantedFrom: number;
  /** El mes todavía no terminó. */
  partial: boolean;
  /** Empieza después de lo pedido: antes no hay datos cargados. */
  clipped: boolean;
};

export function addMonths(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number) as [number, number];
  const k = y * 12 + m - 1 + n;
  return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`;
}
const monthStart = (ym: string) => dn(`${ym}-01`);
const monthEnd = (ym: string) => monthStart(addMonths(ym, 1)) - 1;

/** El período no empieza antes del primer dato: si no, los meses sin cargar contarían camas vacías. */
export function periodOf(model: IndicatorModel, kind: PeriodKind, ym: string): Period {
  const first = kind === "month" ? ym : kind === "ytd" ? `${ym.slice(0, 4)}-01` : addMonths(ym, -11);
  const wantedFrom = monthStart(first);
  const end = monthEnd(ym);
  return {
    kind,
    ym,
    from: Math.max(wantedFrom, model.start),
    to: Math.min(end, model.today),
    wantedFrom,
    partial: model.today < end,
    clipped: wantedFrom < model.start,
  };
}

/** Período previo de la misma extensión (en curso: los mismos días). Null si no está todo cargado. */
export function previousOf(model: IndicatorModel, per: Period): Period | null {
  const back = per.kind === "month" ? -1 : -12;
  const ym = addMonths(per.ym, back);
  const from = monthStart(addMonths(isoOf(per.wantedFrom).slice(0, 7), back));
  if (from < model.start) return null;
  const to = per.partial
    ? Math.min(monthEnd(ym), monthStart(ym) + (per.to - monthStart(per.ym)))
    : monthEnd(ym);
  return { kind: per.kind, ym, from, to, wantedFrom: from, partial: per.partial, clipped: false };
}

/** Meses con datos, del más reciente al más antiguo. */
export function monthsOf(model: IndicatorModel): string[] {
  const out: string[] = [];
  for (let ym = isoOf(model.today).slice(0, 7); monthStart(ym) >= model.start; ym = addMonths(ym, -1))
    out.push(ym);
  return out;
}

// ------------------------------------------------------------------------------- Cálculo

/** pct = %, mil = por mil, n = cantidad, pd = días-paciente o de soporte, avg = promedio, turn = giro. */
export type Unit = "pct" | "mil" | "n" | "pd" | "avg" | "days" | "turn";
export type Indicator = {
  value: number | null;
  unit: Unit;
  n: number | null;
  d: number | null;
  /** Por qué no se calcula. */
  why: string;
  label?: string;
  /** Casos sin el dato: van aparte, nunca como «No». */
  missing?: number;
  /** Falta seguimiento: el número puede cambiar. */
  provisional?: boolean;
};

const NONE = "No hay casos en el período";
const ratio = (n: number, d: number, scale: number, unit: Unit): Indicator => ({
  n,
  d,
  value: d > 0 ? (n / d) * scale : null,
  unit,
  why: d > 0 ? "" : NONE,
});
const pct = (n: number, d: number) => ratio(n, d, 100, "pct");
const mil = (n: number, d: number) => ratio(n, d, 1000, "mil");
const count = (n: number, unit: Unit = "n"): Indicator => ({ n, d: null, value: n, unit, why: "" });
const not = (unit: Unit, why: string): Indicator => ({ n: null, d: null, value: null, unit, why });
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
function median(list: readonly number[]) {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
function dist<T>(list: readonly T[], bands: readonly Band[], get: (x: T) => number | null) {
  const ok = list.filter((x) => get(x) !== null);
  return {
    rows: bands.map(([id, label]) => ({
      id,
      label,
      ...pct(ok.filter((x) => inBand(bands, get(x)) === id).length, ok.length),
    })),
    known: ok.length,
    missing: list.length - ok.length,
  };
}

const NOT_HERE = "Es solo de nacidos en el hospital";
const WHOLE_SERVICE = "No se calcula por grupo: las camas son de todo el servicio";
const CRITICAL = ["intubation", "chestCompressions", "adrenaline"] as const;

export type Indicators = ReturnType<typeof computeIndicators>;

export function computeIndicators(model: IndicatorModel, per: Period, filters: IndicatorFilters = {}) {
  const sub = isFiltered(filters);
  const inP = (d: number | null) => d !== null && d >= per.from && d <= per.to;
  const D = Math.max(0, per.to - per.from + 1);
  const eps = model.episodes.filter((e) => passes(e, filters));

  // ---- Nacimientos y recepción. Las recepciones son los nacidos vivos en el hospital.
  const outOnly = filters.origin === "out";
  const nv = outOnly ? [] : model.births.filter((b) => inP(b.day) && passes(b, filters));
  const birthOnly = <T extends Indicator>(x: T): T => (outOnly ? { ...x, ...not(x.unit, NOT_HERE) } : x);
  const yes = (b: Birth, k: string) => b.row.values[k] === "Sí";
  const filled = (v: unknown) => v !== "" && v !== null && v !== undefined;
  // La reanimación «No» cierra las maniobras: no quedan sin responder.
  const answered = (b: Birth, k: string) => b.row.values.resuscitation === "No" || filled(b.row.values[k]);
  const groups = new Map<string, Birth[]>();
  for (const b of nv) groups.set(b.event, [...(groups.get(b.event) ?? []), b]);
  const events = [...groups.values()];
  const withRoute = events.filter((ev) => ev.some((b) => filled(b.row.values.deliveryType)));
  const R01 = { ...birthOnly(count(nv.length)), events: events.length };
  const R04 = birthOnly({
    ...pct(
      withRoute.filter((ev) => ev.some((b) => /ces[aá]rea/i.test(String(b.row.values.deliveryType)))).length,
      withRoute.length,
    ),
    missing: events.length - withRoute.length,
  });
  const vpp = nv.filter((b) => answered(b, "vppi"));
  const R13 = birthOnly({
    ...pct(vpp.filter((b) => yes(b, "vppi")).length, vpp.length),
    missing: nv.length - vpp.length,
  });
  const crit = nv.filter((b) => CRITICAL.some((k) => yes(b, k)) || CRITICAL.every((k) => answered(b, k)));
  const R19 = birthOnly({
    ...pct(crit.filter((b) => CRITICAL.some((k) => yes(b, k))).length, crit.length),
    missing: nv.length - crit.length,
  });

  const started = eps.filter((e) => inP(e.admit));
  const sectorOf = (e: Episode) => String(e.rec.values.originSector ?? "");
  const direct = started.filter(
    (e) =>
      e.inborn &&
      e.first &&
      (e.birthRow
        ? e.birthRow.destination === "Neonatología" && !NOT_BIRTH_STAY.includes(sectorOf(e))
        : sectorOf(e) === "Sala de partos"),
  );
  const withT = direct.filter((e) => e.temp !== null);
  const R25 = birthOnly({
    ...pct(withT.filter((e) => e.temp! >= 36.5 && e.temp! <= 37.5).length, withT.length),
    missing: direct.length - withT.length,
    low: withT.filter((e) => e.temp! < 36.5).length,
    high: withT.filter((e) => e.temp! > 37.5).length,
  });
  const R26 = birthOnly(pct(withT.length, direct.length));

  // ---- Ingresos y perfil
  const pr = started.filter((e) => e.first);
  const I01 = { ...count(pr.length), episodes: started.length };
  const I02 = birthOnly(
    pct(nv.filter((b) => b.episode && !NOT_BIRTH_STAY.includes(sectorOf(b.episode))).length, nv.length),
  );
  const place = pr.filter((e) => e.inborn !== null);
  const I03 = {
    ...pct(place.filter((e) => e.inborn).length, place.length),
    missing: pr.length - place.length,
    outborn: place.filter((e) => !e.inborn).length,
  };
  const I07 = dist(pr, GA_GROUPS, (e) => e.ga);
  const I08 = dist(pr, WT_BANDS, (e) => e.wt);
  const wOk = pr.filter((e) => e.wt !== null);
  const I08cuts = [2500, 1500, 1000].map((g) => ({
    label: `Menos de ${g.toLocaleString("es-AR", { useGrouping: "always" })} g`,
    ...pct(wOk.filter((e) => e.wt! < g).length, wOk.length),
  }));
  const micro = pr.map((e) => isMicro(e.ga, e.wt));
  const I09 = {
    ...pct(micro.filter((m) => m === true).length, micro.filter((m) => m !== null).length),
    missing: micro.filter((m) => m === null).length,
  };
  const both = pr.filter((e) => e.ga !== null && e.wt !== null);
  const I10 = {
    known: both.length,
    missing: pr.length - both.length,
    cells: WT_BANDS.map(([w]) =>
      GA_GROUPS.map(
        ([g]) => both.filter((e) => inBand(WT_BANDS, e.wt) === w && inBand(GA_GROUPS, e.ga) === g).length,
      ),
    ),
  };

  // ---- Egresos
  const egs = eps.filter((e) => inP(e.out));
  const cond = (c: string) => egs.filter((e) => e.condition === c);
  const home = cond("Alta a domicilio");
  const moved = cond("Derivado a otra institución");
  const E = egs.length;
  const noReason = moved.filter((e) => !e.reason).length;
  const reasons = new Map<string, number>();
  for (const e of moved)
    reasons.set(e.reason || "Sin responder", (reasons.get(e.reason || "Sin responder") ?? 0) + 1);
  let unclear = 0;
  const back = home.filter((e) => {
    const next = model.episodes.find((x) => x.prev === e && x.admit - e.out! <= 3);
    if (!next) return false;
    const { readmitPlanned, readmitSame } = next.rec.values;
    if (readmitPlanned === "No" && readmitSame === "Sí") return true;
    if (readmitPlanned !== "Sí" && readmitSame !== "No") unclear++;
    return false;
  });
  const stays = egs.map((e) => Math.max(1, e.out! - e.admit));
  const A10 = {
    n: sum(stays),
    d: E,
    value: E ? sum(stays) / E : null,
    unit: "days" as Unit,
    why: E ? "" : NONE,
    median: median(stays),
  };

  // ---- Mortalidad
  const died = (from: number, to: number) =>
    nv.filter((b) => b.outcome.state === "dead" && b.outcome.age >= from && b.outcome.age < to).length;
  const pending = nv.filter((b) => b.outcome.state === "pending").length;
  const unknown = nv.filter((b) => b.outcome.state === "unknown").length;
  const neonatal = (from: number, to: number) =>
    birthOnly({ ...mil(died(from, to), nv.length), provisional: pending + unknown > 0 });
  const STRATA: [string, (b: Birth) => boolean | null][] = [
    ["Menos de 1.500 g", (b) => b.wt !== null && b.wt < 1500],
    ["Menos de 1.000 g", (b) => b.wt !== null && b.wt < 1000],
    ["Menos de 32 semanas", (b) => b.ga !== null && b.ga < 224],
    ["Menos de 28 semanas", (b) => b.ga !== null && b.ga < 196],
    ["Microprematuros", (b) => isMicro(b.ga, b.wt)],
  ];

  // ---- Días: censo, cuidados y soportes
  const daily: { date: string; close: number; dp: number; beds: number | null }[] = [];
  const levels = [0, 0, 0];
  const respDays = RESP.map(() => 0);
  const respAny = RESP.map(() => 0);
  const days = { arm: 0, central: 0, cua: 0, npt: 0, dva: 0 };
  const who = { arm: new Set<Episode>(), central: new Set<Episode>() };
  let DP = 0;
  let DCD = 0;
  let noLevel = 0;
  let DA = 0;
  let noResp = 0;
  const present = eps.filter((e) => e.admit <= per.to && e.last >= per.from);
  for (let d = per.from; d <= per.to; d++) {
    let close = 0;
    let same = 0;
    const beds = model.bedsOn(d);
    for (const e of present) {
      if (e.admit > d || e.last < d) continue;
      const atClose = e.out === null || e.out > d;
      const inAndOut = e.admit === d && e.out === d;
      if (atClose) close++;
      else if (inAndOut) same++;
      if (atClose || inAndOut) {
        const before = e.levels.findLast((h) => h.day < d)?.level;
        const lv = Math.max(before ?? -1, ...e.levels.filter((h) => h.day === d).map((h) => h.level));
        if (lv < 0) noLevel++;
        else levels[lv]!++;
      }
      // Exposiciones: también el día de egreso. Si cambió de soporte en el día, cuentan los dos.
      DA++;
      const ranks = new Set(e.resp.filter((h) => h.day === d).map((h) => h.rank));
      const before = e.resp.findLast((h) => h.day < d);
      if (before) ranks.add(before.rank);
      if (!ranks.size) noResp++;
      else {
        respDays[Math.max(...ranks)]!++;
        ranks.forEach((k) => respAny[k]!++);
        if (ranks.has(5) || ranks.has(6)) {
          days.arm++;
          who.arm.add(e);
        }
      }
      const on = (x: Span) => x.from <= d && x.to >= d;
      if (e.lines.some((x) => x.type !== "CAU" && on(x))) {
        days.central++;
        who.central.add(e);
      }
      if (e.lines.some((x) => x.type === "CAU" && on(x))) days.cua++;
      if (e.npt.some(on)) days.npt++;
      if (e.dva.some(on)) days.dva++;
    }
    DP += close + same;
    DCD += beds ?? 0;
    daily.push({ date: isoOf(d), close, dp: close + same, beds });
  }
  const cap = <T extends Indicator>(x: T): T =>
    sub
      ? { ...x, ...not(x.unit, WHOLE_SERVICE) }
      : DCD
        ? x
        : { ...x, ...not(x.unit, "Faltan las camas operativas") };
  const CPP = D ? DCD / D : 0;
  const open = daily.filter((x) => x.beds !== null && x.beds > 0) as {
    date: string;
    close: number;
    dp: number;
    beds: number;
  }[];
  const peak = open.reduce<(typeof open)[number] | null>(
    (m, x) => (!m || x.dp / x.beds > m.dp / m.beds ? x : m),
    null,
  );
  const lvKnown = sum(levels);
  const C12 = {
    rows: RESP.map(([id, label], i) => ({ id, label, ...pct(respDays[i]!, DA - noResp) })).reverse(),
    known: DA - noResp,
    missing: noResp,
  };
  const dvaOpen = present.flatMap((e) => e.dva).filter((x) => x.open && inP(x.from)).length;
  const expo = (label: string, n: number, missing = 0) => ({ label, ...pct(n, DA), missing });

  return {
    R01,
    R04,
    R13,
    R19,
    R25,
    R26,
    I01,
    I02,
    I03,
    I07,
    I08,
    I08cuts,
    I09,
    I10,
    A01: count(E),
    A02: pct(home.length, E),
    A03: pct(cond("Pase a otro servicio (pediatría)").length, E),
    A04: { ...pct(moved.length, E), reasons: [...reasons].map(([label, n]) => ({ label, n })) },
    A05: { ...pct(moved.filter((e) => e.reason.startsWith("Límite")).length, E), missing: noReason },
    A06: {
      ...pct(moved.filter((e) => e.reason.startsWith("Falta de capacidad")).length, E),
      missing: noReason,
    },
    A07: {
      ...pct(back.length, home.length),
      missing: unclear,
      provisional: home.some((e) => e.out! + 3 > model.today),
    },
    A10,
    M01: pct(cond("Fallecido").length, E),
    M03: neonatal(0, 28),
    M04: neonatal(0, 7),
    M05: neonatal(7, 28),
    M07: STRATA.map(([label, test]) => {
      const g = nv.filter((b) => test(b) === true);
      return { label, ...birthOnly(mil(g.filter((b) => b.outcome.state === "dead").length, g.length)) };
    }),
    M09: {
      ...pct(pr.filter((e) => e.condition === "Alta a domicilio").length, pr.length),
      stillIn: pr.filter((e) => e.out === null).length,
      moved: pr.filter((e) => e.condition && !["Alta a domicilio", "Fallecido"].includes(e.condition)).length,
    },
    M13: { ...birthOnly(pct(nv.length - pending - unknown, nv.length)), pending, unknown },
    O01: count(DP, "pd"),
    O04: { n: DP, d: D, value: D ? DP / D : null, unit: "avg", why: D ? "" : NONE } as Indicator,
    O05: cap(pct(DP, DCD)),
    O06: { ...cap(peak ? pct(peak.dp, peak.beds) : not("pct", NONE)), day: peak?.date ?? null },
    O08: cap(pct(open.filter((x) => x.close >= x.beds).length, open.length)),
    O09: cap(pct(open.filter((x) => x.close > x.beds).length, open.length)),
    O10: cap({ n: E, d: CPP, value: CPP ? E / CPP : null, unit: "turn", why: "" }),
    O12: cap(E ? { n: DCD - DP, d: E, value: (DCD - DP) / E, unit: "days", why: "" } : not("days", NONE)),
    C01: (["UCI", "UTI", "Básicos"] as const).map((label, i) => ({ label, ...pct(levels[2 - i]!, lvKnown) })),
    C03: { ...pct(levels[2]! + levels[1]!, lvKnown), missing: noLevel },
    C12,
    C13: { ...count(days.arm, "pd"), babies: who.arm.size },
    C15: { ...count(days.central, "pd"), babies: who.central.size, cua: days.cua },
    C09: [
      expo("Ventilación mecánica (ARM)", days.arm),
      expo("NIPPV", respAny[4]!),
      expo("CPAP", respAny[3]!),
      expo("Alto flujo", respAny[2]!),
      expo("Oxígeno de bajo flujo", respAny[1]!),
      expo("Drogas vasoactivas", days.dva, dvaOpen),
      expo("Nutrición parenteral", days.npt),
      expo("Vía central (CVU, PICC, CVC)", days.central),
      expo("Catéter arterial umbilical", days.cua),
    ],
    DA,
    daily,
    /** Bebés que ingresaron en el período: para los indicadores de morbilidad. */
    cohort: started.map((e) => e.rec),
  };
}

export type Change = { kind: "pp" | "pm" | "pct"; value: number } | { kind: "nc" };

/** Cambio contra el período previo: cantidades en %, porcentajes en puntos. Previo 0 = no calculable. */
export function changeOf(cur: Indicator, prev: Indicator | null | undefined): Change | null {
  if (!prev || cur.value === null || prev.value === null) return null;
  if (cur.unit === "pct") return { kind: "pp", value: cur.value - prev.value };
  if (cur.unit === "mil") return { kind: "pm", value: cur.value - prev.value };
  return prev.value === 0
    ? { kind: "nc" }
    : { kind: "pct", value: ((cur.value - prev.value) / prev.value) * 100 };
}

// ------------------------------------------------------------------------------- Definiciones

type Definition = readonly [code: string, label: string, formula: string];

/** Las 12 tarjetas del Tablero. */
export const CARDS = [
  ["R01", "Nacidos vivos", "Recién nacidos registrados en Recepciones"],
  ["I01", "Pacientes ingresados", "Bebés con su primer ingreso a Neonatología en el período"],
  [
    "O01",
    "Días-paciente",
    "Suma de pacientes al cierre de cada día, más los que entraron y salieron ese día",
  ],
  ["O05", "Ocupación global", "Días-paciente ÷ días-cama operativos"],
  [
    "A10",
    "Estancia media al egreso",
    "Días de internación de los egresados ÷ egresos. Mínimo 1 día por egreso",
  ],
  ["O10", "Giro-cama", "Egresos ÷ camas operativas promedio"],
  [
    "C03",
    "Días de cuidados intensivos",
    "Días-paciente en UCI y UTI ÷ días-paciente. Cada día cuenta el nivel más alto",
  ],
  [
    "C13",
    "Días de ARM",
    "Días con ventilación convencional o alta frecuencia. Si hubo las dos, es un solo día",
  ],
  [
    "C15",
    "Días de vía central",
    "Días con CVU, PICC o CVC. Si hubo dos, es un solo día. El catéter arterial umbilical va aparte",
  ],
  ["M01", "Mortalidad bruta de Neo", "Fallecidos en Neonatología ÷ egresos. Incluye los de 28 días o más"],
  [
    "M03",
    "Mortalidad neonatal institucional",
    "Nacidos en el hospital que fallecieron antes de los 28 días ÷ nacidos vivos, por mil. Incluye a los que no se internaron y a los fallecidos en otro lugar",
  ],
  [
    "A07",
    "Reingreso no programado a 72 h",
    "Altas a domicilio que volvieron sin programarse, por el mismo problema, hasta 3 días después ÷ altas a domicilio",
  ],
] as const satisfies readonly Definition[];
export type CardCode = (typeof CARDS)[number][0];

export const DEFINITIONS: readonly Definition[] = [
  ...CARDS,
  [
    "R04",
    "Cesáreas",
    "Eventos obstétricos con cesárea ÷ eventos obstétricos. Un embarazo doble es un solo evento",
  ],
  ["R13", "VPP al nacer", "Recibidos con ventilación a presión positiva ÷ recibidos"],
  ["R19", "Recepción crítica", "Intubación, compresiones o adrenalina ÷ recibidos. Cada bebé, una sola vez"],
  [
    "R25",
    "Normotermia al ingreso",
    "Nacidos acá que ingresaron desde la recepción con 36,5 a 37,5 °C ÷ los que tienen temperatura",
  ],
  [
    "R26",
    "Temperatura registrada",
    "Con temperatura al ingreso ÷ nacidos acá que ingresaron desde la recepción",
  ],
  [
    "I02",
    "Tasa de ingreso institucional",
    "Nacidos en el período que se internaron en Neo antes del alta de su nacimiento ÷ nacidos vivos",
  ],
  [
    "I03",
    "Nacidos acá (inborn)",
    "Primeros ingresos nacidos en el hospital ÷ primeros ingresos con lugar de nacimiento conocido, aunque hayan entrado por consultorio o guardia",
  ],
  [
    "I09",
    "Microprematuros",
    "Primeros ingresos con menos de 26 semanas o menos de 750 g ÷ los que tienen EG y peso",
  ],
  [
    "A01",
    "Egresos",
    "Altas, pases, traslados y fallecidos. Un cambio de nivel dentro de Neo no es un egreso",
  ],
  ["A02", "Altas a domicilio", "Altas a domicilio ÷ egresos"],
  ["A03", "Pases a otro servicio", "Pases dentro del hospital ÷ egresos"],
  ["A04", "Traslados a otra institución", "Derivados ÷ egresos"],
  ["A05", "Por límite terapéutico", "Derivados porque la prestación no está disponible ÷ egresos"],
  ["A06", "Por falta de capacidad", "Derivados por falta de cama, equipo o personal ÷ egresos"],
  ["O04", "Censo promedio", "Días-paciente ÷ días del período"],
  ["O06", "Día de mayor ocupación", "La ocupación más alta de un día"],
  ["O08", "Días con la unidad llena", "Días con pacientes al cierre iguales o mayores que las camas ÷ días"],
  ["O09", "Días con sobreocupación", "Días con más pacientes al cierre que camas ÷ días"],
  [
    "O12",
    "Intervalo de sustitución",
    "(Días-cama − días-paciente) ÷ egresos: días que una cama queda libre entre dos bebés",
  ],
  [
    "C12",
    "Soporte respiratorio de cada día",
    "Cada día cuenta una vez, con el soporte más intenso ÷ días de atención con soporte registrado",
  ],
  [
    "C09",
    "Días con cada soporte",
    "Días con el soporte ÷ días de atención, incluido el de egreso. No se suman: puede haber varios en un día",
  ],
  ["M04", "Mortalidad neonatal precoz", "Fallecidos antes de los 7 días ÷ nacidos vivos, por mil"],
  ["M05", "Mortalidad neonatal tardía", "Fallecidos entre los 7 y los 27 días ÷ nacidos vivos, por mil"],
  [
    "M07",
    "Mortalidad por peso y EG",
    "Fallecidos antes de los 28 días de cada grupo ÷ nacidos vivos de ese grupo, por mil",
  ],
  [
    "M09",
    "Vivos al alta a domicilio",
    "Primeros ingresos del período que se fueron vivos a su casa ÷ primeros ingresos del período",
  ],
  [
    "M13",
    "Seguimiento a 28 días",
    "Nacidos con estado conocido a los 28 días, o fallecidos antes ÷ nacidos vivos",
  ],
];
