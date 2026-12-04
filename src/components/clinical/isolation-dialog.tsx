"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { setIsolationAction } from "@/app/(app)/pacientes/[code]/actions";
import { ISOLATION_HINTS, ISOLATION_TYPES, type Isolation } from "@/clinical-engine/care-levels";

// Aislamiento: condición del paciente, independiente del nivel de cuidados (maqueta: modal
// «Aislamiento · …»). Al destildar «En aislamiento» se suspende.
export function IsolationDialog({
  code,
  fullName,
  levelName,
  isolation,
  today,
}: {
  code: string;
  fullName: string;
  levelName: string | null;
  isolation: Isolation;
  today: string;
}) {
  const [open, setOpen] = useState(false);
  // Al abrir, el tilde arranca marcado: indicar (o seguir en) aislamiento; destildarlo lo suspende.
  const [active, setActive] = useState(true);
  const [state, action, pending] = useActionState(setIsolationAction, undefined);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) first.current?.focus();
  }, [open]);
  const [handled, setHandled] = useState<typeof state>(undefined);
  if (state?.done && state !== handled) {
    setHandled(state);
    setOpen(false);
  }
  return (
    <>
      <button
        className="btn btn-ghost btn-sm"
        type="button"
        onClick={() => {
          setActive(true);
          setOpen(true);
        }}
      >
        {isolation.active ? "Editar aislamiento" : "Indicar aislamiento"}
      </button>
      {open && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="iso-title">
            <form action={action}>
              <div className="modal-head">
                <h2 id="iso-title">Aislamiento · {fullName}</h2>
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
                  Es una indicación del paciente, no un sector: el bebé sigue en {levelName ?? "su nivel"}. Se
                  pueden combinar precauciones.
                </p>
                <label className="check-line">
                  <input
                    type="checkbox"
                    name="active"
                    ref={first}
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                  />{" "}
                  En aislamiento
                </label>
                <fieldset disabled={!active} className="contents">
                  <div className="form-grid">
                    <fieldset className="field iso-types">
                      <legend>Precauciones</legend>
                      {ISOLATION_TYPES.map((t) => (
                        <label key={t} className="check-line">
                          <input
                            type="checkbox"
                            name="types"
                            value={t}
                            defaultChecked={isolation.types.includes(t)}
                          />{" "}
                          {t}
                          {ISOLATION_HINTS[t] && <span className="field-hint"> · {ISOLATION_HINTS[t]}</span>}
                        </label>
                      ))}
                    </fieldset>
                    <div className="field">
                      <label htmlFor="iso-since">Desde</label>
                      <input
                        className="input"
                        id="iso-since"
                        name="since"
                        type="date"
                        defaultValue={isolation.since ?? today}
                        max={today}
                        required
                      />
                    </div>
                  </div>
                  <div className="field mt-3">
                    <label htmlFor="iso-reason">Motivo o germen</label>
                    <input
                      className="input"
                      id="iso-reason"
                      name="reason"
                      defaultValue={isolation.reason ?? ""}
                      placeholder="Ej. Hisopado de vigilancia positivo para KPC"
                    />
                  </div>
                </fieldset>
                {!active && isolation.active && (
                  <p className="field-hint mt-3">Al guardar se suspende el aislamiento.</p>
                )}
                {state?.error && (
                  <p className="alert alert-danger mt-3" role="alert">
                    {state.error}
                  </p>
                )}
              </div>
              <div className="modal-foot">
                <button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>
                  Cancelar
                </button>
                <button className="btn btn-primary" type="submit" disabled={pending}>
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
