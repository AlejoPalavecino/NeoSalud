"use client";

import { useState } from "react";
import { fmtGa, num } from "@/clinical-engine/format";
import { igVeryPreterm, sizeForGestationalAge, type GrowthResult } from "@/clinical-engine/growth";
import { kaiserFor, type InstitutionParams } from "@/clinical-engine/drafts";
import { dec, fieldText, type ClinicalRecord } from "@/clinical-engine/record";
import {
  calcCrib2,
  calcNeocosur,
  hypertensiveDisorders,
  PENDING_OFFICIAL,
  SCORE_RULES,
} from "@/clinical-engine/scores";
import type { GrowthMetric } from "@/reference-data/intergrowth";

// Bloques que van después de una sección de la ficha (maqueta growthTableHtml, embarazoReadoutHtml,
// partoReadoutHtml, calculatorsHtml). Se recalculan al instante en el navegador con el motor.

const SIZE_LABEL = {
  PEG: "PEG (Pequeño para EG)",
  AEG: "AEG (Adecuado para EG)",
  GEG: "GEG (Grande para EG)",
};

function igResult(rec: ClinicalRecord, metric: GrowthMetric, value: unknown): GrowthResult {
  const v = rec.values;
  const r = igVeryPreterm(metric, v.gaWeeks, v.gaDays, v.sex, value);
  if (r.status === "out_of_range" && (num(v.gaWeeks) ?? 0) >= 33)
    return { status: "unavailable", reason: `33 a 42 sem: ${PENDING_OFFICIAL}` };
  return r;
}

function GrowthCell({ g }: { g: GrowthResult }) {
  if (g.status === "ok")
    return (
      <>
        <span className="num">Z {dec((Math.round(g.z * 100) / 100).toString())}</span>{" "}
        <span className="field-hint">P{Math.round(g.percentile)}</span>
      </>
    );
  const text =
    g.status === "missing" ? "—" : g.status === "out_of_range" ? `Fuera de rango (${g.range})` : g.reason;
  return <span className="field-hint">{text}</span>;
}

export function GrowthTable({ rec }: { rec: ClinicalRecord }) {
  const v = rec.values;
  const rows: [string, unknown, string, GrowthMetric][] = [
    ["Peso", v.birthWeight, "g", "weight"],
    ["Talla", v.birthLength, "cm", "length"],
    ["Perímetro cefálico", v.birthHc, "cm", "hc"],
  ];
  const w = igResult(rec, "weight", v.birthWeight);
  return (
    <div className="growth-box" aria-live="polite">
      <div className="table-wrap">
        <table className="clinical-table growth-table">
          <thead>
            <tr>
              <th>Medida</th>
              <th>Fenton 2025</th>
              <th>Intergrowth-21st</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, value, unit, metric]) => (
              <tr key={metric}>
                <td>
                  <strong>{label}</strong>{" "}
                  <span className="num">
                    {value === null || value === undefined ? "—" : `${dec(String(value))} ${unit}`}
                  </span>
                </td>
                <td>
                  <span className="field-hint">{PENDING_OFFICIAL}</span>
                </td>
                <td>
                  <GrowthCell g={igResult(rec, metric, value)} />
                </td>
              </tr>
            ))}
            <tr className="growth-class">
              <td>
                <strong>Clasificación por peso</strong>
              </td>
              <td>—</td>
              <td>{w.status === "ok" ? SIZE_LABEL[sizeForGestationalAge(w.percentile)] : "—"}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="field-hint" style={{ margin: "8px 0 0" }}>
        Z-score y percentil por sexo y EG. INTERGROWTH-21st de 24+0 a 32+6 con las ecuaciones oficiales; de 33
        a 42 semanas y Fenton 2025 esperan los datos oficiales (pedido en curso).{" "}
        <span className="badge-confirm">Pendiente de datos oficiales</span>
      </p>
    </div>
  );
}

function Derived({ label, value, from }: { label: string; value: string; from: string }) {
  return (
    <div className="derived-item">
      <span className="derived-label">{label}</span>
      <span className="derived-val">{value}</span>
      <span className="field-hint">{from}</span>
    </div>
  );
}

export function EmbarazoReadout({ rec }: { rec: ClinicalRecord }) {
  const h = hypertensiveDisorders(rec);
  if (!h.value) return null;
  return (
    <div className="derived-strip" style={{ marginTop: 16 }}>
      <Derived
        label="Trastornos hipertensivos del embarazo"
        value={h.value}
        from={h.items.length ? h.items.join(" · ") : "agrupa SHIE y HTA crónica"}
      />
    </div>
  );
}

export function PartoReadout({ rec }: { rec: ClinicalRecord }) {
  const path = Array.isArray(rec.values.obPath) ? (rec.values.obPath as readonly string[]) : [];
  const chorioOpen = path.includes("RPO") || path.includes("Infección ovular");
  return (
    <div className="derived-strip" style={{ marginTop: 16 }}>
      <Derived
        label="Corioamnionitis clínica"
        value={chorioOpen ? fieldText(rec, "chorioClinical") : "No aplica (sin RPO ni infección ovular)"}
        from="tomado de Patologías obstétricas"
      />
      <Derived
        label="Corioamnionitis histológica"
        value={chorioOpen ? fieldText(rec, "chorioHisto") : "No aplica"}
        from="tomado de Patologías obstétricas"
      />
      <Derived
        label="Estreptococo grupo B"
        value={fieldText(rec, "gbs")}
        from="tomado de Serologías y tamizajes"
      />
    </div>
  );
}

function CalcBox({
  title,
  tone,
  pill,
  children,
}: {
  title: string;
  tone?: string;
  pill: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className={`calc-box ${tone ?? ""}`} aria-live="polite">
      <div className="calc-header">
        <strong>{title}</strong>
        {pill}
      </div>
      {children}
    </div>
  );
}

const KAISER_EN = {
  gbs: { Negativo: "Negative", Positivo: "Positive", Desconocido: "Unknown" } as Record<string, string>,
  abx: {
    "Amplio espectro > 4 h": "Broad spectrum antibiotics > 4 hrs prior to birth",
    "Amplio espectro 2–3,9 h": "Broad spectrum antibiotics 2-3.9 hrs prior to birth",
    "Específico EGB > 2 h": "GBS specific antibiotics > 2 hrs prior to birth",
    "Sin ATB o < 2 h": "No antibiotics or any antibiotics < 2 hrs prior to birth",
  } as Record<string, string>,
};

/** Resumen con las etiquetas de la calculadora oficial, para copiarlo y verificar (maqueta kaiserOfficialSummary). */
export function kaiserOfficialSummary(
  rec: ClinicalRecord,
  inst: InstitutionParams,
  incidence: number | null,
) {
  const v = rec.values;
  const s = (x: unknown) => (x === null || x === undefined || x === "" ? "Sin responder" : String(x));
  return [
    `Calculator version: ${inst.kaiserVersion === "2017" ? "Original (2017)" : "Updated (2024) - Universal GBS Screening"}`,
    `Incidence: ${incidence ?? "Sin configurar"}/1000 live births`,
    `Gestational age: ${s(v.gaWeeks)} weeks ${s(v.gaDays)} days`,
    `Highest maternal antepartum temperature: ${s(v.maternalMaxTemp)} Celsius`,
    `ROM (hours): ${s(v.rpoHours)}`,
    `Maternal GBS status: ${KAISER_EN.gbs[String(v.gbs)] ?? "Sin responder"}`,
    `Type of intrapartum antibiotics: ${KAISER_EN.abx[String(v.maternalAbx)] ?? "Sin responder"}`,
  ].join("\n");
}

export function Calculators({
  rec,
  institution,
  kaiserOfficial,
  disabled,
  onOfficial,
}: {
  rec: ClinicalRecord;
  institution: InstitutionParams;
  kaiserOfficial: string | null;
  disabled: boolean;
  onOfficial: (key: "kaiserOfficial" | "neocosurMort" | "neocosurHic", value: string) => void;
}) {
  const v = rec.values;
  const crib = calcCrib2(rec);
  const kaiser = kaiserFor(rec, institution);
  const [copied, setCopied] = useState(false);
  const out: React.ReactNode[] = [];

  if (crib.applicable)
    out.push(
      <CalcBox
        key="crib"
        title={`Score CRIB II · mortalidad (se aplica con ${SCORE_RULES.crib2.text})`}
        pill={
          <span className="status-pill status-warn">
            {crib.pending ? "Pendiente de datos oficiales" : "No calculable"}
          </span>
        }
      >
        <div className="field-hint">
          {crib.pending
            ? "Datos completos. El puntaje se calcula cuando llegue la tabla publicada (Parry 2003): no se usa una aproximación."
            : `Falta: ${crib.missing.join(", ")}. El puntaje no se estima con datos incompletos.`}
        </div>
      </CalcBox>,
    );

  for (const n of [calcNeocosur(rec, "mort"), calcNeocosur(rec, "hic")]) {
    if (!n.applicable) continue;
    const key = n.kind === "mort" ? "neocosurMort" : "neocosurHic";
    out.push(
      <CalcBox
        key={n.kind}
        title={`${n.title} (se aplica con ${n.rule})`}
        tone="is-neocosur"
        pill={
          n.result ? (
            <span className="status-pill status-hosp num">Score: {n.result}</span>
          ) : (
            <span className="status-pill status-na">Calcular en neocosur.org</span>
          )
        }
      >
        <div className="neo-inputs">
          {n.inputs.map((r) => (
            <div key={r.label} className={`neo-input${r.value ? "" : " is-missing"}`}>
              <span className="derived-label">{r.label}</span>
              <span className="derived-val">{r.value || "Sin responder"}</span>
              <span className="field-hint">{r.from}</span>
            </div>
          ))}
        </div>
        <div className="field-hint" style={{ marginTop: 6 }}>
          {n.missing.length ? `Falta: ${n.missing.join(", ")}. ` : "Datos completos. "}El modelo no está
          disponible para calcularlo acá: se copian estos valores en la página oficial ({n.ref}).
        </div>
        <div className="kaiser-official">
          <a className="btn btn-secondary btn-sm" href={n.url} target="_blank" rel="noopener noreferrer">
            Calcular en neocosur.org
          </a>
          <div className="field">
            <label htmlFor={`neo-${n.kind}`}>Score obtenido (0 a 1)</label>
            <input
              className="input num"
              id={`neo-${n.kind}`}
              inputMode="decimal"
              defaultValue={n.result}
              placeholder="Ej. 0,12"
              disabled={disabled}
              onBlur={(e) => e.target.value !== n.result && onOfficial(key, e.target.value)}
            />
          </div>
        </div>
      </CalcBox>,
    );
  }

  if (kaiser.applicable) {
    if (kaiser.ready) {
      const sel = kaiser.examStatus ? kaiser.byExam[kaiser.examStatus] : null;
      const sev = sel?.severity ?? "ok";
      out.push(
        <CalcBox
          key="kaiser"
          title={`Calculadora Kaiser de sepsis precoz (≥ 35 sem) · ${kaiser.versionLabel}`}
          tone={sev === "danger" ? "is-danger" : sev === "warn" ? "is-warn" : ""}
          pill={
            <span
              className={`status-pill ${sev === "danger" ? "status-danger" : sev === "warn" ? "status-warn" : "status-ok"} num`}
            >
              Al nacer {dec(kaiser.riskBirth)}/1000
              {kaiser.posterior !== null ? ` · Posterior ${dec(kaiser.posterior)}/1000` : ""}
            </span>
          }
        >
          <div style={{ fontSize: 14, color: "var(--navy)", fontWeight: 500 }}>
            Recomendación:{" "}
            {sel
              ? `${sel.action}. ${sel.vitals}.`
              : "Elegí el estado clínico del RN para ver la recomendación."}
          </div>
          <div className="table-wrap" style={{ marginTop: 8 }}>
            <table className="clinical-table kaiser-table">
              <thead>
                <tr>
                  <th>Examen clínico</th>
                  <th>Riesgo /1000</th>
                  <th>Conducta</th>
                  <th>Controles</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(kaiser.byExam).map(([exam, r]) => (
                  <tr key={exam} className={exam === kaiser.examStatus ? "is-selected" : ""}>
                    <td>{exam}</td>
                    <td className="num">{dec(r.posterior)}</td>
                    <td>{r.action}</td>
                    <td>{r.vitals}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="field-hint" style={{ marginTop: 6 }}>
            Datos tomados de la ficha: EG {fmtGa(v.gaWeeks, v.gaDays)} · T° materna{" "}
            {String(v.maternalMaxTemp)} °C · bolsa rota {String(v.rpoHours)} h · EGB {String(v.gbs)} ·{" "}
            {String(v.maternalAbx)}. Incidencia {dec(kaiser.incidence)}/1.000 (Configuración). Fórmula
            verificada contra la calculadora oficial con 40 casos.
          </div>
          <div className="kaiser-official">
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              onClick={async () => {
                await navigator.clipboard
                  ?.writeText(kaiserOfficialSummary(rec, institution, kaiser.incidence))
                  .catch(() => {});
                setCopied(true);
                window.open("https://neonatalsepsiscalculator.kaiserpermanente.org/", "_blank", "noopener");
              }}
            >
              {copied ? "Resumen copiado · abrir de nuevo" : "Verificar en la calculadora oficial"}
            </button>
            <div className="field">
              <label htmlFor="k-off">Resultado oficial registrado (/1000)</label>
              <input
                className="input num"
                id="k-off"
                inputMode="decimal"
                defaultValue={kaiserOfficial ?? ""}
                placeholder="Opcional"
                disabled={disabled}
                onBlur={(e) =>
                  e.target.value !== (kaiserOfficial ?? "") && onOfficial("kaiserOfficial", e.target.value)
                }
              />
            </div>
          </div>
        </CalcBox>,
      );
    } else {
      out.push(
        <CalcBox
          key="kaiser"
          title="Calculadora Kaiser de sepsis precoz (≥ 35 sem)"
          pill={<span className="status-pill status-warn">No calculable</span>}
        >
          <div className="field-hint">
            Falta: {kaiser.missing.join(", ")}. No se asume ningún valor por defecto.
          </div>
        </CalcBox>,
      );
    }
  }
  if (!out.length) return null;
  return <div style={{ display: "grid", gap: 12, marginTop: 16 }}>{out}</div>;
}
