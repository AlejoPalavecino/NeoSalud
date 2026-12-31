import type { Statistics, Tally } from "@/clinical-engine/statistics";
import { serviceOccupancy } from "@/clinical-engine/care-levels";
import {
  byGaTab,
  fmtFrac,
  infectionsTab,
  nutritionTab,
  pct,
  populationTab,
  respiratoryTab,
  type Bar,
  type CohortRecord,
} from "@/clinical-engine/stats-tabs";

// Pestañas de Estadísticas (maqueta statsTabHtml): barras, tablas con tricotomía y cuadros de valores.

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

function Bars({ items, total, tone }: { items: readonly Bar[]; total: number; tone?: string }) {
  const max = Math.max(1, ...items.map((x) => x.n));
  return (
    <div className="bars" role="list">
      {items.map((b) => (
        <div className="bar-row" role="listitem" key={b.label}>
          <span className="bar-label">{b.label}</span>
          <span className="bar-track" aria-hidden="true">
            <span
              className={`bar-fill${tone ? ` is-${tone}` : ""}`}
              style={{ width: `${b.n ? Math.max(2, (b.n / max) * 100) : 0}%` }}
            />
          </span>
          <span className="bar-val num">
            {b.n}
            {total > 0 && <span className="bar-pct"> {pct(b.n, total)}</span>}
            {b.note && <span className="bar-pct"> {b.note}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

function Kv({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <div className="kv-grid">
      {items.map(([k, v]) => (
        <div key={k}>
          <span>{k}</span>
          <strong className="num">{v}</strong>
        </div>
      ))}
    </div>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) => <p className="field-hint">{children}</p>;
const tallyText = (t: Tally) => (t.denom ? `${t.yes}/${t.denom} (${t.rate}%)` : "Sin evaluables");
const fracOf = (t: Tally) => fmtFrac({ yes: t.yes, of: t.denom });

function MorbidityTable({ st }: { st: Statistics }) {
  const rows: [string, Tally][] = [
    ["DBP (en < 32 sem)", st.dbp],
    ["ROP (cualquier estadio, en riesgo)", st.ropAny],
    ["ROP grave o tratada", st.ropSevere],
    ["HIV (cualquier grado)", st.hivAny],
    ["HIV grado III–IV", st.hivSevere],
    ["Enterocolitis necrotizante (NEC)", st.nec],
    ["Ductus arterioso persistente (DAP)", st.dap],
    ["Sepsis precoz (< 72 h)", st.earlySepsis],
    ["Sepsis tardía (> 72 h)", st.lateSepsis],
    ["IAAS (cualquier foco)", st.iaas],
  ];
  return (
    <div className="table-wrap">
      <table className="clinical-table">
        <thead>
          <tr>
            <th>Indicador</th>
            <th>Tasa (casos sobre bebés con el dato)</th>
            <th>Cómo se compone</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, m]) => {
            const tot = Math.max(1, m.yes + m.no + m.missing + m.na);
            return (
              <tr key={label} data-indicator={label}>
                <td>
                  <strong>{label}</strong>
                </td>
                <td className="num" style={{ whiteSpace: "nowrap" }}>
                  <strong>{tallyText(m)}</strong>
                </td>
                <td style={{ minWidth: 240 }}>
                  <div className="tri-bar" aria-hidden="true">
                    <div className="tri-seg-yes" style={{ width: `${(m.yes / tot) * 100}%` }} />
                    <div className="tri-seg-no" style={{ width: `${(m.no / tot) * 100}%` }} />
                    <div className="tri-seg-miss" style={{ width: `${(m.missing / tot) * 100}%` }} />
                    <div className="tri-seg-na" style={{ width: `${(m.na / tot) * 100}%` }} />
                  </div>
                  <div className="tri-legend num">
                    <span>
                      <i className="dot tri-seg-yes" />
                      Sí: {m.yes}
                    </span>
                    <span>
                      <i className="dot tri-seg-no" />
                      No: {m.no}
                    </span>
                    {m.missing > 0 && (
                      <span style={{ color: "var(--warn-ink)", fontWeight: 600 }}>
                        <i className="dot tri-seg-miss" />
                        Dato pendiente: {m.missing}
                      </span>
                    )}
                    {m.na > 0 && (
                      <span>
                        <i className="dot tri-seg-na" />
                        Fuera de riesgo: {m.na}
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function SummaryTab({ st }: { st: Statistics }) {
  return (
    <>
      <section className="ledger-bar">
        <div className="ledger-cell">
          <div className="ledger-label">Mortalidad (desenlace conocido)</div>
          <div className="ledger-value">{st.mortalityRate !== null ? `${st.mortalityRate}%` : "—"}</div>
          <div className="ledger-sub">
            {st.deceased} fallecido(s) sobre {st.knownOutcomeCount} con desenlace · {st.stillHosp} aún
            internados aparte
          </div>
        </div>
        <div className="ledger-cell">
          <div className="ledger-label">Bacteriemia / 1.000 días-catéter</div>
          <div className="ledger-value is-teal">{st.clabsiRate1000 ?? "—"}</div>
          <div className="ledger-sub">
            {st.clabsiEvents} evento(s) en {st.totalCatheterDays} días-catéter
          </div>
        </div>
        <div className="ledger-cell">
          <div className="ledger-label">NAV / 1.000 días-ventilador</div>
          <div className="ledger-value is-teal">{st.navRate1000 ?? "—"}</div>
          <div className="ledger-sub">
            {st.navEvents} evento(s) en {st.totalVentDays} días de VMC/VAFO
          </div>
        </div>
        <div className="ledger-cell">
          <div className="ledger-label">Lactancia exclusiva al alta</div>
          <div className="ledger-value">{pct(st.lmeAtDischarge, st.dischargedAliveCount)}</div>
          <div className="ledger-sub">
            {st.lmeAtDischarge} de {st.dischargedAliveCount} egresos vivos · estadía media {st.avgStay ?? "—"}{" "}
            d
          </div>
        </div>
      </section>
      <Panel
        title="Morbilidades"
        sub="Los bebés fuera de riesgo no entran en la cuenta; los que tienen el dato pendiente se informan aparte"
      >
        <MorbidityTable st={st} />
      </Panel>
    </>
  );
}

export function PopulationTab({
  data,
  occupancy,
}: {
  data: ReturnType<typeof populationTab>;
  /** Del servicio entero (no de la cohorte filtrada): internados hoy sobre las cunas del servicio. */
  occupancy: ReturnType<typeof serviceOccupancy>;
}) {
  const s = data.stays;
  return (
    <div className="stats-grid">
      <Panel
        title="Edad gestacional"
        sub={`${data.preterm} nacidos antes de las 37 semanas · EG conocida en ${data.knownGa} de ${data.n}`}
      >
        <Bars items={data.gaBins} total={data.knownGa} />
      </Panel>
      <Panel
        title="Peso al nacer"
        sub={`${data.micro} microprematuros (menos de 26 semanas o menos de 750 g) · peso conocido en ${data.knownWt} de ${data.n}`}
      >
        <Bars items={data.wtBins} total={data.knownWt} />
      </Panel>
      <Panel title="Desenlace" sub="Estado actual de la cohorte">
        <Bars items={data.outcome} total={data.n} />
      </Panel>
      <Panel title="Sexo y procedencia">
        <Bars items={data.sex} total={data.n} />
        <Bars items={data.origin} total={data.n} />
      </Panel>
      <Panel title="Estadía de los egresados" sub={`${s?.count ?? 0} egreso(s) en la cohorte`}>
        {s ? (
          <Kv
            items={[
              ["Media", `${s.mean.toFixed(1)} d`],
              ["Mediana", `${s.median} d`],
              ["Mínima", `${s.min} d`],
              ["Máxima", `${s.max} d`],
            ]}
          />
        ) : (
          <Hint>Sin egresos en la cohorte.</Hint>
        )}
      </Panel>
      <Panel title="Internados por nivel de cuidados" sub="Ocupación actual de los internados de la cohorte">
        <Bars items={data.sectors} total={0} />
        <p className="field-hint" style={{ marginTop: 10 }}>
          Ocupación del servicio: {occupancy.active} internados / {occupancy.beds} cunas
          {occupancy.pct === null ? "" : ` (${occupancy.pct} %)`}
        </p>
      </Panel>
      <Panel
        title="Días de internación por nivel de cuidados"
        sub={`${data.levels.totalDays} días-paciente en la cohorte (cantidad de días y porcentaje) · ${data.levels.moves} cambio(s) de nivel, ${data.levels.escalations} escalada(s)`}
      >
        <Bars items={data.levels.days} total={data.levels.totalDays} />
      </Panel>
      <Panel title="Aislamiento en internados" sub="Transversal: se indica en cualquier nivel de cuidados">
        {data.levels.isolated ? (
          <>
            <Bars items={data.levels.isolationByType} total={0} />
            <Hint>
              {data.levels.isolated} de {data.levels.activeCount} internados ·{" "}
              {data.levels.isolationByLevel.map((b) => `${b.n} en ${b.label}`).join(", ")}
            </Hint>
          </>
        ) : (
          <Hint>Ningún internado de la cohorte está en aislamiento.</Hint>
        )}
      </Panel>
    </div>
  );
}

export function RespiratoryTab({ data }: { data: ReturnType<typeof respiratoryTab> }) {
  return (
    <div className="stats-grid">
      <Panel
        title="Soporte recibido"
        sub={`Sobre ${data.withEvents} bebés con cronología respiratoria cargada; días: mediana entre quienes lo recibieron`}
      >
        <div className="table-wrap">
          <table className="clinical-table">
            <thead>
              <tr>
                <th>Soporte</th>
                <th>Recibió</th>
                <th>Días acumulados</th>
                <th>Mediana de días</th>
              </tr>
            </thead>
            <tbody>
              {data.supports.map((s) => (
                <tr key={s.label}>
                  <td>
                    <strong>{s.label}</strong>
                  </td>
                  <td className="num">{fmtFrac(s.received)}</td>
                  <td className="num">{s.days} d</td>
                  <td className="num">{s.median !== null ? `${s.median} d` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Surfactante y cronologías">
        <Kv
          items={[
            ["Recibió surfactante", fmtFrac(data.surfactant)],
            ["Cronología completa al corte", fmtFrac(data.complete)],
            ["FiO₂ máx. 24 h (mediana)", data.fio2Median ? `${data.fio2Median}%` : "—"],
          ]}
        />
      </Panel>
      <Panel title="Clasificación de DBP (Jensen, calculada)" sub={`Menores de 32 semanas: ${data.dbpPop}`}>
        {data.dbpPop ? (
          <Bars items={data.jensen} total={data.dbpPop} />
        ) : (
          <Hint>Sin menores de 32 semanas en la cohorte.</Hint>
        )}
      </Panel>
    </div>
  );
}

export function InfectionsTab({ data, st }: { data: ReturnType<typeof infectionsTab>; st: Statistics }) {
  const none = <Hint>Sin episodios en la cohorte.</Hint>;
  return (
    <div className="stats-grid">
      <Panel title="Tasas" sub="Por bebé con el dato y por días de exposición">
        <Kv
          items={[
            ["Sepsis precoz", fracOf(st.earlySepsis)],
            ["Sepsis tardía", fracOf(st.lateSepsis)],
            ["IAAS (cualquier foco)", fracOf(st.iaas)],
            ["Bacteriemia / 1.000 días-catéter", st.clabsiRate1000 ?? "—"],
            ["NAV / 1.000 días-ventilador", st.navRate1000 ?? "—"],
            ["Episodios de IAAS", data.episodes],
          ]}
        />
      </Panel>
      <Panel title="IAAS por cuadro clínico" sub={`${data.episodes} episodio(s)`}>
        {data.episodes ? <Bars items={data.syndromes} total={data.episodes} /> : none}
      </Panel>
      <Panel title="Gérmenes aislados en IAAS" sub="Lista cerrada compartida con la sepsis precoz">
        {data.episodes ? <Bars items={data.germs} total={0} /> : none}
      </Panel>
      <Panel title="Gérmenes de la sepsis precoz">
        {data.earlyGerms.length ? (
          <Bars items={data.earlyGerms} total={0} />
        ) : (
          <Hint>Sin sepsis precoz con germen aislado.</Hint>
        )}
      </Panel>
      <Panel title="Antibióticos más usados en IAAS" sub="Antibiótico 1 y 2 de cada episodio">
        {data.episodes ? <Bars items={data.antibiotics} total={0} /> : none}
      </Panel>
    </div>
  );
}

export function NutritionTab({ data, st }: { data: ReturnType<typeof nutritionTab>; st: Statistics }) {
  const dd = (x: number | null) => (x === null ? "—" : String(x));
  return (
    <div className="stats-grid">
      <Panel title="Hitos nutricionales" sub="Medianas en día de vida, entre quienes alcanzaron el hito">
        <Kv
          items={[
            ["Recibió parenteral", fmtFrac(data.parenteral)],
            [
              "Días de parenteral (mediana)",
              data.nptDaysMedian !== null ? `${dd(data.nptDaysMedian)} d` : "—",
            ],
            ["Inicio enteral (mediana)", dd(data.enteralStartMedian)],
            ["100 cc/kg/día (mediana)", dd(data.day100ccMedian)],
            ["Inició con leche materna", fmtFrac(data.humanMilk)],
            ["Fortificación", fmtFrac(data.fortification)],
          ]}
        />
      </Panel>
      <Panel
        title="Crecimiento"
        sub="Ganancia de peso entre el control de 14 y el de 28 días (método exponencial)"
      >
        {data.gains ? (
          <Kv
            items={[
              ["Bebés con el dato", data.gains.count],
              ["Mediana", `${dd(data.gains.median)} g/kg/día`],
              ["Menos de 15 g/kg/día", fmtFrac(data.gains.under15)],
            ]}
          />
        ) : (
          <Hint>Sin evaluaciones nutricionales a los 28 días en la cohorte.</Hint>
        )}
      </Panel>
      <Panel title="Alimentación al alta" sub={`${data.aliveCount} egresos vivos`}>
        {data.aliveCount ? (
          <Bars items={data.feeding} total={data.aliveCount} />
        ) : (
          <Hint>Sin egresos vivos en la cohorte.</Hint>
        )}
      </Panel>
      <Panel title="Enterocolitis y perforación">
        <Kv
          items={[
            ["NEC", fracOf(st.nec)],
            ["NEC con cirugía", data.necSurgery],
            ["Perforación espontánea", fmtFrac(data.sip)],
          ]}
        />
      </Panel>
    </div>
  );
}

export function ByGaTab({ data }: { data: ReturnType<typeof byGaTab> }) {
  const cols: [string, (s: Statistics) => string][] = [
    [
      "Mortalidad",
      (s) => (s.knownOutcomeCount ? `${s.deceased}/${s.knownOutcomeCount} (${s.mortalityRate}%)` : "—"),
    ],
    ["DBP", (s) => fracOf(s.dbp)],
    ["HIV III–IV", (s) => fracOf(s.hivSevere)],
    ["NEC", (s) => fracOf(s.nec)],
    ["ROP grave", (s) => fracOf(s.ropSevere)],
    ["Sepsis tardía", (s) => fracOf(s.lateSepsis)],
    ["Estadía media", (s) => (s.avgStay !== null ? `${s.avgStay} d` : "—")],
  ];
  return (
    <Panel
      title="Morbilidad por grupo de edad gestacional"
      sub="Cada celda: casos sobre bebés del grupo con el dato. Los grupos sin evaluables muestran «Sin evaluables»"
    >
      <div className="table-wrap">
        <table className="clinical-table stats-cross">
          <thead>
            <tr>
              <th>Grupo</th>
              <th>Bebés</th>
              {cols.map(([l]) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.groups.map((g) => (
              <tr key={g.label}>
                <th scope="row">{g.label}</th>
                <td className="num">{g.n}</td>
                {cols.map(([l, f]) => (
                  <td key={l} className="num">
                    {g.n ? f(g.stats) : "—"}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="row-total">
              <th scope="row">Total</th>
              <td className="num">{data.total.n}</td>
              {cols.map(([l, f]) => (
                <td key={l} className="num">
                  {f(data.total.stats)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export type { CohortRecord };
