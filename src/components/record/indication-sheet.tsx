"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtAmount, fmtWeight } from "@/clinical-engine/format";
import { HOURS } from "@/clinical-engine/indication-grid";
import {
  blankRow,
  dxFor,
  fmtDose,
  hoursFrom,
  phpFlow,
  phpFrom,
  phpText,
  sheetPending,
  type BlockId,
  type SheetBlock,
  type SheetRow,
} from "@/clinical-engine/indication-sheet";
import {
  loadSheetAction,
  resetSheetAction,
  saveSheetAction,
  type SheetResult,
} from "@/app/(app)/pacientes/[code]/sheet-actions";
import type { SheetView } from "@/server/clinical/indication-sheet";
import { SheetTable, type SheetEdit } from "./sheet-table";
import { Modal } from "./sign-dialog";

// Hoja de indicaciones editable (docs/17 PED-59, portada de la maqueta). La app propone dosis finales y
// ml por hora con el peso; el médico decide. Se guarda sola y no cambia el texto del ingreso.

export function IndicationSheetPanel({
  code,
  institution,
  ready,
  canEdit,
  flush,
}: {
  code: string;
  institution: string;
  /** Hay un ingreso con su sección 6, o una hoja ya editada. */
  ready: boolean;
  /** Puede firmar y el bebé sigue internado. */
  canEdit: boolean;
  /** Guarda lo pendiente de la ficha: el peso y el N.º de caso salen de ahí. */
  flush: () => Promise<void>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <section className="panel" id="hoja-indicaciones">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Hoja de indicaciones</h2>
          <p className="panel-sub">
            Para enfermería y farmacia: dosis final, vía y horarios. Se arma con las indicaciones del ingreso,
            se edita y se descarga; el texto del ingreso no cambia
          </p>
        </div>
        <div className="page-actions">
          <button
            className="btn btn-primary"
            type="button"
            disabled={!ready}
            onClick={async () => {
              await flush();
              setOpen(true);
            }}
          >
            {canEdit ? "Editar y descargar la hoja" : "Ver y descargar la hoja"}
          </button>
        </div>
      </div>
      {!ready && (
        <div className="panel-body">
          <p className="field-hint" style={{ margin: 0 }}>
            Primero generá el borrador del ingreso: la hoja sale de su sección «6. INDICACIONES».
          </p>
        </div>
      )}
      {open && (
        <SheetDialog
          code={code}
          institution={institution}
          canEdit={canEdit}
          onClose={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      )}
    </section>
  );
}

function SheetDialog({
  code,
  institution,
  canEdit,
  onClose,
}: {
  code: string;
  institution: string;
  canEdit: boolean;
  onClose: () => void;
}) {
  const [result, setResult] = useState<SheetResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Antes de cerrar, la hoja guarda lo pendiente; si no puede, queda abierta con el aviso.
  const beforeCloseRef = useRef<() => Promise<boolean>>(async () => true);
  const close = async () => {
    // Con Escape la celda sigue con el foco: al soltarla, guarda lo escrito.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (await beforeCloseRef.current()) onClose();
  };
  useEffect(() => {
    let live = true;
    void loadSheetAction(code).then(
      (r) => live && setResult(r),
      () => live && setResult({ ok: false, error: "No se pudo abrir la hoja. Probá de nuevo." }),
    );
    return () => {
      live = false;
    };
  }, [code, attempt]);
  // Escape cierra igual que «Cerrar»: con lo escrito ya guardado.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") void close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  return (
    <Modal title="Hoja de indicaciones" className="modal-sheet" onClose={() => void close()}>
      {!result ? (
        <div className="modal-body">
          <p role="status">Abriendo la hoja…</p>
        </div>
      ) : !result.ok ? (
        <div className="modal-body">
          <div className="banner banner-danger" role="alert">
            <div>{result.error}</div>
          </div>
        </div>
      ) : (
        <SheetEditor
          key={attempt}
          code={code}
          institution={institution}
          initial={result.sheet}
          canEdit={canEdit && result.sheet.active}
          onReload={() => {
            setResult(null);
            setAttempt((n) => n + 1);
          }}
          beforeCloseRef={beforeCloseRef}
          onClose={() => void close()}
        />
      )}
    </Modal>
  );
}

function SheetEditor({
  code,
  institution,
  initial,
  canEdit,
  onReload,
  beforeCloseRef,
  onClose,
}: {
  code: string;
  institution: string;
  initial: SheetView;
  canEdit: boolean;
  onReload: () => void;
  beforeCloseRef: React.RefObject<() => Promise<boolean>>;
  onClose: () => void;
}) {
  const [view, setView] = useState(initial);
  const [blocks, setBlocks] = useState(initial.blocks);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const [askReset, setAskReset] = useState(false);

  // Lo último editado y lo último guardado. Los guardados van en fila: el siguiente usa la versión nueva.
  const live = useRef(initial.blocks);
  const stored = useRef({ blocks: initial.blocks, version: initial.version, source: initial.source });
  const queue = useRef(Promise.resolve(true));

  // Al salir de una celda tocando otra, se espera a que termine el toque para redibujar: si aparece el
  // botón de la dosis, el lugar tocado se corre y el toque se pierde.
  const pointer = useRef(false);
  useEffect(() => {
    const down = () => void (pointer.current = true);
    const up = () => void (pointer.current = false);
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", up, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", up, true);
    };
  }, []);

  /** Guarda lo pendiente. false = no se pudo; el aviso queda a la vista. */
  const save = useCallback(() => {
    queue.current = queue.current.then(async () => {
      const next = live.current;
      if (next === stored.current.blocks) return true;
      setStatus("saving");
      const { version, source } = stored.current;
      const r = await saveSheetAction(code, { blocks: next, source, version }).catch((): SheetResult => ({
        ok: false,
        error: "No se pudo guardar la hoja. Revisá la conexión y volvé a intentar.",
      }));
      if (!r.ok) {
        setStatus("idle");
        setError(r.error);
        return false;
      }
      stored.current = { blocks: next, version: r.sheet.version, source };
      setView(r.sheet);
      setError(null);
      setStatus("saved");
      return true;
    });
    return queue.current;
  }, [code]);

  // Con un error a la vista ya se avisó: se puede cerrar igual.
  useEffect(() => {
    beforeCloseRef.current = async () => error !== null || (await save());
    return () => {
      beforeCloseRef.current = async () => true;
    };
  }, [beforeCloseRef, error, save]);

  const apply = useCallback(
    (change: (blocks: SheetBlock[]) => SheetBlock[]) => {
      live.current = change(live.current);
      const show = () => setBlocks(live.current);
      if (pointer.current) document.addEventListener("pointerup", () => setTimeout(show, 0), { once: true });
      else show();
      void save();
    },
    [save],
  );

  const edit = useMemo<SheetEdit>(() => {
    const rows = (id: BlockId, f: (rows: SheetRow[]) => SheetRow[]) =>
      apply((all) => all.map((b) => (b.id === id ? { ...b, rows: f(b.rows) } : b)));
    const one = (id: BlockId, i: number, f: (r: SheetRow) => SheetRow) =>
      rows(id, (list) => list.map((r, k) => (k === i ? f(r) : r)));
    return {
      cell: (id, i, key, value, weight) =>
        one(id, i, (r) => {
          const next = { ...r, [key]: value };
          // El peso con el que se calculó acompaña a la dosis; si se reescribe a mano, deja de valer.
          if (key === "detail" || key === "text") {
            delete next.w;
            if (weight) next.w = weight;
          }
          return next;
        }),
      hour: (id, i, h) =>
        one(id, i, (r) => {
          const list = r.hours.includes(h)
            ? r.hours.filter((x) => x !== h)
            : r.hours.length
              ? [...r.hours, h]
              : hoursFrom(h, r.every);
          return { ...r, hours: HOURS.filter((x) => list.includes(x)) };
        }),
      add: (id) => rows(id, (list) => [...list, blankRow(id === "meds" ? "med" : "line")]),
      remove: (id, i) => rows(id, (list) => list.filter((_, k) => k !== i)),
    };
  }, [apply]);

  const download = async (format: "pdf" | "docx") => {
    const url = `/api/pacientes/${encodeURIComponent(code)}/indicaciones?formato=${format}`;
    // La pestaña se abre con el toque; si se abriera después de guardar, el navegador la bloquea.
    const tab = format === "pdf" ? window.open("", "_blank") : null;
    if (!(await save())) return tab?.close();
    if (tab) return tab.location.replace(url);
    const link = document.createElement("a");
    link.href = url;
    link.click();
  };

  const reset = async () => {
    setAskReset(false);
    await queue.current;
    const r = await resetSheetAction(code, stored.current.version).catch((): SheetResult => ({
      ok: false,
      error: "No se pudo volver a traer las indicaciones. Probá de nuevo.",
    }));
    if (!r.ok) return setError(r.error);
    stored.current = { blocks: r.sheet.blocks, version: r.sheet.version, source: r.sheet.source };
    live.current = r.sheet.blocks;
    setView(r.sheet);
    setBlocks(r.sheet.blocks);
    setStatus("idle");
    setError(null);
  };

  const weight = view.info.weightG;
  return (
    <>
      <div className="modal-body">
        {error && (
          <div className="banner banner-danger" role="alert">
            <div>
              <strong>No se guardó el último cambio.</strong> {error}
            </div>
            <button className="btn btn-secondary btn-sm" type="button" onClick={onReload}>
              Volver a abrir la hoja
            </button>
          </div>
        )}
        <p className="sheet-intro">
          {canEdit ? (
            <>
              Se edita acá, sobre la misma hoja. Donde haya una dosis por kilo (por ejemplo «50 mg/kg»), la
              app propone la dosis final con{" "}
              {weight === null ? "el peso" : <strong>{fmtWeight(weight)}</strong>}; vos decidís si la usás. Se
              guarda sola y el texto del ingreso no cambia.
            </>
          ) : view.active ? (
            "Con tu rol podés ver y descargar la hoja. La edita un médico que firma."
          ) : (
            "El paciente ya egresó: la hoja se puede ver y descargar, no editar."
          )}
        </p>
        <SheetAlerts view={view} blocks={blocks} canEdit={canEdit} />
        {canEdit && <PhpCalculator blocks={blocks} weightG={weight} edit={edit} />}
        <SheetTable info={view.info} blocks={blocks} institution={institution} edit={canEdit ? edit : null} />
        {canEdit && view.saved && (
          <p className="sheet-foot">
            Editada el {view.saved.at} por {view.saved.by}.{" "}
            {askReset ? (
              <>
                <strong>Se pierde lo editado.</strong>{" "}
                <button className="btn btn-danger btn-sm" type="button" onClick={reset}>
                  Sí, volver a traer
                </button>{" "}
                <button className="btn btn-secondary btn-sm" type="button" onClick={() => setAskReset(false)}>
                  No
                </button>
              </>
            ) : (
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => setAskReset(true)}>
                Volver a traer las indicaciones del ingreso
              </button>
            )}
          </p>
        )}
      </div>
      <div className="modal-foot">
        <span className="sheet-status" role="status">
          {status === "saving" ? "Guardando…" : status === "saved" ? "Guardado" : ""}
        </span>
        <button className="btn btn-secondary" type="button" onClick={onClose}>
          Cerrar
        </button>
        <button className="btn btn-secondary" type="button" onClick={() => void download("docx")}>
          Descargar Word
        </button>
        <button className="btn btn-primary" type="button" onClick={() => void download("pdf")}>
          Descargar PDF
        </button>
      </div>
    </>
  );
}

/** Lo que falta para que enfermería y farmacia puedan usar la hoja. No impide descargarla. */
function SheetAlerts({ view, blocks, canEdit }: { view: SheetView; blocks: SheetBlock[]; canEdit: boolean }) {
  const todo = sheetPending(blocks, view.info.weightG);
  const list = (names: string[]) => names.join(", ");
  const missing = [
    !view.weight && "el peso, para calcular las dosis",
    view.weight?.needsConfirmation &&
      `confirmar el peso: ${fmtWeight(view.weight.grams)} es ${view.weight.kind === "real" ? "el último cargado" : "el del nacimiento"}`,
    !view.info.caseNo && "el N.º de caso (se carga en «Identificación y nacimiento»)",
    todo.generic.length && `decir qué medicación y qué dosis en ${list(todo.generic.map((n) => `«${n}»`))}`,
    todo.perKg.length && `la dosis final de ${list(todo.perKg)}`,
    todo.noRoute.length && `la vía de ${list(todo.noRoute)}`,
    todo.blanks && `completar ${todo.blanks} «_____»`,
  ].filter((x): x is string => Boolean(x));
  return (
    <>
      {view.stale && (
        <div className="banner banner-warn" role="alert">
          <div>
            <strong>Cambiaron las indicaciones del ingreso después de editar esta hoja.</strong> La hoja sigue
            como la editaste.
          </div>
        </div>
      )}
      {todo.otherWeight.length > 0 && (
        <div className="banner banner-warn" role="alert">
          <div>
            <strong>Cambió el peso.</strong> Se calcularon con otro: {list(todo.otherWeight)}. Revisá esas
            dosis.
          </div>
        </div>
      )}
      {missing.length ? (
        <div className="sheet-todo">
          <strong>{canEdit ? "Antes de descargar, falta:" : "En esta hoja falta:"}</strong>
          <ul>
            {missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="sheet-todo is-ok">
          <strong>Completa:</strong> todas las medicaciones tienen vía y dosis final.
        </p>
      )}
    </>
  );
}

const PHP_FIELDS = [
  ["mlKgDay", "Aporte", "ml/kg/día"],
  ["dxPct", "Dextrosa", "%"],
  ["bagMl", "Preparar", "ml"],
] as const;

/** PHP: de ml/kg/día a ml/h con la concentración que se prepara. Escribe en la hoja solo si se toca. */
function PhpCalculator({
  blocks,
  weightG,
  edit,
}: {
  blocks: SheetBlock[];
  weightG: number | null;
  edit: SheetEdit;
}) {
  const rows = blocks.find((b) => b.id === "fen")?.rows ?? [];
  // Aporte y flujo escritos en el ingreso; la concentración y el volumen los decide el médico.
  const [origin] = useState(() =>
    phpFrom(
      rows
        .filter((r) => r.label.startsWith("PHP"))
        .map((r) => r.text)
        .join("\n"),
    ),
  );
  const [form, setForm] = useState({
    mlKgDay: origin.mlKgDay === null ? "" : String(origin.mlKgDay),
    dxPct: "",
    bagMl: "",
  });
  const number = (s: string) => (s === "" ? null : Number(s));
  const input = {
    weightG,
    mlKgDay: number(form.mlKgDay),
    dxPct: number(form.dxPct),
    bagMl: number(form.bagMl),
  };
  const flow = phpFlow(input);
  const text = phpText(input);
  const need = dxFor(origin.glucose, input.mlKgDay);
  return (
    <details className="sheet-php">
      <summary>Calcular el PHP con el peso</summary>
      <div className="sheet-php-row">
        {PHP_FIELDS.map(([key, label, unit]) => (
          <div className="field" key={key}>
            <label htmlFor={`php-${key}`}>{label}</label>
            <div className="sheet-unit">
              <input
                className="input num"
                id={`php-${key}`}
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
              <span>{unit}</span>
            </div>
          </div>
        ))}
        {rows.map((r, i) =>
          /^PHP\d/.test(r.label) ? (
            <button
              key={r.label}
              className="btn btn-secondary btn-sm"
              type="button"
              disabled={!text}
              onClick={() => text && edit.cell("fen", i, "text", text, weightG ?? undefined)}
            >
              Pasar a {r.label.replace(":", "")}
            </button>
          ) : null,
        )}
      </div>
      <p className="field-hint" role="status">
        {weightG === null ? "Falta el peso." : (text ?? "Completá el aporte y la concentración.")}
        {flow && input.bagMl !== null && input.bagMl > 0 && input.bagMl < flow.mlDay && (
          <strong> Los {fmtAmount(input.bagMl)} ml no alcanzan para 24 h.</strong>
        )}
        {need !== null &&
          ` Para los ${fmtDose(origin.glucose!)} mg/kg/min del ingreso haría falta dextrosa al ${fmtDose(Number(need.toFixed(1)))} %.`}
      </p>
    </details>
  );
}
