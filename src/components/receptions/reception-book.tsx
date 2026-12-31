"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useEffectEvent, useRef, useState } from "react";
import {
  admitFromReceptionAction,
  createReceptionAction,
  saveStatus28Action,
  type ReceptionState,
} from "@/app/(app)/recepciones/actions";
import { levelLabel } from "@/clinical-engine/care-levels";
import { fmtDate, fmtGa, fmtWeight } from "@/clinical-engine/format";
import { ADMITTING_DESTINATION, REC_DESTINATIONS, RECEPTION_FIELD_KEYS } from "@/clinical-engine/receptions";
import { FIELD_BY_KEY, fieldVisible, type FieldValue } from "@/clinical-schema";
import { displayValue, FieldControl } from "@/components/admission/field-control";
import { fold } from "@/components/clinical/format";
import { LevelProtocolHint } from "@/components/clinical/level-protocol-hint";
import { RECEPTION_PERIODS, type ReceptionPeriod } from "@/server/receptions/period";
import type { ReceptionRow } from "@/server/receptions/service";
import type { Status28 } from "@/clinical-engine/indicators";
import { Select } from "@/components/ui/select";
import { noPhotos, PhotoPages, releasePhotos, type PhotoPage } from "./photo-pages";

// Libro de recepción de nacimientos (maqueta viewRecepciones): todos los recién nacidos recibidos en
// sala de partos, se internen o no. Con destino Neonatología, «Internar» abre el ingreso con estos datos.

type Level = { id: string; name: string; description: string | null };
const FIELDS = RECEPTION_FIELD_KEYS.map((k) => FIELD_BY_KEY.get(k)!);
const shown = (r: ReceptionRow, key: string) => {
  const f = FIELD_BY_KEY.get(key)!;
  return displayValue(f, r.values[key]) || "—";
};
/** Recepción con lo que se sabe de los 28 días: lo deriva el servidor (docs/17 PED-66). */
export type BookRow = ReceptionRow & { at28: Status28 };
/** Lo que se conserva al pasar otro renglón de la misma planilla. */
type Carry = { photos: PhotoPage[]; origin: string; birthDate: string; receivedBy: string };

export function ReceptionBook({
  list,
  total,
  period,
  levels,
  canAdd,
  today,
  receivedBy,
  protocolUrl,
  kpis,
}: {
  /** Las del período elegido. */
  list: BookRow[];
  /** Todas las cargadas. */
  total: number;
  period: ReceptionPeriod;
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
  const [carry, setCarry] = useState<Carry | null>(null);
  const [round, setRound] = useState(0);
  const [asking28, setAsking28] = useState<BookRow | null>(null);
  const router = useRouter();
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
              Pasar datos de una foto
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
              aria-label="Período"
              value={period}
              onChange={(e) => router.push(`/recepciones?periodo=${e.target.value}`, { scroll: false })}
            >
              {RECEPTION_PERIODS.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </Select>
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
            <table className="clinical-table rec-table">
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
                  <th>A los 28 días</th>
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
                        <div className="field-hint" title="Transcripta de la foto">
                          Foto
                          {x.photoOrigin &&
                            `: ${x.photoOrigin.toLowerCase()}${x.photoPages === 2 ? ", dos hojas" : ""}`}
                        </div>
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
                    <td>
                      {canAdd && !x.at28.derived ? (
                        <button
                          className="btn btn-ghost btn-sm"
                          type="button"
                          aria-label={`Estado a los 28 días: ${label28(x.at28)}. Cambiar`}
                          onClick={() => setAsking28(x)}
                        >
                          {label28(x.at28)}
                        </button>
                      ) : (
                        label28(x.at28)
                      )}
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
                    <td colSpan={11} className="empty-state">
                      {total ? "No hay recepciones con ese filtro." : "Todavía no hay recepciones cargadas."}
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
          key={round}
          source={dialog}
          carry={carry}
          levels={levels}
          today={today}
          receivedBy={receivedBy}
          protocolUrl={protocolUrl}
          onClose={() => {
            setDialog(null);
            setCarry(null);
          }}
          onSaved={(code, discarded, next) => {
            setNotice(
              `Recepción ${code} guardada.${discarded.length ? ` Se descartó lo que quedó en una rama cerrada: ${discarded.join(", ")}.` : ""}`,
            );
            setCarry(next);
            if (next) setRound((n) => n + 1);
            else setDialog(null);
          }}
        />
      )}
      {asking28 && (
        <Status28Dialog
          row={asking28}
          today={today}
          onClose={() => setAsking28(null)}
          onSaved={() => {
            setAsking28(null);
            setNotice(`Estado a los 28 días de la recepción ${asking28.code} guardado.`);
          }}
        />
      )}
    </>
  );
}

function label28(s: Status28): string {
  if (s.state === "pending") return `Los cumple el ${fmtDate(s.due)}`;
  if (s.state === "alive") return "Vivo";
  if (s.state === "dead") return `Falleció a los ${s.age} ${s.age === 1 ? "día" : "días"}`;
  return "Sin responder";
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
}

function Status28Dialog({
  row,
  today,
  onClose,
  onSaved,
}: {
  row: BookRow;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [answer, setAnswer] = useState(row.status28 ?? "");
  const [state, action, pending] = useActionState(saveStatus28Action, undefined);
  useEscape(onClose);
  useEffect(() => {
    if (state?.saved) onSaved();
  }, [state, onSaved]);
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="r28-title">
        <form action={action}>
          <input type="hidden" name="id" value={row.id} />
          <div className="modal-head">
            <h2 id="r28-title">Estado a los 28 días</h2>
            <button className="icon-btn" type="button" aria-label="Cerrar ventana" onClick={onClose}>
              ✕
            </button>
          </div>
          <div className="modal-body">
            <p className="field-hint" style={{ margin: "0 0 12px" }}>
              RN de {String(row.values.motherName ?? "madre sin consignar")}, del {fmtDate(row.birthDate)}. Se
              usa para la mortalidad neonatal del hospital. Si no se sabe, dejalo «Sin responder».
            </p>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="r28-state">¿Cómo está?</label>
                <Select
                  className="select"
                  id="r28-state"
                  name="state"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                >
                  <option value="">Sin responder</option>
                  <option>Vivo</option>
                  <option>Fallecido</option>
                </Select>
              </div>
              {answer === "Fallecido" && (
                <div className="field">
                  <label htmlFor="r28-date">
                    Fecha del fallecimiento <span className="req">*</span>
                  </label>
                  <input
                    className="input"
                    id="r28-date"
                    name="deathDate"
                    type="date"
                    min={row.birthDate}
                    max={today}
                    defaultValue={row.deathDate ?? ""}
                  />
                </div>
              )}
            </div>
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
              Guardar
            </button>
          </div>
        </form>
      </div>
    </div>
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
  carry,
  levels,
  today,
  receivedBy: defaultBy,
  protocolUrl,
  onClose,
  onSaved,
}: {
  source: "formulario" | "foto";
  /** Fotos y datos comunes del renglón anterior de la misma planilla. */
  carry: Carry | null;
  levels: Level[];
  today: string;
  receivedBy: string;
  protocolUrl: string | null;
  onClose: () => void;
  onSaved: (code: string, discarded: string[], next: Carry | null) => void;
}) {
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [raw, setRaw] = useState<Record<string, string>>({});
  const [birthDate, setBirthDate] = useState(carry?.birthDate ?? today);
  const [birthTime, setBirthTime] = useState("");
  const [destination, setDestination] = useState("");
  const [levelId, setLevelId] = useState("");
  const [receivedBy, setReceivedBy] = useState(carry?.receivedBy ?? defaultBy);
  const [photos, setPhotos] = useState<PhotoPage[]>(() => carry?.photos ?? noPhotos());
  const [origin, setOrigin] = useState(carry?.origin ?? "");
  const [missing, setMissing] = useState<string | null>(null);
  /** «Guardar y pasar otro renglón»: el libro trae varios nacimientos por hoja. */
  const another = useRef(false);
  const [state, action, pending] = useActionState<ReceptionState, FormData>(createReceptionAction, undefined);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  const close = () => {
    releasePhotos(photos);
    onClose();
  };
  const notify = useEffectEvent((created: { code: string; discarded: string[] }) => {
    const next = another.current ? { photos, origin, birthDate, receivedBy } : null;
    if (!next) releasePhotos(photos);
    onSaved(created.code, created.discarded, next);
  });
  useEffect(() => {
    if (state?.created) notify(state.created);
  }, [state]);
  useEscape(close);

  // Solo se envía lo visible: lo que quedó en una rama cerrada no viaja (y el servidor poda igual).
  const visible = FIELDS.filter((f) => fieldVisible(values, f));
  const sent = Object.fromEntries(
    visible
      .filter((f) => values[f.key] !== null && values[f.key] !== undefined)
      .map((f) => [f.key, values[f.key]]),
  );
  const fromPhoto = source === "foto" && photos.some(Boolean);
  const payload = JSON.stringify({
    birthDate,
    birthTime,
    destination,
    levelId: destination === ADMITTING_DESTINATION ? levelId : "",
    receivedBy,
    // Sin foto elegida es una carga común, aunque se haya abierto desde el botón de la foto.
    source: fromPhoto ? "foto" : "formulario",
    photoOrigin: fromPhoto ? origin : "",
    photoPages: fromPhoto ? photos.filter(Boolean).length : 0,
    values: sent,
  });
  // Una recepción sin ningún dato del bebé o de la madre es un error de carga, no un nacimiento.
  const check = () => {
    const text = !Object.keys(sent).length
      ? fromPhoto
        ? "Las fotos no cargan los datos: pasá al menos la madre o un dato del bebé."
        : "Cargá al menos la madre o un dato del bebé."
      : null;
    setMissing(text);
    return !text;
  };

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
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div
        className={`modal-dialog${source === "foto" ? " modal-wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rec-title"
      >
        <form action={action} onSubmit={(e) => !check() && e.preventDefault()}>
          <input type="hidden" name="payload" value={payload} />
          <div className="modal-head">
            <h2 id="rec-title">{source === "foto" ? "Nueva recepción desde una foto" : "Nueva recepción"}</h2>
            <button className="icon-btn" type="button" aria-label="Cerrar ventana" onClick={close}>
              ✕
            </button>
          </div>
          <div className="modal-body">
            {source === "foto" ? (
              <>
                <p className="alert alert-warn mb-3" role="note">
                  <strong>La aplicación no lee las fotos.</strong> Sirven para tenerlas al lado mientras pasás
                  los datos al formulario. Quedan solo en esta ventana: no se guardan ni se envían.
                </p>
                <div className="rec-photo-split">
                  <PhotoPages pages={photos} origin={origin} onPages={setPhotos} onOrigin={setOrigin} />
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
            {(missing ?? state?.error) && (
              <p className="alert alert-danger mt-3" role="alert">
                {missing ?? state?.error}
              </p>
            )}
          </div>
          <div className="modal-foot">
            <button className="btn btn-secondary" type="button" onClick={close}>
              Cancelar
            </button>
            {fromPhoto && (
              <button
                className="btn btn-secondary"
                type="submit"
                disabled={pending}
                onClick={() => (another.current = true)}
              >
                Guardar y pasar otro renglón
              </button>
            )}
            <button
              className="btn btn-primary"
              type="submit"
              disabled={pending}
              onClick={() => (another.current = false)}
            >
              Guardar recepción
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
