"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  admitFromReceptionAction,
  createReceptionAction,
  type ReceptionState,
} from "@/app/(app)/recepciones/actions";
import { levelLabel } from "@/clinical-engine/care-levels";
import { fmtDate, fmtGa, fmtWeight } from "@/clinical-engine/format";
import { ADMITTING_DESTINATION, REC_DESTINATIONS, RECEPTION_FIELD_KEYS } from "@/clinical-engine/receptions";
import { FIELD_BY_KEY, fieldVisible, type FieldValue } from "@/clinical-schema";
import { displayValue, FieldControl } from "@/components/admission/field-control";
import { fold } from "@/components/clinical/format";
import { LevelProtocolHint } from "@/components/clinical/level-protocol-hint";
import type { ReceptionRow } from "@/server/receptions/service";
import { Select } from "@/components/ui/select";

// Libro de recepción de nacimientos (maqueta viewRecepciones): todos los recién nacidos recibidos en
// sala de partos, se internen o no. Con destino Neonatología, «Internar» abre el ingreso con estos datos.

type Level = { id: string; name: string; description: string | null };
const FIELDS = RECEPTION_FIELD_KEYS.map((k) => FIELD_BY_KEY.get(k)!);
const shown = (r: ReceptionRow, key: string) => {
  const f = FIELD_BY_KEY.get(key)!;
  return displayValue(f, r.values[key]) || "—";
};

export function ReceptionBook({
  list,
  levels,
  canAdd,
  today,
  receivedBy,
  protocolUrl,
  kpis,
}: {
  list: ReceptionRow[];
  levels: Level[];
  canAdd: boolean;
  today: string;
  receivedBy: string;
  protocolUrl: string | null;
  kpis: React.ReactNode;
}) {
  const [search, setSearch] = useState("");
  const [dest, setDest] = useState("all");
  const [dialog, setDialog] = useState<null | "formulario" | "foto">(null);
  const [notice, setNotice] = useState<string | null>(null);
  const q = fold(search.trim());
  const rows = list.filter(
    (x) =>
      (dest === "all" || x.destination === dest) &&
      (!q ||
        fold(
          `${x.code} ${x.values.motherName ?? ""} ${x.values.motherDni ?? ""} ${x.receivedBy ?? ""}`,
        ).includes(q)),
  );
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Recepciones</h1>
          <p className="page-desc">
            Libro de recepción de nacimientos: todos los recién nacidos recibidos en sala de partos, se
            internen o no. Si se internan, «Internar» abre el ingreso con estos datos ya cargados.
          </p>
        </div>
        {canAdd && (
          <div className="page-actions">
            <button className="btn btn-secondary" type="button" onClick={() => setDialog("foto")}>
              Cargar foto de la planilla
            </button>
            <button className="btn btn-primary" type="button" onClick={() => setDialog("formulario")}>
              Nueva recepción
            </button>
          </div>
        )}
      </div>
      {notice && (
        <p className="alert alert-ok mb-4" role="status">
          {notice}
        </p>
      )}
      {kpis}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Nacimientos</h2>
            <p className="panel-sub">
              {rows.length} de {list.length} · de lo más reciente a lo más antiguo
            </p>
          </div>
          <div className="rec-filters">
            <input
              className="input"
              type="search"
              placeholder="Buscar por madre, DNI o quién recibió"
              aria-label="Buscar recepción"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              className="select"
              aria-label="Filtrar por destino"
              value={dest}
              onChange={(e) => setDest(e.target.value)}
            >
              <option value="all">Todos los destinos</option>
              {REC_DESTINATIONS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </Select>
          </div>
        </div>
        <div className="panel-body tight">
          <div className="table-wrap">
            <table className="clinical-table">
              <thead>
                <tr>
                  <th>Fecha y hora</th>
                  <th>Madre</th>
                  <th>Sexo</th>
                  <th>EG</th>
                  <th>Peso</th>
                  <th>Apgar</th>
                  <th>Reanimación</th>
                  <th>Destino</th>
                  <th>Recibió</th>
                  <th>
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.id}>
                    <td className="mono">
                      {fmtDate(x.birthDate)} {x.birthTime ?? ""}
                      {x.source === "foto" && (
                        <>
                          {" "}
                          <span className="badge-soft" title="Transcripta de la foto de la planilla">
                            foto
                          </span>
                        </>
                      )}
                    </td>
                    <td>{String(x.values.motherName ?? "—")}</td>
                    <td>{shown(x, "sex")}</td>
                    <td className="num">{fmtGa(x.values.gaWeeks, x.values.gaDays, "—")}</td>
                    <td className="num">{fmtWeight(x.values.birthWeight, "—")}</td>
                    <td className="num">
                      {String(x.values.apgar1 ?? "—")} / {String(x.values.apgar5 ?? "—")}
                    </td>
                    <td>{shown(x, "resuscitation")}</td>
                    <td>
                      {x.destination}
                      {x.levelName ? ` · ${x.levelName}` : ""}
                    </td>
                    <td>{x.receivedBy ?? "—"}</td>
                    <td>
                      {x.admission ? (
                        <a className="btn btn-ghost btn-sm" href={`/pacientes/${x.admission.code}/ingreso`}>
                          Ver ingreso
                        </a>
                      ) : x.destination === ADMITTING_DESTINATION && canAdd ? (
                        <AdmitButton id={x.id} code={x.code} />
                      ) : null}
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={10} className="empty-state">
                      {list.length
                        ? "No hay recepciones con ese filtro."
                        : "Todavía no hay recepciones cargadas."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
      {dialog && (
        <ReceptionDialog
          source={dialog}
          levels={levels}
          today={today}
          receivedBy={receivedBy}
          protocolUrl={protocolUrl}
          onClose={() => setDialog(null)}
          onSaved={(code, discarded) => {
            setDialog(null);
            setNotice(
              `Recepción ${code} guardada.${discarded.length ? ` Se descartó lo que quedó en una rama cerrada: ${discarded.join(", ")}.` : ""}`,
            );
          }}
        />
      )}
    </>
  );
}

function AdmitButton({ id, code }: { id: string; code: string }) {
  const [state, action, pending] = useActionState(admitFromReceptionAction, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button
        className="btn btn-secondary btn-sm"
        type="submit"
        disabled={pending}
        aria-label={`Internar la recepción ${code}`}
      >
        Internar
      </button>
      {state?.error && (
        <span className="field-hint" role="alert">
          {state.error}
        </span>
      )}
    </form>
  );
}

function ReceptionDialog({
  source,
  levels,
  today,
  receivedBy: defaultBy,
  protocolUrl,
  onClose,
  onSaved,
}: {
  source: "formulario" | "foto";
  levels: Level[];
  today: string;
  receivedBy: string;
  protocolUrl: string | null;
  onClose: () => void;
  onSaved: (code: string, discarded: string[]) => void;
}) {
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [raw, setRaw] = useState<Record<string, string>>({});
  const [birthDate, setBirthDate] = useState(today);
  const [birthTime, setBirthTime] = useState("");
  const [destination, setDestination] = useState("");
  const [levelId, setLevelId] = useState("");
  const [receivedBy, setReceivedBy] = useState(defaultBy);
  const [state, action, pending] = useActionState<ReceptionState, FormData>(createReceptionAction, undefined);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  useEffect(() => {
    if (state?.created) onSaved(state.created.code, state.created.discarded);
  }, [state, onSaved]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Solo se envía lo visible: lo que quedó en una rama cerrada no viaja (y el servidor poda igual).
  const visible = FIELDS.filter((f) => fieldVisible(values, f));
  const sent = Object.fromEntries(
    visible
      .filter((f) => values[f.key] !== null && values[f.key] !== undefined)
      .map((f) => [f.key, values[f.key]]),
  );
  const payload = JSON.stringify({
    birthDate,
    birthTime,
    destination,
    levelId: destination === ADMITTING_DESTINATION ? levelId : "",
    receivedBy,
    source,
    values: sent,
  });

  const form = (
    <div className="form-grid">
      <div className="field">
        <label htmlFor="rec-date">
          Fecha de nacimiento <span className="req">*</span>
        </label>
        <input
          ref={first}
          className="input"
          id="rec-date"
          type="date"
          max={today}
          value={birthDate}
          onChange={(e) => setBirthDate(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="rec-time">Hora</label>
        <input
          className="input"
          id="rec-time"
          type="time"
          value={birthTime}
          onChange={(e) => setBirthTime(e.target.value)}
        />
      </div>
      {visible.map((f) => (
        <FieldControl
          key={f.key}
          field={f}
          value={values[f.key]}
          raw={raw[f.key]}
          disabled={false}
          onChange={(key, value, opts) => {
            setValues((v) => ({ ...v, [key]: value }));
            if (opts?.raw !== undefined) setRaw((r) => ({ ...r, [key]: opts.raw! }));
          }}
        />
      ))}
      <div className="field">
        <label htmlFor="rec-destination">
          Destino <span className="req">*</span>
        </label>
        <Select
          className="select"
          id="rec-destination"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
        >
          <option value="">Sin responder</option>
          {REC_DESTINATIONS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </Select>
      </div>
      {destination === ADMITTING_DESTINATION && (
        <div className="field">
          <label htmlFor="rec-level">Nivel de cuidados</label>
          <Select
            className="select"
            id="rec-level"
            value={levelId}
            onChange={(e) => setLevelId(e.target.value)}
          >
            <option value="">Sin asignar</option>
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {levelLabel(l)}
              </option>
            ))}
          </Select>
          <LevelProtocolHint url={protocolUrl} />
        </div>
      )}
      <div className="field">
        <label htmlFor="rec-by">Recibió</label>
        <input
          className="input"
          id="rec-by"
          value={receivedBy}
          onChange={(e) => setReceivedBy(e.target.value)}
        />
      </div>
    </div>
  );

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className={`modal-dialog${source === "foto" ? " modal-wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rec-title"
      >
        <form action={action}>
          <input type="hidden" name="payload" value={payload} />
          <div className="modal-head">
            <h2 id="rec-title">
              {source === "foto" ? "Nueva recepción desde la foto de la planilla" : "Nueva recepción"}
            </h2>
            <button className="icon-btn" type="button" aria-label="Cerrar ventana" onClick={onClose}>
              ✕
            </button>
          </div>
          <div className="modal-body">
            {source === "foto" ? (
              <>
                <p className="field-hint" style={{ margin: "0 0 12px" }}>
                  Transcribí la planilla al formulario. <span className="badge-confirm">A confirmar</span> La
                  app no lee la foto automáticamente: si se hace, es una decisión pendiente (ADR-001).
                </p>
                <div className="rec-photo-split">
                  <div>
                    <ReceptionPhotoExample />
                  </div>
                  <div>{form}</div>
                </div>
              </>
            ) : (
              <>
                <p className="field-hint" style={{ margin: "0 0 12px" }}>
                  Lo que no completes queda «Sin responder». Con destino Neonatología, «Internar» abre el
                  ingreso con estos datos.
                </p>
                {form}
              </>
            )}
            {state?.error && (
              <p className="alert alert-danger mt-3" role="alert">
                {state.error}
              </p>
            )}
          </div>
          <div className="modal-foot">
            <button className="btn btn-secondary" type="button" onClick={onClose}>
              Cancelar
            </button>
            <button className="btn btn-primary" type="submit" disabled={pending}>
              Guardar recepción
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** Planilla de recepción de EJEMPLO (ficticia), como en la maqueta (receptionPhotoSvg). */
function ReceptionPhotoExample() {
  const lines: [string, string][] = [
    ["Fecha / hora", "21/11/2026   03:40"],
    ["Madre", "Valeria Quiroga"],
    ["DNI madre", "38.204.117"],
    ["Sexo", "Masc."],
    ["EG (sem+días)", "33+4"],
    ["Peso (g)", "1.980"],
    ["Tipo de parto", "Cesárea urgencia"],
    ["Líquido amniótico", "Claro"],
    ["Apgar 1 / 5", "6 / 8"],
    ["Reanimación", "Sí · VPPI + CPAP, FiO₂ 40 %"],
    ["Destino", "Neo · UTI 1"],
    ["Recibió", "Dra. Torres"],
  ];
  return (
    <svg
      className="rec-photo"
      viewBox="0 0 480 560"
      role="img"
      aria-label="Foto de ejemplo de una planilla de recepción completada a mano (ficticia)"
    >
      <rect x="6" y="6" width="468" height="548" rx="6" className="ph-bg" transform="rotate(-0.8 240 280)" />
      <text x="24" y="44" className="ph-t">
        PLANILLA DE RECEPCIÓN DEL RECIÉN NACIDO
      </text>
      <text x="24" y="64" className="ph-l">
        Servicio de Neonatología · EJEMPLO FICTICIO
      </text>
      {lines.map(([label, value], i) => {
        const y = 104 + i * 36;
        return (
          <g key={label}>
            <text x="24" y={y} className="ph-l">
              {label}
            </text>
            <line x1="190" y1={y + 4} x2="460" y2={y + 4} className="ph-r" />
            <text x="196" y={y} className="ph-h">
              {value}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
