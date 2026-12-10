"use client";

import { isAddonKind, resolveIndications, type IndicationTemplate } from "@/clinical-engine/drafts";
import type { ClinicalRecord } from "@/clinical-engine/record";

// Indicaciones al final del ingreso (maqueta indicationProfileHtml, docs/11 PED-04): un modelo base
// (UCI / UTI / Básico) y complementos que se suman. Sin elegir, el modelo es el del nivel actual (es
// una plantilla, no un dato clínico). «Respiratorio» solo se habilita con soporte respiratorio
// registrado (recepción o línea respiratoria). Arma la sección 6 del borrador al generarlo.
export function IndicationPicker({
  rec,
  templates,
  disabled,
  hasDraft,
  onChange,
}: {
  rec: ClinicalRecord;
  templates: readonly IndicationTemplate[];
  disabled: boolean;
  hasDraft: boolean;
  onChange: (patch: { indicationProfile?: string | null; indicationAddons?: string[] }) => void;
}) {
  const active = templates.filter((t) => t.active !== false);
  const bases = active.filter((t) => t.kind === "base");
  // Los bloques de «Respiratorio» no se eligen (los suma «Respiratorio» según la modalidad actual) y la
  // plantilla de indicaciones al alta es del egreso.
  const addons = active.filter((t) => isAddonKind(t.kind));
  const plan = resolveIndications(rec, templates);
  const chosen = rec.indicationAddons ?? [];
  const examples = [plan.base, ...addons].filter((t) => t?.example).map((t) => t!.name);
  const respAdded = plan.addons.find((t) => t.requires === "respSupport") as
    (IndicationTemplate & { block?: string | null }) | undefined;
  const block = respAdded?.block ? active.find((t) => t.id === respAdded.block) : null;
  const respNote = !plan.respSupport
    ? "«Respiratorio» se habilita cuando el paciente tiene soporte respiratorio registrado (recepción o línea respiratoria)."
    : block
      ? `«Respiratorio» suma el bloque «${block.name.replace(/^Respiratorio · /, "")}» por la modalidad actual.`
      : "Tiene soporte respiratorio: se puede sumar «Respiratorio» (agrega el bloque de la modalidad actual).";
  return (
    <section className="ind-section" aria-labelledby="ind-title">
      <h3 className="modal-subtitle" id="ind-title">
        Indicaciones
      </h3>
      <div className="ind-row" role="group" aria-label="Modelo de indicaciones">
        <span className="ind-label">Modelo</span>
        {bases.map((t) => {
          const on = plan.base?.id === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`yn-btn${on ? " is-on" : ""}`}
              aria-pressed={on}
              disabled={disabled}
              onClick={() => {
                if (on && rec.indicationProfile === t.id) return;
                onChange({ indicationProfile: t.id });
              }}
            >
              {t.name.replace(/^Modelo /, "")}
            </button>
          );
        })}
      </div>
      {addons.length > 0 && (
        <div className="ind-row" role="group" aria-label="Complementos de indicaciones">
          <span className="ind-label">Sumar</span>
          {addons.map((t) => {
            const needsResp = t.requires === "respSupport" && !plan.respSupport;
            const on = chosen.includes(t.id) && !needsResp;
            return (
              <button
                key={t.id}
                type="button"
                className={`yn-btn${on ? " is-on" : ""}`}
                aria-pressed={on}
                disabled={disabled || needsResp}
                aria-describedby={needsResp ? "ind-resp-why" : undefined}
                onClick={() =>
                  onChange({
                    indicationAddons: chosen.includes(t.id)
                      ? chosen.filter((x) => x !== t.id)
                      : [...chosen, t.id],
                  })
                }
              >
                + {t.name}
              </button>
            );
          })}
        </div>
      )}
      <p className="field-hint" id="ind-resp-why">
        {plan.base && plan.fromLevel
          ? `Modelo propuesto por el nivel actual (${rec.sectorName ?? rec.sector}); tocá otro para cambiarlo. `
          : ""}
        {respNote}
      </p>
      {examples.length > 0 && (
        <p className="field-hint">
          <span className="badge-confirm">A confirmar · texto pendiente del servicio</span> Texto de ejemplo
          en: {examples.join(", ")}. Se edita en Configuración.
        </p>
      )}
      <span className="field-hint">
        {hasDraft
          ? "Si cambiás el modelo o los complementos, regenerá el borrador para aplicarlos."
          : "Arma la sección de indicaciones del borrador (editable): modelo y después los complementos."}
      </span>
    </section>
  );
}
