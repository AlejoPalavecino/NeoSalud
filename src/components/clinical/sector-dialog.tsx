"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { changeSectorAction } from "@/app/(app)/pacientes/[code]/actions";

type Stay = { sector: string; startAt: Date; endAt: Date | null; reason: string | null };

const fmt = (d: Date) =>
  new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/Argentina/Buenos_Aires",
  })
    .format(new Date(d))
    .replace(",", "");

// Pase de sector con historial (maqueta: modal «Pase de sector · …»).
export function SectorDialog({
  code,
  fullName,
  sectorId,
  sectors,
  stays,
}: {
  code: string;
  fullName: string;
  sectorId: string | null;
  sectors: { id: string; name: string }[];
  stays: Stay[];
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(changeSectorAction, undefined);
  const first = useRef<HTMLSelectElement>(null);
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
      <button className="btn btn-ghost btn-sm" type="button" onClick={() => setOpen(true)}>
        Cambiar de sector
      </button>
      {open && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="sector-title">
            <form action={action}>
              <div className="modal-head">
                <h2 id="sector-title">Pase de sector · {fullName}</h2>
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
                <div className="field">
                  <label htmlFor="tr-sec">Nuevo sector</label>
                  <select
                    className="select"
                    id="tr-sec"
                    name="sectorId"
                    defaultValue={sectorId ?? ""}
                    ref={first}
                  >
                    {sectors.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field mt-3">
                  <label htmlFor="tr-reason">Motivo (opcional)</label>
                  <input
                    className="input"
                    id="tr-reason"
                    name="reason"
                    placeholder="Ej. Mejoría, pasa a intermedios"
                  />
                </div>
                {state?.error && (
                  <p className="alert alert-danger mt-3" role="alert">
                    {state.error}
                  </p>
                )}
                {stays.length > 0 && (
                  <>
                    <h3 className="list-group mt-4">Historial de sectores</h3>
                    <ul className="text-sm">
                      {stays.map((s, i) => (
                        <li key={i} className="py-1">
                          <strong>{s.sector}</strong> · desde {fmt(s.startAt)}
                          {s.endAt ? ` hasta ${fmt(s.endAt)}` : " (actual)"}
                          {s.reason ? ` · ${s.reason}` : ""}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
              <div className="modal-foot">
                <button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>
                  Cancelar
                </button>
                <button className="btn btn-primary" type="submit" disabled={pending}>
                  Confirmar pase
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
