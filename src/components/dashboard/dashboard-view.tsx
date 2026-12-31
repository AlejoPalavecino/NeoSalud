import Link from "next/link";
import { fmtDate } from "@/clinical-engine/format";
import {
  CARDS,
  changeOf,
  computeIndicators,
  DEFINITIONS,
  isFiltered,
  isoOf,
  monthsOf,
  periodOf,
  previousOf,
  type CardCode,
  type Indicator,
  type IndicatorModel,
  type Indicators,
} from "@/clinical-engine/indicators";
import { computeStatistics } from "@/clinical-engine/statistics";
import { dashboardSearch, type DashboardQuery } from "@/server/stats/dashboard-query";
import { CensusChart, Columns, Details, HBars, Legend, PlainTable, Stacked, WeightByGa } from "./charts";
import { DashboardFilters } from "./dashboard-filters";
import { f1, fmtCases, fmtChange, fmtValue, monthName, monthOf, plural, rangeText } from "./text";

// Tablero de indicadores (docs/17 PED-66; maqueta/dashboard.js): 12 tarjetas, los 6 paneles que eligió el
// médico y uno de morbilidad. Los números salen de clinical-engine/indicators.ts.

/** Indicadores que van como renglón: los que son un solo número. */
type RowCode = {
  [K in keyof Indicators]: Indicators[K] extends Indicator ? K : never;
}[keyof Indicators];

const joined = (...parts: (string | false)[]) => parts.filter(Boolean).join(" · ");

function Panel({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">{title}</h2>
          {sub && <p className="panel-sub">{sub}</p>}
        </div>
      </div>
      <div className="panel-body">{children}</div>
    </section>
  );
}

type Row = { label: string; cur: Indicator; prev?: Indicator | null; note?: string };

/** Un indicador por renglón: valor, casos y cambio. Lo que falta va debajo del nombre. */
function Rows({ list, compare }: { list: Row[]; compare: boolean }) {
  return (
    <div className="table-wrap">
      <table className="db-table">
        <thead>
          <tr>
            <th scope="col">Indicador</th>
            <th scope="col">Valor</th>
            <th scope="col">Casos</th>
            {compare && <th scope="col">Cambio</th>}
          </tr>
        </thead>
        <tbody>
          {list.map(({ label, cur, prev, note }) => (
            <tr key={label}>
              <th scope="row">
                {label}
                {!!cur.missing && <span>{cur.missing} sin dato</span>}
                {note && <span>{note}</span>}
              </th>
              <td className="num">
                <strong>{fmtValue(cur)}</strong>
              </td>
              <td className="num">
                {cur.value === null
                  ? cur.why.startsWith("No hay")
                    ? "sin casos"
                    : "no corresponde"
                  : fmtCases(cur)}
              </td>
              {compare && <td className="num">{fmtChange(changeOf(cur, prev))}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Renglones chicos de cada tarjeta: casos, faltantes y el dato de 12 meses cuando el mes tiene pocos. */
function cardNotes(
  code: CardCode,
  c: Indicators,
  kind: DashboardQuery["kind"],
  ytd: Indicators,
  r12: Indicators,
) {
  const x = c[code];
  if (x.value === null) return [x.why];
  const year = (k: "M01" | "M03" | "A07") =>
    kind !== "r12" && r12[k].value !== null && `12 meses: ${fmtValue(r12[k])} (${fmtCases(r12[k])})`;
  const notes: Record<CardCode, (string | false)[]> = {
    R01: [
      plural(c.R01.events, "parto o cesárea", "partos o cesáreas"),
      kind !== "ytd" && ytd.R01.value !== null && `En el año: ${fmtValue(ytd.R01)}`,
    ],
    I01: [plural(c.I01.episodes, "episodio de internación", "episodios de internación")],
    O01: [`Censo promedio: ${fmtValue(c.O04)} por día`],
    O05: [`${fmtCases(c.O05)} días-cama`],
    A10: [`Mediana: ${f1(c.A10.median ?? 0)} días · ${plural(c.A10.d, "egreso", "egresos")}`],
    O10: [`${plural(c.O10.n ?? 0, "egreso", "egresos")} en ${f1(c.O10.d ?? 0)} camas`],
    C03: [`UCI ${fmtValue(c.C01[0]!)} · UTI ${fmtValue(c.C01[1]!)}`],
    C13: [plural(c.C13.babies, "bebé", "bebés")],
    C15: [
      plural(c.C15.babies, "bebé", "bebés"),
      `Arterial umbilical aparte: ${plural(c.C15.cua, "día", "días")}`,
    ],
    M01: [fmtCases(c.M01), year("M01")],
    M03: [fmtCases(c.M03), !!c.M03.provisional && "Provisional", year("M03")],
    A07: [fmtCases(c.A07), !!c.A07.provisional && "Provisional", year("A07")],
  };
  return notes[code].filter((s): s is string => !!s);
}

function Morbidity({ cohort, today }: { cohort: Indicators["cohort"]; today: string }) {
  const st = computeStatistics(cohort, {}, today);
  const tally = (label: string, t: typeof st.iaas, note?: string): Row => ({
    label,
    note,
    cur: {
      value: t.denom ? t.rate : null,
      n: t.yes,
      d: t.denom,
      unit: "pct",
      why: "No hay casos evaluables",
      missing: t.missing,
    },
  });
  const perDays = (label: string, n: number, d: number, note: string): Row => ({
    label,
    note,
    cur: { value: d ? (n / d) * 1000 : null, n, d, unit: "mil", why: "No hay días en el período" },
  });
  return (
    <Rows
      compare={false}
      list={[
        tally("Infección asociada al cuidado (IAAS)", st.iaas),
        perDays(
          "Infección asociada a catéter",
          st.clabsiEvents,
          st.totalCatheterDays,
          "Por mil días-catéter",
        ),
        perDays(
          "Neumonía asociada a ventilación (NAVM)",
          st.navEvents,
          st.totalVentDays,
          "Por mil días de ventilación",
        ),
        tally("Displasia broncopulmonar (DBP)", st.dbp, "En menores de 32 semanas"),
        tally("ROP, cualquier estadio", st.ropAny, "En bebés con riesgo"),
        tally("ROP grave o tratada", st.ropSevere),
      ]}
    />
  );
}

export function DashboardView({
  model,
  q,
  bedPeriods,
}: {
  model: IndicatorModel;
  q: DashboardQuery;
  /** Cuántas cantidades de camas hay cargadas, y la del principio. */
  bedPeriods: { count: number; first: number };
}) {
  const months = monthsOf(model);
  const filters = { origin: q.origin, ga: q.ga, weight: q.weight };
  const filtered = isFiltered(filters);
  const at = (kind: DashboardQuery["kind"], ym = q.ym) =>
    computeIndicators(model, periodOf(model, kind, ym), filters);
  const per = periodOf(model, q.kind, q.ym);
  const before = previousOf(model, per);
  const c = computeIndicators(model, per, filters);
  const p = before ? computeIndicators(model, before, filters) : null;
  const ytd = q.kind === "ytd" ? c : at("ytd");
  const r12 = q.kind === "r12" ? c : at("r12");
  const series = months
    .filter((m) => m <= q.ym)
    .slice(0, 12)
    .reverse();
  const byMonth = series.map((m) => at("month", m));
  const trend = byMonth.map((m): Indicator => m[q.card]);
  const [, cardLabel, cardFormula] = CARDS.find(([k]) => k === q.card)!;
  const compare = p !== null;
  const row = (label: string, k: RowCode, note = ""): Row => ({ label, cur: c[k], prev: p?.[k], note });
  const href = (patch: Partial<DashboardQuery>) => `/tablero${dashboardSearch(q, months[0]!, patch)}`;
  const strata = c.M07.filter((x) => x.value !== null);
  const gap = model.bookGap;

  return (
    <>
      <DashboardFilters q={q} months={months}>
        <p className="db-period">
          <strong>{rangeText(per)}</strong>
          {per.partial && ` (${monthOf(q.ym)} sigue en curso)`}.{" "}
          {per.clipped && "Antes no hay datos cargados. "}
          {before
            ? `Los cambios comparan con ${rangeText(before)}.`
            : "Sin un período anterior completo para comparar."}
          {filtered && (
            <>
              {" "}
              <Link
                className="link-btn"
                href={href({ origin: "all", ga: "all", weight: "all" })}
                scroll={false}
              >
                Quitar filtros
              </Link>
            </>
          )}
        </p>
      </DashboardFilters>

      {gap > 0 && (
        <p className="alert alert-warn mb-4" role="note">
          <strong>
            {gap === 1
              ? "Un bebé nacido acá no figura en Recepciones."
              : `${gap} bebés nacidos acá no figuran en Recepciones.`}
          </strong>{" "}
          {gap === 1
            ? "No cuenta como nacido vivo hasta que se cargue."
            : "No cuentan como nacidos vivos hasta que se carguen."}
        </p>
      )}

      <div className="db-cards">
        {CARDS.map(([k, label]) => {
          const change = fmtChange(changeOf(c[k], p?.[k]));
          return (
            <Link
              key={k}
              className="db-card"
              href={href({ card: k })}
              scroll={false}
              aria-current={k === q.card ? "true" : undefined}
            >
              <span className="db-card-label">{label}</span>
              <span className="db-card-value">{fmtValue(c[k])}</span>
              {cardNotes(k, c, q.kind, ytd, r12).map((s) => (
                <span className="db-card-sub" key={s}>
                  {s}
                </span>
              ))}
              {change && <span className="db-card-delta">{change}</span>}
            </Link>
          );
        })}
      </div>

      <Panel title={`${cardLabel}, mes a mes`} sub={`${cardFormula}. Tocá otra tarjeta para ver la suya`}>
        <Columns
          months={series}
          series={[{ label: "", cls: "db-s1", values: trend }]}
          caption={
            per.partial ? `${monthName(q.ym)}: hasta el día ${Number(isoOf(per.to).slice(8))}` : undefined
          }
        />
        <Details label="Ver los números">
          <PlainTable
            head={["Mes", "Valor", "Casos"]}
            rows={series.map((m, i) => [monthName(m), fmtValue(trend[i]!), fmtCases(trend[i]!)])}
          />
        </Details>
      </Panel>

      <div className="db-panels">
        <div>
          <Panel title="Nacimientos y recepción" sub="Recién nacidos vivos en el hospital">
            <Rows
              compare={compare}
              list={[
                row("Cesáreas, por evento obstétrico", "R04"),
                row("VPP al nacer", "R13"),
                row("Recepción crítica", "R19", "Intubación, compresiones o adrenalina"),
                row(
                  "Normotermia al ingreso a Neo",
                  "R25",
                  c.R25.value === null
                    ? ""
                    : `Menos de 36,5 °C: ${c.R25.low} · más de 37,5 °C: ${c.R25.high}`,
                ),
                row("Temperatura registrada", "R26"),
              ]}
            />
          </Panel>

          <Panel title="Flujo de pacientes" sub="Ingresos y egresos de Neonatología">
            <Legend
              items={[
                ["db-s1", "Ingresos"],
                ["db-s2", "Egresos"],
              ]}
            />
            <Columns
              months={series}
              series={[
                {
                  label: "Ingresos",
                  cls: "db-s1",
                  values: byMonth.map((m) => ({ ...m.I01, value: m.I01.episodes, d: null })),
                },
                { label: "Egresos", cls: "db-s2", values: byMonth.map((m) => m.A01) },
              ]}
            />
            <Rows
              compare={compare}
              list={[
                row("Egresos", "A01"),
                row("Altas a domicilio", "A02"),
                row("Pases a otro servicio", "A03"),
                row("Traslados a otra institución", "A04"),
                row("Traslados por límite terapéutico", "A05"),
                row("Traslados por falta de capacidad", "A06", "Cama, equipo o personal"),
              ]}
            />
            {c.A04.reasons.length > 0 && (
              <>
                <h3 className="db-sub">Motivos de traslado</h3>
                <HBars
                  list={c.A04.reasons.map(({ label, n }) => ({ label, n, d: null, value: n, unit: "n" }))}
                />
              </>
            )}
          </Panel>

          <Panel
            title="Cuidados y soporte"
            sub={`${plural(c.O01.value ?? 0, "día-paciente", "días-paciente")}. Cada día cuenta el nivel más alto`}
          >
            {c.C03.value === null ? (
              <p className="field-hint">{c.C03.why}</p>
            ) : (
              <Stacked parts={c.C01} classes={["db-o1", "db-o2", "db-o3"]} />
            )}
            {c.C03.missing > 0 && (
              <p className="field-hint">{plural(c.C03.missing, "día", "días")} sin nivel cargado</p>
            )}
            <h3 className="db-sub">Días con cada soporte</h3>
            <p className="field-hint">Un día puede tener varios: no se suman.</p>
            <HBars list={c.C09.map((x) => ({ ...x, text: plural(x.n ?? 0, "día", "días") }))} />
            {c.C09.some((x) => x.missing) && (
              <p className="field-hint">
                Hay drogas vasoactivas sin «Último día con DVA»: se cuenta solo el día cargado.
              </p>
            )}
            <h3 className="db-sub">Soporte respiratorio más intenso de cada día</h3>
            <HBars full list={c.C12.rows.filter((x) => x.n || !["ECMO", "VAFO"].includes(x.id))} />
            {c.C12.missing > 0 && (
              <p className="field-hint">
                {plural(c.C12.missing, "día", "días")} de atención sin soporte registrado, aparte.
              </p>
            )}
          </Panel>

          <Panel title="Morbilidad" sub="Bebés ingresados en el período; los mismos cálculos de Estadísticas">
            <Morbidity cohort={c.cohort} today={isoOf(model.today)} />
          </Panel>
        </div>

        <div>
          <Panel title="Demanda y perfil neonatal" sub="Bebés con su primer ingreso en el período">
            <Rows
              compare={compare}
              list={[
                row("Nacidos acá que se internaron", "I02"),
                row(
                  "Nacidos acá, sobre los ingresos",
                  "I03",
                  c.I03.value === null ? "" : `Nacidos afuera: ${c.I03.outborn}`,
                ),
                row("Microprematuros", "I09", "Menos de 26 semanas o menos de 750 g"),
              ]}
            />
            <h3 className="db-sub">
              Por edad gestacional{c.I07.missing ? ` (${c.I07.missing} sin dato)` : ""}
            </h3>
            <HBars full list={c.I07.rows} />
            <h3 className="db-sub">Por peso al nacer{c.I08.missing ? ` (${c.I08.missing} sin dato)` : ""}</h3>
            <HBars full list={c.I08.rows} />
            {c.I08.known > 0 && (
              <p className="field-hint">
                Acumulados:{" "}
                {c.I08cuts.map((x) => `${x.label.toLowerCase()}, ${fmtValue(x)} (${f1(x.n ?? 0)})`).join(
                  "; ",
                )}
                .
              </p>
            )}
            <Details label="Ver peso y edad gestacional juntos">
              <WeightByGa m={c.I10} />
            </Details>
          </Panel>

          <Panel
            title="Capacidad y saturación"
            sub={
              bedPeriods.count > 1
                ? "Con las camas operativas de cada fecha, cargadas en Configuración"
                : `${plural(bedPeriods.first, "cama", "camas")} en todo el período. Si cambiaron, cargalo en Configuración`
            }
          >
            {filtered ? (
              <p className="field-hint">{c.O05.why}. Quitá los filtros para verla.</p>
            ) : (
              <>
                <Legend
                  items={[
                    ["db-s1", "Pacientes al cierre del día"],
                    ["db-dash", "Camas operativas"],
                  ]}
                />
                <CensusChart daily={c.daily} />
              </>
            )}
            <Rows
              compare={compare}
              list={[
                row("Censo promedio", "O04"),
                row("Ocupación del día más cargado", "O06", c.O06.day ? fmtDate(c.O06.day) : ""),
                row("Días con la unidad llena", "O08"),
                row("Días con sobreocupación", "O09"),
                row(
                  "Días libres de cada cama entre bebés",
                  "O12",
                  c.O12.value !== null && c.O12.value < 0
                    ? "Negativo: más días-paciente que camas. Revisar la capacidad cargada"
                    : "",
                ),
              ]}
            />
            {!filtered && (
              <Details label="Ver día por día">
                <PlainTable
                  head={["Día", "Pacientes al cierre", "Camas"]}
                  rows={c.daily.map((d) => [fmtDate(d.date), String(d.close), String(d.beds ?? "—")])}
                />
              </Details>
            )}
          </Panel>

          <Panel title="Resultados y mortalidad" sub="Con pocos casos conviene mirar 12 meses">
            <Rows
              compare={compare}
              list={[
                row("Neonatal precoz (menos de 7 días)", "M04"),
                row("Neonatal tardía (7 a 27 días)", "M05"),
                row(
                  "Vivos al alta a domicilio",
                  "M09",
                  joined(
                    c.M09.stillIn > 0 && `${c.M09.stillIn} siguen internados`,
                    c.M09.moved > 0 && `${c.M09.moved} en otro servicio u hospital`,
                  ),
                ),
                row(
                  "Seguimiento a 28 días",
                  "M13",
                  joined(
                    c.M13.pending > 0 && `${c.M13.pending} todavía no los cumplen`,
                    c.M13.unknown > 0 && `${c.M13.unknown} sin responder`,
                  ),
                ),
              ]}
            />
            {c.M03.value !== null && c.M03.provisional && (
              <p className="field-hint">
                <strong>Mortalidad neonatal provisional:</strong> es el mínimo observado hasta completar el
                seguimiento a 28 días. Se responde en Recepciones.
              </p>
            )}
            <h3 className="db-sub">Mortalidad neonatal por peso y edad gestacional</h3>
            {strata.length ? (
              <PlainTable
                head={["Grupo", "Por mil", "Casos"]}
                rows={strata.map((x) => [x.label, f1(x.value!), fmtCases(x)])}
              />
            ) : (
              <p className="field-hint">{c.M03.why || "No nacieron bebés de estos grupos en el período"}.</p>
            )}
          </Panel>
        </div>
      </div>

      <section className="panel">
        <div className="panel-body">
          <Details label="Cómo se calcula cada indicador">
            <div className="table-wrap">
              <table className="clinical-table db-plain">
                <thead>
                  <tr>
                    <th scope="col">Código</th>
                    <th scope="col">Indicador</th>
                    <th scope="col">Fórmula</th>
                  </tr>
                </thead>
                <tbody>
                  {DEFINITIONS.map(([code, label, formula]) => (
                    <tr key={code}>
                      <td className="mono">{code}</td>
                      <th scope="row">{label}</th>
                      <td>{formula}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="field-hint">
              Si el denominador es cero se muestra «—», nunca 0 %. Lo que falta cargar se informa aparte. Los
              cambios de porcentajes van en puntos.
            </p>
          </Details>
        </div>
      </section>
    </>
  );
}
