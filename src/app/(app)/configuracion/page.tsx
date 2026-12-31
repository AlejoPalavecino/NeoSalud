import { ConfigForm } from "@/components/config/config-form";
import { hasPermission, requirePagePermission } from "@/server/access";
import { financiersByKind, getSettings, kaiserIncidences, listTemplates } from "@/server/config/settings";
import { prisma } from "@/server/db/client";
import { env } from "@/server/env";
import { fmtDate } from "@/clinical-engine/format";
import { todayAR } from "@/server/clinical/today";
import {
  removeBedsAction,
  saveBedsAction,
  saveFinanciersAction,
  saveProtocolAction,
  saveSettingsAction,
  saveTemplateAction,
} from "./actions";
import { Select } from "@/components/ui/select";

export const metadata = { title: "Configuración · NeoSalud" };

export default async function ConfigPage() {
  const session = await requirePagePermission("viewConfig");
  const canEdit = await hasPermission(session, "manageConfig");
  const [settings, sectors, financiers, templates, occupancy, isolated] = await Promise.all([
    getSettings(prisma),
    prisma.sector.findMany({ orderBy: [{ rank: "asc" }, { sortOrder: "asc" }] }),
    financiersByKind(prisma),
    listTemplates(prisma),
    prisma.admission.groupBy({
      by: ["sectorId"],
      where: { status: { in: ["hospitalizado", "ingreso_incompleto"] } },
      _count: true,
    }),
    prisma.admission.groupBy({
      by: ["sectorId"],
      where: { status: { in: ["hospitalizado", "ingreso_incompleto"] }, isolationActive: true },
      _count: true,
    }),
  ]);
  const exampleFin = await prisma.financier.count({ where: { example: true, active: true } });
  const today = todayAR();
  const incidences = kaiserIncidences(settings.kaiserVersion);
  const fmt = (n: number) => n.toLocaleString("es-AR");

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Configuración</h1>
          <p className="page-desc">
            Datos de la institución, calculadoras, niveles de cuidado y cunas, catálogos y plantillas. Los
            usuarios y permisos están en Administración.
          </p>
        </div>
      </div>
      {!canEdit && (
        <p className="alert alert-info mb-4" role="note">
          Solo lectura: la configuración la modifica quien tenga el permiso «Modificar la configuración».
        </p>
      )}

      <div className="grid-equal">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Datos institucionales</h2>
              <p className="panel-sub">Aparecen en los PDF y alimentan las calculadoras</p>
            </div>
          </div>
          <div className="panel-body">
            <ConfigForm action={saveSettingsAction} canEdit={canEdit}>
              <div className="form-grid">
                <div className="field field-wide">
                  <label htmlFor="inst-name">Nombre de la institución y servicio</label>
                  <input className="input" id="inst-name" name="name" defaultValue={settings.name} />
                </div>
                <div className="field">
                  <label htmlFor="inst-kaiser-version">Versión de la calculadora Kaiser</label>
                  <Select
                    className="select"
                    id="inst-kaiser-version"
                    name="kaiserVersion"
                    defaultValue={settings.kaiserVersion}
                  >
                    <option value="2024">Actualización 2024 (tamizaje universal de EGB)</option>
                    <option value="2017">Original 2017</option>
                  </Select>
                </div>
                <div className="field">
                  <label htmlFor="inst-eos">
                    Incidencia local de sepsis precoz (/ 1.000 NV){" "}
                    <span className="badge-confirm">A confirmar</span>
                  </label>
                  <Select
                    className="select num"
                    id="inst-eos"
                    name="eosIncidence"
                    defaultValue={settings.eosIncidence ?? ""}
                  >
                    <option value="">Sin configurar (el Kaiser no calcula)</option>
                    {incidences.map((n) => (
                      <option key={n} value={n}>
                        {fmt(n)}
                      </option>
                    ))}
                  </Select>
                  <span className="field-hint">Valores que acepta la calculadora oficial</span>
                </div>
                <div className="field">
                  <label>Cierre de sesión por inactividad</label>
                  <p className="derived-val">{env().SESSION_IDLE_MINUTES} minutos</p>
                  <span className="field-hint">Se configura en el servidor (seguridad)</span>
                </div>
                <div className="field">
                  <label>Logo para el membrete de los PDF</label>
                  <p className="derived-val">Pendiente</p>
                  <span className="field-hint">Se carga al preparar la VPS (etapa 7)</span>
                </div>
              </div>
            </ConfigForm>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Niveles de cuidado y camas</h2>
              <p className="panel-sub">
                Las camas son del servicio e intercambiables; el nivel lo elige el médico. El aislamiento es
                aparte y puede indicarse en cualquier nivel
              </p>
            </div>
          </div>
          <div className="panel-body">
            <ConfigForm action={saveBedsAction} canEdit={canEdit} submitLabel="Guardar camas">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="inst-beds">Camas operativas</label>
                  <input
                    key={settings.serviceBeds}
                    className="input num"
                    id="inst-beds"
                    name="beds"
                    type="number"
                    min={0}
                    max={80}
                    defaultValue={settings.serviceBeds}
                  />
                  <span className="field-hint">
                    Las que se pueden usar de verdad, con personal y equipo.{" "}
                    {occupancy.reduce((n, o) => n + o._count, 0)} internados hoy
                  </span>
                </div>
                <div className="field">
                  <label htmlFor="inst-beds-from">Vigentes desde</label>
                  <input
                    className="input"
                    id="inst-beds-from"
                    name="from"
                    type="date"
                    max={today}
                    defaultValue={today}
                  />
                  <span className="field-hint">Para un mes pasado, poné su primer día</span>
                </div>
              </div>
            </ConfigForm>
            <p className="beds-title mt-3">
              Camas operativas por fecha <span>(el tablero calcula la ocupación con esto)</span>
            </p>
            <ul className="beds-list">
              {settings.beds.map((b) => (
                <li key={b.from ?? "inicio"}>
                  <strong className="num">{b.beds}</strong> {b.beds === 1 ? "cama" : "camas"}{" "}
                  {b.from
                    ? `desde el ${fmtDate(b.from)}`
                    : settings.beds.length > 1
                      ? "al principio"
                      : "en todo el período"}
                  {canEdit && b.from && (
                    <form action={removeBedsAction} className="inline">
                      <input type="hidden" name="from" value={b.from} />{" "}
                      <button
                        className="link-btn"
                        type="submit"
                        aria-label={`Quitar el cambio del ${fmtDate(b.from)}`}
                      >
                        Quitar
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
            <ConfigForm
              action={saveProtocolAction}
              canEdit={canEdit}
              className="mt-3"
              submitLabel="Guardar enlace"
            >
              <div className="field">
                <label htmlFor="inst-protocol">Enlace al protocolo de categorización (opcional)</label>
                <input
                  className="input"
                  id="inst-protocol"
                  name="levelProtocol"
                  type="url"
                  defaultValue={settings.levelProtocol ?? ""}
                  placeholder="https://…"
                />
                <span className="field-hint">
                  Si se carga, «Ver protocolo» ofrece además abrir el documento completo
                </span>
              </div>
            </ConfigForm>
            <div className="table-wrap" style={{ marginTop: 14 }}>
              <table className="clinical-table">
                <thead>
                  <tr>
                    <th>Nivel de cuidados</th>
                    <th>Internados</th>
                    <th>En aislamiento</th>
                  </tr>
                </thead>
                <tbody>
                  {sectors.map((s) => (
                    <tr key={s.id}>
                      <td>
                        {s.name}
                        {s.description && s.description !== s.name && (
                          <span className="field-hint"> · {s.description}</span>
                        )}
                      </td>
                      <td className="num">{occupancy.find((o) => o.sectorId === s.id)?._count ?? 0}</td>
                      <td className="num">{isolated.find((o) => o.sectorId === s.id)?._count ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Catálogos cerrados</h2>
            <p className="panel-sub">Listas que se eligen en lugar de escribir texto libre</p>
          </div>
        </div>
        <div className="panel-body">
          {exampleFin > 0 && (
            <p className="alert alert-warn mb-3" role="note">
              Lista de ejemplo de la maqueta: reemplazala por la de los financiadores con los que trabaja el
              servicio.
            </p>
          )}
          <ConfigForm action={saveFinanciersAction} canEdit={canEdit}>
            <div className="grid-equal">
              {(["Obra social", "Prepaga"] as const).map((kind) => (
                <div className="field" key={kind}>
                  <label htmlFor={`fin-${kind}`}>Financiadores · {kind} (uno por línea)</label>
                  <textarea
                    className="textarea"
                    id={`fin-${kind}`}
                    name={kind}
                    rows={8}
                    defaultValue={(financiers[kind] ?? []).join("\n")}
                  />
                </div>
              ))}
            </div>
          </ConfigForm>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Plantillas de indicaciones</h2>
            <p className="panel-sub">
              Al final del ingreso se elige un modelo por nivel (UCI, UTI, Básico) y se suman complementos.
              Llenan la sección 6 del borrador (editable). «Indicaciones al alta» precarga las indicaciones
              del egreso. Una indicación por línea; las plantillas nuevas son complementos
            </p>
          </div>
        </div>
        <div className="panel-body">
          <div className="banner banner-info">
            <div>
              Modelos UCI, UTI y Básico y bloques respiratorios con el texto del servicio (10/12/2026).
              «_____» es un dato a completar en el borrador; una línea que termina en «:» es un encabezado de
              bloque. Los marcados «ejemplo» siguen pendientes del servicio.
            </div>
          </div>
          {/* Misma tarjeta que la maqueta (viewConfiguracion): nombre arriba, tipo y «Activa» debajo, el
              texto y el botón al pie. El <form> es display: contents para que la tarjeta alinee sus filas. */}
          <div className="tpl-list">
            {[...templates, ...(canEdit ? [null] : [])].map((t) => {
              const id = t?.id ?? "nueva";
              return (
                <div key={id} className={`tpl-card tpl-card-form${t && !t.active ? " is-off" : ""}`}>
                  <ConfigForm
                    action={saveTemplateAction}
                    canEdit={canEdit}
                    className="contents"
                    submitLabel={t ? "Guardar plantilla" : "Agregar complemento"}
                  >
                    <input type="hidden" name="id" value={t?.id ?? ""} />
                    <div className="tpl-head">
                      <input
                        className="input"
                        id={`tpl-name-${id}`}
                        name="name"
                        aria-label={t ? "Nombre de la plantilla" : "Nombre del complemento nuevo"}
                        placeholder={t ? undefined : "Nuevo complemento"}
                        defaultValue={t?.name ?? ""}
                      />
                      <span className="tpl-kind">
                        {!t
                          ? "Complemento nuevo"
                          : t.kind === "base"
                            ? `Modelo · ${t.levels.map((l) => sectors.find((s) => s.id === l)?.name ?? l).join(", ")}`
                            : t.kind === "resp-block"
                              ? `Bloque de «Respiratorio» · ${t.modalities.join(", ")}`
                              : t.kind === "discharge"
                                ? "Indicaciones al alta · precarga el egreso"
                                : t.requires === "respSupport"
                                  ? "Complemento · suma el bloque de la modalidad actual o el elegido"
                                  : "Complemento"}
                      </span>
                      {t?.example && <span className="badge-confirm">ejemplo</span>}
                      <label className="tpl-active">
                        <input type="checkbox" name="active" defaultChecked={t ? t.active : true} /> Activa
                      </label>
                    </div>
                    <textarea
                      className="textarea"
                      id={`tpl-text-${id}`}
                      name="text"
                      rows={5}
                      aria-label={t ? `Indicaciones de ${t.name}` : "Indicaciones del complemento nuevo"}
                      defaultValue={t?.text ?? ""}
                    />
                  </ConfigForm>
                </div>
              );
            })}
          </div>
          {!canEdit && (
            <p className="field-hint" style={{ margin: "12px 0 0" }}>
              Solo Jefatura puede editar las plantillas.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
