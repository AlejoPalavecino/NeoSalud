"use client";

import Link from "next/link";
import { useState } from "react";
import { fmtDate } from "@/clinical-engine/format";
import { fold, gaWeight } from "./format";

export type AdmissionListItem = {
  code: string;
  fullName: string;
  hc: string | null;
  gaWeeks: unknown;
  gaDays: unknown;
  birthWeight: unknown;
  admitDate: string | null;
  missingAdmission: number;
  group: "pending" | "signed";
  note: string;
};

// Fichas de ingreso por completar o firmar y firmadas (maqueta viewIngresos).
export function AdmissionList({ items }: { items: AdmissionListItem[] }) {
  const [q, setQ] = useState("");
  const match = (p: AdmissionListItem) =>
    !q || fold(`${p.fullName} ${p.hc ?? ""} ${p.code}`).includes(fold(q));
  const pending = items.filter((p) => p.group === "pending" && match(p));
  const signed = items.filter((p) => p.group === "signed" && match(p));
  const row = (p: AdmissionListItem, tone: "warn" | "ok") => (
    <Link key={p.code} className="he-item" href={`/pacientes/${p.code}/ingreso`}>
      <span className="he-item-name">{p.fullName}</span>
      <span className="he-item-meta">
        {gaWeight(p.gaWeeks, p.gaDays, p.birthWeight)} · ingresó {fmtDate(p.admitDate) || "—"}
      </span>
      <span className="he-item-foot">
        <span className={`status-pill status-${tone}`}>{p.note}</span>
        {p.missingAdmission > 0 && (
          <span className="he-pend">{p.missingAdmission} dato(s) del ingreso sin responder</span>
        )}
      </span>
    </Link>
  );
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Fichas de ingreso</h2>
          <p className="panel-sub">
            {pending.length} por completar o firmar · {signed.length} firmadas de internados
          </p>
        </div>
        <input
          className="input"
          type="search"
          placeholder="Buscar"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Buscar ficha de ingreso"
        />
      </div>
      <div className="panel-body he-items ing-list">
        {pending.length > 0 && (
          <>
            <h3 className="list-group">Por completar o firmar</h3>
            {pending.map((p) => row(p, "warn"))}
          </>
        )}
        {signed.length > 0 && (
          <>
            <h3 className="list-group">Firmadas</h3>
            {signed.map((p) => row(p, "ok"))}
          </>
        )}
        {!pending.length && !signed.length && <p className="empty-state">Ninguna ficha coincide.</p>}
      </div>
    </section>
  );
}
