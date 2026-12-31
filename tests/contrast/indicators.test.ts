import { describe, expect, it } from "vitest";
import {
  buildModel,
  CARDS,
  changeOf,
  computeIndicators,
  DEFINITIONS,
  monthsOf,
  periodOf,
  previousOf,
  type BirthRecord,
  type IndicatorFilters,
  type PeriodKind,
} from "@/clinical-engine/indicators";
import { prepareLikeApp } from "./maqueta";
import { maqueta, preparedPatients, toRecord } from "./records";

// Contraste con la maqueta (maqueta/indicators.js): los mismos indicadores en la cohorte ficticia y el
// libro de nacimientos de junio a noviembre de 2026, para cada mes, período y filtro.

/* eslint-disable @typescript-eslint/no-explicit-any */
const TODAY = "2026-11-22";
const IND = maqueta.indicators;
const patients = preparedPatients().map((p) => prepareLikeApp(maqueta, p));
const receptions: any[] = [
  ...maqueta.cohort.generateReceptions(patients),
  ...maqueta.cohort.generateReceptionHistory(patients),
];
const births: BirthRecord[] = receptions.map((r) => ({
  id: r.id,
  date: r.date,
  destination: r.destination,
  values: r.f,
  admissionCode: r.patientId || null,
  status28: r.status28?.state || null,
  deathDate: r.status28?.deathDate || null,
}));
const BEDS = [
  { from: null, beds: 12 },
  { from: "2026-10-10", beds: 7 },
];
const theirs = IND.build({
  patients,
  receptions,
  beds: BEDS.map((b) => ({ from: b.from ?? "", beds: b.beds })),
  today: TODAY,
});
const mine = buildModel({ records: patients.map(toRecord), births, beds: BEDS, today: TODAY });

const FILTERS: IndicatorFilters[] = [
  {},
  { origin: "in" },
  { origin: "out" },
  { ga: "<32" },
  { weight: ">=2500" },
];
const KINDS: PeriodKind[] = ["month", "ytd", "r12"];
/** Número, casos y motivo: lo que se ve. */
const seen = (x: any) => ({
  value: x.value,
  n: x.n,
  d: x.d,
  unit: x.unit,
  why: x.why,
  missing: x.missing ?? 0,
});
const SINGLE =
  "R01 R04 R13 R19 R25 R26 I01 I02 I03 I09 A01 A02 A03 A04 A05 A06 A07 A10 M01 M03 M04 M05 M09 M13 O01 O04 O05 O06 O08 O09 O10 O12 C03 C13 C15".split(
    " ",
  );

describe("contraste con la maqueta: Tablero", () => {
  it("mismos meses, eventos y nacidos sin registrar", () => {
    expect(monthsOf(mine)).toEqual(IND.monthsOf(theirs));
    expect(mine.births.map((b) => b.event)).toEqual(theirs.births.map((b: any) => b.event));
    expect(mine.bookGap).toBe(theirs.eps.filter((e: any) => e.inborn && e.first && !e.rec).length);
  });

  it.each(FILTERS.map((f) => [JSON.stringify(f), f] as const))("filtros %s", (_n, f) => {
    let compared = 0;
    for (const ym of monthsOf(mine))
      for (const kind of KINDS) {
        const per = periodOf(mine, kind, ym);
        expect(per).toEqual(IND.periodOf(theirs, kind, ym));
        expect(previousOf(mine, per)).toEqual(IND.previousOf(theirs, per));
        const a = computeIndicators(mine, per, f) as any;
        const b = IND.compute(theirs, per, f);
        for (const k of SINGLE) {
          expect(seen(a[k]), `${k} · ${kind} ${ym}`).toEqual(seen(b[k]));
          compared++;
        }
        for (const k of ["I08cuts", "M07", "C01", "C09"])
          expect(a[k].map((x: any) => [x.label, seen(x)])).toEqual(b[k].map((x: any) => [x.label, seen(x)]));
        for (const k of ["I07", "I08", "C12"])
          expect([a[k].rows.map(seen), a[k].known, a[k].missing]).toEqual([
            b[k].rows.map(seen),
            b[k].known,
            b[k].missing,
          ]);
        expect(a.I10).toEqual(b.I10);
        expect([a.R01.events, a.I01.episodes, a.A10.median, a.R25.low, a.R25.high]).toEqual([
          b.R01.events ?? 0,
          b.I01.episodes,
          b.A10.median,
          b.R25.low ?? 0,
          b.R25.high ?? 0,
        ]);
        expect([a.C13.babies, a.C15.babies, a.C15.cua, a.O06.day]).toEqual([
          b.C13.babies,
          b.C15.babies,
          b.C15.cua,
          b.O06.day ?? a.O06.day,
        ]);
        expect(a.daily.map((x: any) => [x.date, x.close, x.beds])).toEqual(
          b.daily.map((x: any) => [x.date, x.close, x.beds]),
        );
        expect(a.cohort.map((r: any) => r.code)).toEqual(b.cohort.map((p: any) => p.id));
        expect(changeOf(a.O05, a.M01)).toEqual(IND.change(b.O05, b.M01));
      }
    expect(compared).toBeGreaterThan(500);
  });

  it("mismas tarjetas y definiciones", () => {
    expect(CARDS).toEqual(IND.CARDS);
    expect(DEFINITIONS).toEqual(IND.DEFS);
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
