"use client";

import { isAddonKind, resolveIndications, type IndicationTemplate } from "@/clinical-engine/drafts";
import type { ClinicalRecord } from "@/clinical-engine/record";
import { Select } from "@/components/ui/select";

// Indicaciones al final del ingreso (maqueta indicationProfileHtml, docs/11 PED-04): un modelo base
// (UCI / UTI / Básico) y complementos que se suman. Sin elegir, el modelo es el del nivel actual (es
// una plantilla, no un dato clínico). «Respiratorio» se elige siempre (docs/13 PED-23) y «Soporte a
// indicar» elige su bloque sin tocar la cronología respiratoria (D25). Arma la sección 6 del borrador
// al generarlo.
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
  onChange: (patch: {
    indicationProfile?: string | null;
    indicationAddons?: string[];
    indicationRespBlock?: string | null;
  }) => void;
}) {
  const active = templates.filter((t) => t.active !== false);
  const bases = active.filter((t) => t.kind === "base");
  // Los bloques de «Respiratorio» no son complementos (se eligen en «Soporte a indicar» o salen de la
  // modalidad actual) y la plantilla de indicaciones al alta es del egreso.
  const addons = active.filter((t) => isAddonKind(t.kind));
  const plan = resolveIndications(rec, templates);
  const chosen = rec.indicationAddons ?? [];
  const examples = [plan.base, ...addons].filter((t) => t?.example).map((t) => t!.name);
  const respAdded = plan.addons.find((t) => t.requires === "respSupport") as
    (IndicationTemplate & { block?: string | null; chosenBlock?: boolean }) | undefined;
  const blocks = active.filter((t) => t.kind === "resp-block");
  const blockName = (b: IndicationTemplate) => b.name.replace(/^Respiratorio · /, "");
  const block = respAdded?.block ? active.find((t) => t.id === respAdded.block) : null;
  const autoBlock = blocks.find((b) => (b.modalities ?? []).includes(plan.modality ?? ""));
  const respNote = !respAdded
    ? plan.respSupport
      ? "Tiene soporte respiratorio registrado: «Respiratorio» suma el bloque de la modalidad actual."
      : "«Respiratorio» se puede sumar aunque todavía no haya soporte registrado; el bloque se elige abajo."
    : block
      ? `«Respiratorio» suma el bloque «${blockName(block)}»${respAdded.chosenBlock ? " (elegido acá; la cronología respiratoria no cambia)" : " por la modalidad registrada"}.`
      : "Sin modalidad registrada ni elegida: «Respiratorio» deja la modalidad para completar.";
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
            const on = chosen.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                className={`yn-btn${on ? " is-on" : ""}`}
                aria-pressed={on}
                disabled={disabled}
                onClick={() =>
                  onChange(
                    on
                      ? {
                          indicationAddons: chosen.filter((x) => x !== t.id),
                          // Sin «Respiratorio», el bloque elegido para él se descarta (D25).
                          ...(t.requires === "respSupport" ? { indicationRespBlock: null } : {}),
                        }
                      : { indicationAddons: [...chosen, t.id] },
                  )
                }
              >
                + {t.name}
              </button>
            );
          })}
        </div>
      )}
      {respAdded && (
        <div className="ind-row" role="group" aria-label="Soporte a indicar">
          <label className="ind-label" htmlFor="ind-resp-block">
            Soporte a indicar
          </label>
          <Select
            className="select"
            id="ind-resp-block"
            style={{ maxWidth: 340 }}
            disabled={disabled}
            value={rec.indicationRespBlock ?? ""}
            onChange={(e) => onChange({ indicationRespBlock: e.target.value || null })}
          >
            <option value="">
              {autoBlock
                ? `Según la modalidad registrada (${blockName(autoBlock)})`
                : "Sin elegir (queda «_____» para completar)"}
            </option>
            {blocks.map((b) => (
              <option key={b.id} value={b.id}>
                {blockName(b)}
              </option>
            ))}
          </Select>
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
