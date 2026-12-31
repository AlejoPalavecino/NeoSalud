import { fmtAmount, fmtDate } from "./format";
import { usableWeight } from "./working-weight";

// Hoja de indicaciones editable (docs/17 PED-59), portada de maqueta/sheet.js y de los bloques de
// maqueta/xlsx.js. El ingreso dice la conducta («cafeína 20 mg/kg»); la hoja dice lo que enfermería tiene
// que hacer («cafeína 24 mg, IV»). Se arma con la sección 6 del ingreso, el médico la edita y se guarda
// aparte: el texto del ingreso no cambia. Las cuentas son una propuesta que el médico acepta o no; nunca
// se escriben solas y la vía no se supone.

export type BlockId = "fen" | "care" | "resp" | "meds" | "exams";
export type RowKind = "fen" | "med" | "line" | "heading";
export type SheetRow = {
  kind: RowKind;
  /** Renglón fijo de FEN («Dieta:», «PHP1:»). */
  label: string;
  text: string;
  /** Medicación: nombre y dosis / detalle. */
  name: string;
  detail: string;
  route: string;
  every: string;
  hours: number[];
  obs: string;
  /** Peso (g) con el que se calculó la dosis, para avisar si cambia. */
  w?: number;
};
export type SheetBlock = { id: BlockId; title: string; rows: SheetRow[] };

export const TEXT_KEYS = ["label", "text", "name", "detail", "route", "every", "obs"] as const;
export const EDITABLE_KEYS = ["text", "name", "detail", "route", "every", "obs"] as const;
export type EditableKey = (typeof EDITABLE_KEYS)[number];

const MEDS_MIN = 10; // renglones de medicación de la hoja del servicio
const SPARE = 3; // renglones libres como mínimo: la hoja se sigue completando
const clean = (v: string | undefined) => (v ?? "").replace(/[ \t]+/g, " ").trim();

export const blankRow = (kind: RowKind, over: Partial<SheetRow> = {}): SheetRow => ({
  kind,
  label: "",
  text: "",
  name: "",
  detail: "",
  route: "",
  every: "",
  hours: [],
  obs: "",
  ...over,
});
const isBlank = (r: SheetRow) => !EDITABLE_KEYS.some((k) => clean(r[k])) && !r.hours.length;

// ---------------------------------------------------------------- De la sección 6 a los bloques

/** Grupos de la sección 6: cada encabezado 6.x con sus renglones, en el orden del ingreso. */
function indicationGroups(section: readonly string[]) {
  const groups: { title: string; lines: string[] }[] = [];
  for (const raw of section.slice(1)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^Sugerencias automáticas/.test(line)) break; // avisos de la app, no indicaciones
    const h = /^6\.\d+\s+(.*?):?$/.exec(line);
    if (h) {
      groups.push({ title: h[1]!, lines: [] });
      continue;
    }
    if (!groups.length) groups.push({ title: "", lines: [] });
    groups.at(-1)!.lines.push(line.replace(/^[-•]\s*/, ""));
  }
  return groups;
}

/**
 * Bloques de la hoja. «own» = encabezado del ingreso que ya está dicho en el título del bloque; los demás
 * se escriben como un renglón más. Lo que no se reconoce va a Cuidados, con su encabezado.
 */
export const SHEET_BLOCKS: readonly {
  id: BlockId;
  title: string;
  match: RegExp;
  own: RegExp | null;
  min: number;
}[] = [
  {
    id: "fen",
    title: "1. FEN (fluidos, electrolitos y nutrición)",
    match: /\bFEN\b|fluido|hidrat|nutrici|alimentaci/i,
    own: /^FEN\b/i,
    min: 0,
  },
  {
    id: "care",
    title: "2. Cuidados de enfermería",
    match: /cuidado|enfermer/i,
    own: /^Cuidados de enfermería/i,
    min: 5,
  },
  {
    id: "resp",
    title: "3. Indicaciones respiratorias",
    match: /respirat|ventila|ox[ií]geno/i,
    own: null,
    min: 3,
  },
  {
    id: "meds",
    title: "4. Medicaciones y bombas de infusión",
    match: /f[aá]rmac|medicaci|infusi/i,
    own: /^Indicaciones farmacológicas/i,
    min: MEDS_MIN,
  },
  {
    id: "exams",
    title: "5. Exámenes e interconsultas",
    match: /ex[aá]men|interconsulta|laboratorio|pendientes/i,
    own: /^Exámenes/i,
    min: 1,
  },
];
const byId = (id: BlockId) => SHEET_BLOCKS.find((b) => b.id === id)!;
const MATCH_ORDER: readonly BlockId[] = ["care", "resp", "meds", "exams", "fen"];
const blockOf = (title: string) => byId(MATCH_ORDER.find((id) => byId(id).match.test(title)) ?? "care");

const FEN_ROWS = ["Dieta:", "PHP1:", "PHP2:", "Otros aportes:", "Volumen total:"];
const DIET =
  /^(r[eé]gimen|pecho|alimentaci|VE\b|v[ií]a oral|succi[oó]n|gavage|f[oó]rmula|LH\b|LB\b|leche|ayuno)|lactancia/i;

/** Renglón de FEN de cada línea. Lo que no es dieta, PHP ni volumen total va a «Otros aportes». */
function fenRows(lines: readonly string[]): SheetRow[] {
  const out = FEN_ROWS.map((label) => ({ label, lines: [] as string[] }));
  let php = 0;
  for (const l of lines) {
    const i = /^PHP\b/i.test(l)
      ? Math.min(2, ++php)
      : /^(VT\b|volumen total)/i.test(l)
        ? 4
        : DIET.test(l)
          ? 0
          : 3;
    out[i]!.lines.push(l);
  }
  return out.map((r) => blankRow("fen", { label: r.label, text: r.lines.join("\n") }));
}

/** «cada 24 h» si el texto lo dice una sola vez. «cada 6 / 12 h» son alternativas: no se elige. */
export function everyIn(text: string): string {
  const found = new Set(
    [...text.matchAll(/\bcada\s+(\d{1,2})\s*(?:h\b|hs\b|horas?\b)/gi)].map((m) => String(Number(m[1]))),
  );
  return found.size === 1 ? [...found][0]! : "";
}

const ROUTE_WORDS: readonly (readonly [string, RegExp])[] = [
  ["IV", /\b(IV|EV|intravenos[ao]|endovenos[ao])\b/i],
  ["VO", /\b(VO|v[ií]a oral|oral)\b/i],
  ["IM", /\b(IM|intramuscular)\b/i],
  ["SC", /\b(SC|subcut[aá]ne[ao])\b/i],
  ["SNG", /\b(SNG|sonda nasog[aá]strica)\b/i],
];
/** La vía solo si está escrita, y una sola. EV y endovenosa van como IV, la abreviatura del servicio. */
export function routeIn(text: string): string {
  const found = ROUTE_WORDS.filter(([, re]) => re.test(text));
  return found.length === 1 ? found[0]![0] : "";
}

/**
 * «Cafeína: carga 20 mg/kg; mantenimiento 10 mg/kg/día» son dos indicaciones: dos renglones. Sin dos
 * puntos cerca, todo queda en la primera celda.
 */
function medRows(line: string): SheetRow[] {
  const make = (name: string, detail: string) =>
    blankRow("med", { name, detail, route: routeIn(detail), every: everyIn(detail) });
  const at = line.indexOf(":");
  if (at <= 0 || at > 40 || at >= line.length - 1) return [make(line, "")];
  const name = line.slice(0, at).trim();
  const detail = line.slice(at + 1).trim();
  const m = /^(carga\b[^;]*);\s*(mantenimiento\b.*)$/i.exec(detail);
  if (!m) return [make(name, detail)];
  const part = (s: string) => s.replace(/^(carga|mantenimiento)\s*/i, "").trim();
  return [make(`${name} (carga)`, part(m[1]!)), make(`${name} (mantenimiento)`, part(m[2]!))];
}

/** Bloques de la hoja a partir de la sección 6 del ingreso. Ninguna línea se pierde. */
export function sheetFromSection(section: readonly string[]): SheetBlock[] {
  const groups = indicationGroups(section);
  return SHEET_BLOCKS.map((b) => {
    // Los renglones libres se cuentan sobre las líneas del ingreso, antes de separar carga y mantenimiento.
    const lines: SheetRow[][] = [];
    groups
      .filter((g) => blockOf(g.title) === b)
      .forEach((g, i) => {
        const said = !g.title || (i === 0 && b.own?.test(g.title));
        if (b.id === "fen") {
          if (i === 0) lines.push(...fenRows(g.lines).map((r) => [r]));
          else lines.push([blankRow("fen", { label: `${g.title}:`, text: g.lines.join("\n") })]);
          return;
        }
        if (!said) lines.push([blankRow("heading", { text: `${g.title}:` })]);
        for (const l of g.lines) lines.push(b.id === "meds" ? medRows(l) : [blankRow("line", { text: l })]);
      });
    if (b.id === "fen" && !lines.length) lines.push(...fenRows([]).map((r) => [r]));
    const min = b.id === "meds" ? Math.max(b.min, lines.length + SPARE) : b.min;
    while (lines.length < min) lines.push([blankRow(b.id === "meds" ? "med" : "line")]);
    return { id: b.id, title: b.title, rows: lines.flat() };
  });
}

/** Diagnósticos escritos en la sección 5 del ingreso, sin numeración ni códigos SNOMED CT. */
export function admissionDiagnoses(text: string): string[] {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^5\.\s*DIAGNÓSTICOS DE INGRESO/.test(l));
  if (start < 0) return [];
  const out: string[] = [];
  for (const l of lines.slice(start + 1)) {
    if (/^6\.\s*INDICACIONES/.test(l)) break;
    const t = l
      .replace(/^\s*\d+\.\s*/, "")
      .replace(/^\[Principal\]\s*/, "")
      .replace(/ · SNOMED CT .*$/, "")
      .trim();
    if (t && !/^Sin diagnósticos consignados/.test(t)) out.push(t);
  }
  return out;
}

// ---------------------------------------------------------------- Cuentas

/** Sin decimales de más y sin separador de miles, para que 1000 no se lea como 1. */
export function fmtDose(v: number): string {
  const d = v >= 100 ? 1 : v >= 1 ? 2 : v >= 0.01 ? 3 : 5;
  return (v * (1 + 1e-9))
    .toFixed(d)
    .replace(/\.?0+$/, "")
    .replace(".", ",");
}

/** «2.500» puede ser dos mil quinientos o dos y medio: no se adivina. */
function parseAmount(t: string): number | null {
  if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) return null;
  const v = Number(t.replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : null;
}

const PER_KG =
  /(\d+(?:[.,]\d+)*)\s*(mg|mcg|µg|ug|g|UI|mEq|mmol|ml)\s*\/\s*kg(?:\s*\/\s*(d[ií]a|dosis|hora|h|min)\b)?/gi;

/**
 * Dosis por kilo escritas en el renglón → dosis final con el peso. «20 mg/kg» con 1,2 kg → «24 mg
 * (20 mg/kg)». Por día y con intervalo, la dosis de cada toma. Los rangos («5-10 mg/kg») y lo ya calculado
 * se dejan como están. Sin peso o sin nada para calcular, null.
 */
export function doseProposal(
  text: string,
  weightG: number | null,
  every: string,
): { text: string; items: { from: string; to: string }[] } | null {
  if (!usableWeight(weightG)) return null;
  const kg = weightG / 1000;
  const items: { from: string; to: string }[] = [];
  const out = text.replace(
    PER_KG,
    (all: string, amount: string, unit: string, per: string | undefined, at: number) => {
      const before = text.slice(0, at);
      if (/\(\s*$/.test(before) || /\d\s*(?:[-–/]|a)\s*$/.test(before)) return all;
      const v = parseAmount(amount);
      if (v === null) return all;
      const time = (per ?? "").toLowerCase();
      const byDay = time.startsWith("d") && time !== "dosis";
      const gap = Number(clean(every).replace(",", ".")) || Number(everyIn(text));
      const takes = byDay && gap > 0 && 24 % gap === 0 ? 24 / gap : null;
      const suffix = byDay
        ? takes === null
          ? " por día"
          : ""
        : time === "h" || time === "hora"
          ? "/h"
          : time === "min"
            ? "/min"
            : "";
      const from = all.replace(/\s+/g, " ");
      const to = `${fmtDose((v * kg) / (takes ?? 1))} ${unit}${suffix}`;
      items.push({ from, to });
      return `${to} (${from})`;
    },
  );
  return items.length ? { text: out, items } : null;
}

const DAY_MIN = 1440;
export type PhpInput = {
  weightG: number | null;
  mlKgDay: number | null;
  dxPct: number | null;
  bagMl?: number | null;
};

/**
 * PHP: volumen y concentración → ml/h y flujo de glucosa. ml/kg/día × kg ÷ 24 = ml/h; el flujo en
 * mg/kg/min es ml/kg/día × (% × 10 mg/ml) ÷ 1440. Caso del médico: 2 kg, 60 ml/kg/día y dextrosa al 10 %
 * → 5 ml/h.
 */
export function phpFlow({ weightG, mlKgDay, dxPct }: PhpInput) {
  if (!usableWeight(weightG) || !mlKgDay || !dxPct) return null;
  if (mlKgDay < 0 || mlKgDay > 400 || dxPct < 0 || dxPct > 50) return null;
  const mlDay = (mlKgDay * weightG) / 1000;
  return { mlDay, mlHour: mlDay / 24, glucose: (mlKgDay * dxPct * 10) / DAY_MIN };
}

/** Concentración que hace falta para el flujo que pide el ingreso con ese volumen. */
export const dxFor = (glucose: number | null, mlKgDay: number | null) =>
  glucose && mlKgDay && glucose > 0 && mlKgDay > 0 ? (glucose * DAY_MIN) / (mlKgDay * 10) : null;

export function phpText(input: PhpInput): string | null {
  const r = phpFlow(input);
  if (!r) return null;
  const bag = input.bagMl && input.bagMl > 0 ? `, ${fmtAmount(input.bagMl)} ml` : "";
  return (
    `Dextrosa ${fmtDose(input.dxPct!)} %${bag}, a ${fmtAmount(r.mlHour)} ml/h, IV, en infusión continua. ` +
    `(${fmtDose(input.mlKgDay!)} ml/kg/día = ${fmtAmount(r.mlDay)} ml en 24 h; ` +
    `flujo de glucosa ${fmtDose(Number(r.glucose.toFixed(2)))} mg/kg/min).`
  );
}

/** Volumen y flujo que ya están escritos en el PHP del ingreso. */
export function phpFrom(text: string): { mlKgDay: number | null; glucose: number | null } {
  const pick = (re: RegExp) => {
    const m = re.exec(text);
    return m ? parseAmount(m[1]!) : null;
  };
  return {
    mlKgDay: pick(/(\d+(?:[.,]\d+)?)\s*ml\/kg\/d[ií]a/i),
    glucose: pick(/(\d+(?:[.,]\d+)?)\s*mg\/kg\/min/i),
  };
}

/** Horas de las tomas a partir de la primera: cada 8 h desde las 6 → 6, 14 y 22. */
export function hoursFrom(first: number, every: string): number[] {
  const gap = Number(clean(every));
  if (!Number.isInteger(gap) || gap <= 0 || 24 % gap !== 0) return [first];
  return Array.from({ length: 24 / gap }, (_, i) => (first + i * gap) % 24);
}

// ---------------------------------------------------------------- Lo que falta

export type SheetPending = {
  /** «Antibióticos de primera línea, según protocolo»: falta decir cuál. */
  generic: string[];
  /** Cantidad de «_____» por completar. */
  blanks: number;
  noRoute: string[];
  /** Con dosis por kilo, sin la dosis final. */
  perKg: string[];
  /** Calculados con otro peso. */
  otherWeight: string[];
};

/** Avisos para antes de descargar. No bloquean: la hoja también se completa a mano. */
export function sheetPending(blocks: readonly SheetBlock[], weightG: number | null): SheetPending {
  const rows = blocks.flatMap((b) => b.rows);
  const seen = (r: SheetRow) => TEXT_KEYS.map((k) => clean(r[k])).join(" ");
  const short = (r: SheetRow) => {
    const n = clean(r.name);
    return n.length > 44 ? `${n.slice(0, 44).replace(/\s+\S*$/, "")}…` : n;
  };
  const isGeneric = (r: SheetRow) => /primera l[ií]nea|seg[uú]n protocolo/i.test(r.name);
  const all = rows.filter((r) => r.kind === "med" && clean(r.name));
  const meds = all.filter((r) => !isGeneric(r) && !/_{3,}/.test(seen(r)));
  const w = usableWeight(weightG) ? weightG : 1000;
  return {
    generic: all.filter(isGeneric).map(short),
    blanks: rows.reduce((n, r) => n + (seen(r).match(/_{3,}/g) ?? []).length, 0),
    noRoute: meds.filter((r) => !clean(r.route)).map(short),
    perKg: meds.filter((r) => doseProposal(r.detail, w, r.every)).map(short),
    otherWeight: rows
      .filter((r) => r.w && weightG && r.w !== weightG)
      .map((r) => short(r) || clean(r.label).replace(/:$/, "")),
  };
}

// ---------------------------------------------------------------- Qué cambió (auditoría)

const KEY_LABEL: Record<EditableKey, string> = {
  text: "indicación",
  name: "medicación",
  detail: "dosis / detalle",
  route: "vía",
  every: "cada (h)",
  obs: "observaciones",
};
const BLOCK_ROW: Record<BlockId, string> = {
  fen: "FEN",
  care: "Cuidados",
  resp: "Respiratorio",
  meds: "Medicación",
  exams: "Exámenes",
};
export const cellLabel = (key: EditableKey) => KEY_LABEL[key];
export const rowLabel = (block: Pick<SheetBlock, "id">, row: SheetRow, i: number) =>
  row.kind === "fen" ? row.label.replace(/:$/, "") : `${BLOCK_ROW[block.id]} ${i + 1}`;
const rowText = (r: SheetRow) =>
  [r.name, r.detail, r.text, r.route, r.every && `cada ${r.every}`, r.hours.join(", "), r.obs]
    .filter(Boolean)
    .join(" · ") || "vacío";

/** Cambios entre dos versiones de la hoja, un texto por cambio, para la bitácora. */
export function sheetChanges(before: readonly SheetBlock[], after: readonly SheetBlock[]): string[] {
  const out: string[] = [];
  for (const b of after) {
    const old = before.find((x) => x.id === b.id)?.rows ?? [];
    if (old.length !== b.rows.length) {
      // Con renglones agregados o quitados, se emparejan los iguales y se informa el resto.
      const left = old.map(rowText);
      const added = b.rows.map(rowText).filter((t) => {
        const i = left.indexOf(t);
        if (i >= 0) left.splice(i, 1);
        return i < 0;
      });
      if (left.length) out.push(...left.map((t) => `${BLOCK_ROW[b.id]} · quitado: ${t}`));
      if (added.length) out.push(...added.map((t) => `${BLOCK_ROW[b.id]} · agregado: ${t}`));
      if (!left.length && !added.length) out.push(`${BLOCK_ROW[b.id]} · renglones vacíos`);
      continue;
    }
    b.rows.forEach((r, i) => {
      const o = old[i]!;
      const name = rowLabel(b, r, i);
      for (const k of EDITABLE_KEYS)
        if (o[k] !== r[k]) out.push(`${name} · ${KEY_LABEL[k]}: ${o[k] || "vacío"} → ${r[k] || "vacío"}`);
      if (o.hours.join() !== r.hours.join())
        out.push(`${name} · horarios: ${o.hours.join(", ") || "vacío"} → ${r.hours.join(", ") || "vacío"}`);
    });
  }
  return out;
}

// ---------------------------------------------------------------- Encabezado y texto (Word)

export type SheetInfo = {
  name: string;
  caseNo: string;
  coverage: string;
  /** Fechas aaaa-mm-dd; vacías si no constan. */
  birth: string;
  date: string;
  sex: "F" | "M" | "";
  weightG: number | null;
  level: string;
  /** De dónde sale la hoja: ingreso firmado o borrador, quién la editó y con qué peso. */
  note: string;
  diagnoses: string[];
};

const BLANK = "_____";

/** La hoja como texto, un renglón por línea. Lo que falta queda para completar a mano. */
export function sheetText(info: SheetInfo, blocks: readonly SheetBlock[]): string {
  const cell = (v: string) => clean(v).replace(/\s*\n\s*/g, " ");
  const line = (r: SheetRow) =>
    [
      r.kind === "fen"
        ? `${cell(r.label)} ${cell(r.text)}`
        : r.kind === "med"
          ? [cell(r.name), cell(r.detail)].filter(Boolean).join(": ")
          : cell(r.text),
      r.route && `Vía ${r.route}`,
      r.every && (/^\d+$/.test(clean(r.every)) ? `Cada ${r.every} h` : r.every),
      r.hours.length && `Horarios: ${r.hours.map((h) => `${h} h`).join(", ")}`,
      r.obs && `Obs.: ${cell(r.obs)}`,
    ].filter((x, i) => i === 0 || x);
  const weight = info.weightG === null ? BLANK : `${info.weightG.toLocaleString("es-AR")} g`;
  const out = [
    "HOJA DE INDICACIONES",
    ...(info.note ? [info.note.split(" · ").join(". ")] : []),
    `Paciente: ${info.name || BLANK} | N.º de caso: ${info.caseNo || BLANK} | Obra social: ${info.coverage || BLANK}`,
    `Nacimiento: ${fmtDate(info.birth) || BLANK} | Sexo: ${info.sex || BLANK} | Peso: ${weight} | Fecha de indicación: ${fmtDate(info.date) || BLANK}`,
    `Nivel de cuidados: ${info.level || BLANK}`,
  ];
  for (const b of blocks) {
    const rows = b.rows.filter((r) => !isBlank(r));
    out.push("", b.title.toUpperCase());
    if (!rows.length) out.push("Sin indicaciones.");
    for (const r of rows) out.push(r.kind === "heading" ? cell(r.text) : `- ${line(r).join(" · ")}`);
  }
  out.push(
    "",
    "DIAGNÓSTICOS:",
    ...info.diagnoses.map((d) => `- ${d}`),
    "",
    "Indicó (firma y sello): ____________________",
    "Farmacia (firma y sello): ____________________",
  );
  return out.join("\n");
}
