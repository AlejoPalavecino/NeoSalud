import { fmtDate } from "@/clinical-engine/format";
import { GA_GROUPS, WT_BANDS, type Indicator, type Indicators } from "@/clinical-engine/indicators";
import { f1, fmtCases, fmtValue, monthName, monthOf, plural } from "./text";

// Gráficos y tablas del Tablero, sin librerías (portados de maqueta/dashboard.js). Cada marca lleva su
// texto en data-tip y aria-label; los colores y su validación están en maqueta.css, «Tablero».

const tip = (text: string) => ({ tabIndex: 0, role: "img", "data-tip": text, "aria-label": text });

export function Legend({ items }: { items: readonly (readonly [cls: string, label: string])[] }) {
  return (
    <ul className="db-legend">
      {items.map(([cls, label]) => (
        <li key={label}>
          <i className={cls} />
          {label}
        </li>
      ))}
    </ul>
  );
}

export function Details({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="db-more">
      <summary>{label}</summary>
      {children}
    </details>
  );
}

export function PlainTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="table-wrap">
      <table className="clinical-table db-plain">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first}>
              <th scope="row">{first}</th>
              {rest.map((c, i) => (
                <td key={i} className="num">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Bar = Pick<Indicator, "value" | "unit" | "n" | "d"> & { label: string; text?: string };

/** Barras horizontales de una sola serie. El largo es sobre 100 % (`full`) o sobre el valor más grande. */
export function HBars({ list, full = false }: { list: Bar[]; full?: boolean }) {
  if (list.length && list.every((x) => x.d === 0))
    return <p className="field-hint">Sin casos en el período.</p>;
  const max = full ? 100 : Math.max(1, ...list.map((x) => x.value ?? 0));
  return (
    <div className="db-bars">
      {list.map((x) => {
        const value = fmtValue({ ...x, why: "" });
        const cases = x.d ? ` (${f1(x.n ?? 0)} de ${f1(x.d)})` : "";
        return (
          <div className="db-bar" key={x.label} {...tip(`${x.label}: ${value}${cases}`)}>
            <span>{x.label}</span>
            <span className="db-track">
              <i style={{ width: `${(100 * (x.value ?? 0)) / max}%` }} />
            </span>
            <span className="num">{x.text ?? (x.d === null ? value : `${f1(x.n ?? 0)} · ${value}`)}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Columnas por mes: una o dos series con el mismo eje. */
export function Columns({
  months,
  series,
  caption,
}: {
  months: string[];
  series: { label: string; cls: string; values: Indicator[] }[];
  caption?: string;
}) {
  const max = Math.max(0, ...series.flatMap((s) => s.values.map((v) => v.value ?? 0))) || 1;
  return (
    <figure className="db-cols-wrap">
      <div className="db-cols">
        {months.map((ym, i) => (
          <div className="db-col" key={ym}>
            <div className="db-col-bars">
              {series.map((s) => {
                const v = s.values[i]!;
                const cases = v.value !== null && v.d ? fmtCases(v) : "";
                const label = `${s.label ? `${s.label}, ` : ""}${monthName(ym)}: ${v.value === null ? v.why : fmtValue(v)}${cases ? ` (${cases})` : ""}`;
                return (
                  <div className="db-col-one" key={s.cls} {...tip(label)}>
                    <span className="db-col-v num">
                      {v.value === null ? "—" : f1(v.value, v.unit === "turn" ? 2 : 1)}
                    </span>
                    <i className={s.cls} style={{ height: `${(100 * (v.value ?? 0)) / max}%` }} />
                  </div>
                );
              })}
            </div>
            <span className="db-col-x">{monthOf(ym).slice(0, 3)}</span>
          </div>
        ))}
      </div>
      {caption && <figcaption className="field-hint">{caption}</figcaption>}
    </figure>
  );
}

type Day = Indicators["daily"][number];

/** Pacientes al cierre de cada día contra las camas operativas. */
export function CensusChart({ daily }: { daily: Day[] }) {
  const last = daily.at(-1);
  if (!last) return null;
  const W = 1000;
  const H = 200;
  const top = Math.max(1, ...daily.map((d) => Math.max(d.close, d.beds ?? 0))) + 1;
  const x = (i: number) => ((i * W) / daily.length).toFixed(1);
  const y = (v: number) => (H - (v * H) / top).toFixed(1);
  // Trazo escalonado: cada día vale de punta a punta. Un día sin dato corta la línea.
  const step = (get: (d: Day) => number | null) =>
    daily
      .map((d, i) => {
        const v = get(d);
        const linked = i > 0 && get(daily[i - 1]!) !== null;
        return v === null ? "" : `${linked ? "L" : "M"}${x(i)} ${y(v)}H${x(i + 1)}`;
      })
      .join("");
  const line = step((d) => d.close);
  const ticks = [...new Set([0, Math.round(top / 2), top])];
  const beds = (d: Day) =>
    d.beds === null ? "camas sin cargar" : plural(d.beds, "cama operativa", "camas operativas");
  return (
    <div className="db-line">
      <div className="db-line-y">
        {ticks.map((v) => (
          <span className="num" key={v} style={{ bottom: `${(100 * v) / top}%` }}>
            {v}
          </span>
        ))}
      </div>
      <div className="db-line-plot">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {ticks.map((v) => (
            <path key={v} className="db-grid" d={`M0 ${y(v)}H${W}`} />
          ))}
          <path className="db-area" d={`${line}V${H}H0Z`} />
          <path className="db-cap" d={step((d) => d.beds)} />
          <path className="db-census" d={line} />
        </svg>
        <div className="db-hits">
          {daily.map((d) => (
            <span
              key={d.date}
              data-tip={`${fmtDate(d.date)}: ${plural(d.close, "paciente", "pacientes")} al cierre, ${beds(d)}`}
            />
          ))}
        </div>
        <span className="db-cap-label" style={{ bottom: `${(100 * (last.beds ?? 0)) / top}%` }}>
          {beds(last)}
        </span>
      </div>
      <div className="db-line-x">
        <span>{fmtDate(daily[0]!.date)}</span>
        <span>{fmtDate(last.date)}</span>
      </div>
    </div>
  );
}

/** Una sola barra partida: las partes suman el total. */
export function Stacked({ parts, classes }: { parts: Indicators["C01"]; classes: string[] }) {
  return (
    <>
      <div className="db-stack">
        {parts.map((p, i) =>
          p.n && p.value !== null ? (
            <span
              key={p.label}
              className={classes[i]}
              style={{ flexGrow: p.n }}
              {...tip(`${p.label}: ${fmtValue(p)} (${fmtCases(p)} días-paciente)`)}
            >
              {p.value >= 9 ? `${f1(p.value, 0)} %` : ""}
            </span>
          ) : null,
        )}
      </div>
      <Legend items={parts.map((p, i) => [classes[i]!, `${p.label}: ${f1(p.n ?? 0)} días`] as const)} />
    </>
  );
}

const GA_SHORT = ["< 28", "28 a 31", "32 a 33", "34 a 36", "37 a 41", "≥ 42"];

/** Peso al nacer por semanas de gestación: más casos, más intenso el fondo. */
export function WeightByGa({ m }: { m: Indicators["I10"] }) {
  const max = Math.max(1, ...m.cells.flat());
  return (
    <div className="table-wrap">
      <table className="db-matrix">
        <caption>
          Peso al nacer por semanas de gestación ({plural(m.known, "bebé", "bebés")}
          {m.missing ? `, ${m.missing} sin dato` : ""})
        </caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Peso</span>
            </th>
            {GA_GROUPS.map(([id], i) => (
              <th key={id} scope="col">
                {GA_SHORT[i]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {m.cells.map((row, i) => (
            <tr key={WT_BANDS[i]![0]}>
              <th scope="row">{WT_BANDS[i]![1]}</th>
              {row.map((v, k) => (
                <td
                  key={k}
                  className="num"
                  style={{ "--p": `${v ? Math.round(15 + (45 * v) / max) : 0}%` } as React.CSSProperties}
                >
                  {v || ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
