"use client";

import { useState } from "react";
import { dxInfo, dxMissingSnomed } from "@/clinical-engine/drafts";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { DIAGNOSES } from "@/reference-data/diagnoses";
import type { MetaData } from "@/server/clinical/record";
import { fold } from "@/components/clinical/format";

// Diagnósticos de ingreso con SNOMED CT obligatorio y CIE-10 opcional (maqueta viewIngreso,
// médico 01/12/2026). Se guardan en «_meta».

export function DiagnosesPanel({
  rec,
  meta,
  canEdit,
  locked,
  saveMeta,
}: {
  rec: ClinicalRecord;
  meta: MetaData;
  canEdit: boolean;
  /** El ingreso está firmado: los diagnósticos se cambian con una enmienda. */
  locked: boolean;
  saveMeta: (patch: Partial<MetaData>) => Promise<unknown>;
}) {
  const [q, setQ] = useState("");
  const [sctCode, setSctCode] = useState("");
  const [sctTerm, setSctTerm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const diagnoses = meta.diagnoses ?? [];
  const editable = canEdit && !locked;
  const fq = fold(q.trim());
  const matches = fq
    ? DIAGNOSES.filter(
        (d) =>
          fold(`${d.code} ${d.label} ${d.snomed ?? ""} ${d.snomedTerm ?? ""}`).includes(fq) &&
          !diagnoses.includes(d.code),
      ).slice(0, 8)
    : [];
  const missing = dxMissingSnomed(rec);

  const add = async (code: string) => {
    setQ("");
    await saveMeta({ diagnoses: [...diagnoses, code] });
  };
  const remove = async (code: string) => {
    const dxSnomed = { ...(meta.dxSnomed ?? {}) };
    delete dxSnomed[code];
    const dxCustom = { ...(meta.dxCustom ?? {}) };
    delete dxCustom[code];
    await saveMeta({ diagnoses: diagnoses.filter((c) => c !== code), dxSnomed, dxCustom });
  };
  const makePrincipal = async (code: string) =>
    saveMeta({ diagnoses: [code, ...diagnoses.filter((c) => c !== code)] });
  const setSnomed = async (code: string, value: string) => {
    const dxSnomed = { ...(meta.dxSnomed ?? {}) };
    if (value.trim()) dxSnomed[code] = value.trim();
    else delete dxSnomed[code];
    await saveMeta({ dxSnomed });
  };
  const addCustom = async () => {
    setError(null);
    if (!/^\d{6,18}$/.test(sctCode.trim()))
      return setError("El código SNOMED CT son solo números (6 a 18 dígitos).");
    if (sctTerm.trim().length < 3) return setError("Escribí la descripción del concepto.");
    const code = `SCT:${sctCode.trim()}`;
    if (diagnoses.includes(code)) return setError("Ese concepto ya está cargado.");
    await saveMeta({
      diagnoses: [...diagnoses, code],
      dxCustom: { ...(meta.dxCustom ?? {}), [code]: { term: sctTerm.trim() } },
    });
    setSctCode("");
    setSctTerm("");
  };

  return (
    <section className="panel" id="diagnosticos">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Diagnósticos de ingreso (SNOMED CT · CIE-10)</h2>
          <p className="panel-sub">
            Cada diagnóstico lleva su concepto clínico SNOMED CT (obligatorio) y, si corresponde, su código
            CIE-10
          </p>
        </div>
      </div>
      <div className="panel-body">
        {editable && (
          <div className="combo-wrap">
            <label
              htmlFor="dx-search-input"
              className="field-hint"
              style={{ display: "block", marginBottom: 5 }}
            >
              Buscar por código CIE-10, código SNOMED CT o descripción (ej. P22, 46775006, sepsis, ductus)
            </label>
            <input
              className="input"
              id="dx-search-input"
              type="search"
              placeholder="Escribí para buscar en el catálogo..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {matches.length > 0 && (
              <div className="combo-menu" role="listbox" aria-label="Resultados del catálogo">
                {matches.map((d) => (
                  <button
                    key={d.code}
                    className="combo-option"
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => add(d.code)}
                  >
                    <span className="mono" style={{ fontWeight: 600, color: "var(--teal-dark)" }}>
                      {d.code}
                    </span>
                    <span>
                      {d.label}
                      <span className="field-hint" style={{ display: "block" }}>
                        SNOMED CT{" "}
                        {d.snomed ? `${d.snomed} · ${d.snomedTerm}` : "sin equivalente 1:1: se elige a mano"}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="dx-list">
          {diagnoses.length ? (
            diagnoses.map((code, i) => {
              const d = dxInfo(rec, code);
              const fromCatalog =
                !code.startsWith("SCT:") && Boolean(DIAGNOSES.find((x) => x.code === code)?.snomed);
              return (
                <div key={code} className={`dx-row${d.snomed ? "" : " is-missing"}`}>
                  <span className="dx-rank">{i === 0 ? "Principal" : i + 1}</span>
                  <span className="dx-name">{d.label}</span>
                  <span className="dx-code">
                    <span className="field-hint">SNOMED CT</span>{" "}
                    {fromCatalog || code.startsWith("SCT:") || !editable ? (
                      <span className="mono">{d.snomed || "sin asignar"}</span>
                    ) : (
                      <input
                        className="input mono dx-sct-input"
                        inputMode="numeric"
                        placeholder="Obligatorio"
                        aria-label={`Código SNOMED CT para ${d.label}`}
                        defaultValue={d.snomed}
                        onBlur={(e) => e.target.value !== d.snomed && setSnomed(code, e.target.value)}
                      />
                    )}
                  </span>
                  <span className="dx-code">
                    <span className="field-hint">CIE-10</span> <span className="mono">{d.cie || "—"}</span>
                  </span>
                  {editable && (
                    <span className="flex gap-1">
                      {i > 0 && (
                        <button
                          className="btn btn-ghost btn-sm"
                          type="button"
                          onClick={() => makePrincipal(code)}
                        >
                          Hacer principal
                        </button>
                      )}
                      <button
                        className="icon-btn"
                        type="button"
                        aria-label={`Quitar ${d.label}`}
                        onClick={() => remove(code)}
                      >
                        ×
                      </button>
                    </span>
                  )}
                </div>
              );
            })
          ) : (
            <span className="field-hint">Sin diagnósticos seleccionados.</span>
          )}
        </div>
        {missing.length > 0 && (
          <div className="banner banner-warn" style={{ marginTop: 10 }}>
            <div>
              Falta el código SNOMED CT de {missing.length} diagnóstico(s): sin él no se puede validar el
              ingreso.
            </div>
          </div>
        )}
        {editable && (
          <details className="dx-custom">
            <summary>¿No está en el catálogo? Agregar un concepto SNOMED CT sin CIE-10</summary>
            <div className="dx-custom-row">
              <div className="field">
                <label htmlFor="dx-sct-code">Código SNOMED CT</label>
                <input
                  className="input mono"
                  id="dx-sct-code"
                  inputMode="numeric"
                  placeholder="Ej. 46775006"
                  value={sctCode}
                  onChange={(e) => setSctCode(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="dx-sct-term">Descripción</label>
                <input
                  className="input"
                  id="dx-sct-term"
                  placeholder="Ej. Síndrome de dificultad respiratoria neonatal"
                  value={sctTerm}
                  onChange={(e) => setSctTerm(e.target.value)}
                />
              </div>
              <button className="btn btn-secondary" type="button" onClick={addCustom}>
                Agregar diagnóstico
              </button>
            </div>
            {error && (
              <p className="alert alert-danger mt-2" role="alert">
                {error}
              </p>
            )}
          </details>
        )}
        <p className="field-hint" style={{ margin: "10px 0 0" }}>
          SNOMED CT es <strong>obligatorio</strong> y CIE-10 es opcional. Códigos del catálogo verificados en
          la edición internacional 2026-07-01. Producción: edición en español y mapa oficial CIE-10 ↔ SNOMED
          CT.
        </p>
      </div>
    </section>
  );
}
