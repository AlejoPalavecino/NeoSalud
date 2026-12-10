"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { changeCareLevelAction } from "@/app/(app)/pacientes/[code]/actions";
import { levelLabel, type CareLevel, type LevelStep } from "@/clinical-engine/care-levels";
import { LevelProtocolDetails, LevelProtocolHint } from "./level-protocol-hint";
import { LevelTrail } from "./level-trail";
import { Select } from "@/components/ui/select";

// Cambio de nivel de cuidados con fecha y motivo obligatorio (maqueta: modal «Cambio de nivel de
// cuidados · …»). El recorrido muestra cada pase como escalada o descenso.
export function CareLevelDialog({
  code,
  fullName,
  current,
  levels,
  history,
  today,
  protocolUrl,
}: {
  code: string;
  fullName: string;
  current: string | null;
  levels: CareLevel[];
  history: readonly LevelStep[];
  today: string;
  protocolUrl?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(changeCareLevelAction, undefined);
  const first = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (open) first.current?.focus();
  }, [open]);
  const [handled, setHandled] = useState<typeof state>(undefined);
  if (state?.done && state !== handled) {
    setHandled(state);
    setOpen(false);
  }
  const currentName = levels.find((l) => l.id === current)?.name ?? "sin nivel asignado";
  const minDate = history.at(-1)?.date ?? undefined;
  const invalidReason = Boolean(state?.error && /motivo/.test(state.error));
  return (
    <>
      <button className="btn btn-ghost btn-sm" type="button" onClick={() => setOpen(true)}>
        Cambiar nivel de cuidados
      </button>
      {open && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="level-title">
            <form action={action}>
              <div className="modal-head">
                <h2 id="level-title">Cambio de nivel de cuidados · {fullName}</h2>
                <button
                  className="icon-btn"
                  type="button"
                  aria-label="Cerrar ventana"
                  onClick={() => setOpen(false)}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <input type="hidden" name="code" value={code} />
                <p className="field-hint" style={{ margin: "0 0 12px" }}>
                  Hoy está en <strong>{currentName}</strong>. El cambio queda en el recorrido del paciente con
                  fecha y motivo. Lo decide el médico <LevelProtocolHint url={protocolUrl} inline />
                </p>
                <LevelProtocolDetails url={protocolUrl} />
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="tr-sec">Nuevo nivel de cuidados</label>
                    <Select
                      className="select"
                      id="tr-sec"
                      name="level"
                      defaultValue={current ?? ""}
                      ref={first}
                    >
                      {levels.map((l) => (
                        <option key={l.id} value={l.id}>
                          {levelLabel(l)}
                          {l.id === current ? " (actual)" : ""}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="field">
                    <label htmlFor="tr-date">Fecha del cambio</label>
                    <input
                      className="input"
                      id="tr-date"
                      name="date"
                      type="date"
                      defaultValue={today}
                      min={minDate}
                      max={today}
                      required
                    />
                  </div>
                </div>
                <div className="field mt-3">
                  <label htmlFor="tr-reason">
                    Motivo <span className="req">*</span>
                  </label>
                  <textarea
                    className="input"
                    id="tr-reason"
                    name="reason"
                    rows={2}
                    required
                    aria-invalid={invalidReason || undefined}
                    placeholder="Ej. Sin soporte respiratorio hace 48 h, alimentación enteral completa"
                  />
                </div>
                {state?.error && (
                  <p className="alert alert-danger mt-3" role="alert">
                    {state.error}
                  </p>
                )}
                <h3 className="modal-subtitle">Recorrido hasta ahora</h3>
                <LevelTrail history={history} levels={levels} />
              </div>
              <div className="modal-foot">
                <button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>
                  Cancelar
                </button>
                <button className="btn btn-primary" type="submit" disabled={pending}>
                  Registrar cambio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
