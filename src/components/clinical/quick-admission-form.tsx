"use client";

import { useActionState, useState } from "react";
import { quickAdmissionAction } from "@/app/(app)/ingresos/actions";
import { levelLabel } from "@/clinical-engine/care-levels";
import { LevelProtocolHint } from "./level-protocol-hint";
import { Select } from "@/components/ui/select";

// Ingreso rápido (maqueta quickAdmissionFields): solo el nombre es obligatorio; lo que no se completa
// queda «Sin responder». La app nunca inventa datos clínicos.
export function QuickAdmissionForm({
  sectors,
  presetSector,
  today,
  protocolUrl,
}: {
  sectors: { id: string; name: string; description?: string | null }[];
  presetSector?: string;
  today: string;
  protocolUrl?: string | null;
}) {
  const [state, action, pending] = useActionState(quickAdmissionAction, undefined);
  // Tras crear, el formulario se vacía para seguir ingresando.
  const [formKey, setFormKey] = useState(0);
  const [lastCreated, setLastCreated] = useState<string | null>(null);
  if (state?.created && state.created.code !== lastCreated) {
    setLastCreated(state.created.code);
    setFormKey((k) => k + 1);
  }

  return (
    <form action={action} key={formKey} noValidate>
      {state?.created && (
        <p className="alert alert-ok mb-4" role="status">
          Ingresado: {state.created.fullName} · <span className="mono">{state.created.code}</span>
        </p>
      )}
      {state?.error && (
        <p className="alert alert-danger mb-4" role="alert">
          {state.error}
        </p>
      )}
      <div className="form-grid">
        <div className="field">
          <label htmlFor="np-name">
            Nombre o «RN de …» <span className="req">*</span>
          </label>
          <input
            className="input"
            id="np-name"
            name="fullName"
            placeholder="Ej. RN de Laura Rojas"
            required
          />
        </div>
        <div className="field">
          <label htmlFor="np-sex">Sexo</label>
          <Select className="select" id="np-sex" name="sex" defaultValue="">
            <option value="">Sin consignar</option>
            <option value="F">Femenino</option>
            <option value="M">Masculino</option>
            <option value="I">Indeterminado</option>
          </Select>
        </div>
        <div className="field">
          <label htmlFor="np-hc">N° de historia clínica</label>
          <input className="input mono" id="np-hc" name="hc" placeholder="Opcional" />
        </div>
        <div className="field">
          <label htmlFor="np-mother">Nombre de la madre</label>
          <input className="input" id="np-mother" name="motherName" placeholder="Opcional" />
        </div>
        <div className="field">
          <label htmlFor="np-bdate">Fecha de nacimiento</label>
          <input className="input" id="np-bdate" name="birthDate" type="date" max={today} />
        </div>
        <div className="field">
          <label htmlFor="np-adate">Fecha de ingreso a la unidad</label>
          <input
            className="input"
            id="np-adate"
            name="admitDate"
            type="date"
            defaultValue={today}
            max={today}
          />
        </div>
        <div className="field">
          <label htmlFor="np-sector">Nivel de cuidados</label>
          <Select className="select" id="np-sector" name="sectorId" defaultValue={presetSector ?? ""}>
            <option value="">Sin asignar</option>
            {sectors.map((s) => (
              <option key={s.id} value={s.id}>
                {levelLabel(s)}
              </option>
            ))}
          </Select>
          <LevelProtocolHint url={protocolUrl} />
        </div>
        <div className="field">
          <label htmlFor="np-gaw">EG semanas</label>
          <input
            className="input num"
            id="np-gaw"
            name="gaWeeks"
            type="number"
            min={22}
            max={43}
            placeholder="Opcional"
          />
        </div>
        <div className="field">
          <label htmlFor="np-gad">EG días</label>
          <input
            className="input num"
            id="np-gad"
            name="gaDays"
            type="number"
            min={0}
            max={6}
            placeholder="Opcional"
          />
        </div>
        <div className="field">
          <label htmlFor="np-wt">Peso al nacer (g)</label>
          <input
            className="input num"
            id="np-wt"
            name="birthWeight"
            type="number"
            min={300}
            max={6000}
            placeholder="Opcional"
          />
        </div>
      </div>
      <div className="form-actions">
        <button className="btn btn-secondary" type="submit" name="after" value="seguir" disabled={pending}>
          Crear y seguir ingresando
        </button>
        <button className="btn btn-primary" type="submit" name="after" value="ficha" disabled={pending}>
          Crear y completar la ficha
        </button>
      </div>
    </form>
  );
}
