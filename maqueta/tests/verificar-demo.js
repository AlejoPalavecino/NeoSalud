// Verifica que la cohorte de demostración permita recorrer todo el flujo (PED-07).
// Uso: node maqueta/tests/verificar-demo.js [--detalle]
const path = require("path");
global.window = global;
for (const f of ["data.js", "cohort.js", "engine.js", "schema.js", "timelines.js"]) require(path.join(__dirname, "..", f));
const D = window.NEOSALUD_DATA;
const E = window.NEOSALUD_ENGINE;
const S = window.NEOSALUD_SCHEMA;
const TL = window.NEOSALUD_TIMELINES;
const C = window.NEOSALUD_COHORT;
const detail = process.argv.includes("--detalle");

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`✗ ${msg}`); } };

const st = D.createSeedState();
st.patients.forEach((p) => { p.hosp = p.hosp || {}; TL.upgradeRecords(p); TL.seedSeries(p); D.ensureCareFields(p, E.REF_DATE); });
const active = st.patients.filter((p) => p.status === "hospitalizado" || p.status === "ingreso_incompleto");

// Pacientes con huecos a propósito (los nombra el guion).
const GAPS_ON_PURPOSE = new Set(st.patients.filter((p) => p.demoGaps).map((p) => p.id));


// Hitos con día de vida: en una internación corta no llegan a pasar, y sin día no son un hueco.
const START_DAYS = ["ironDay", "vitDDay", "zincDay", "vitAcdDay", "phosphateDay", "calciumDay", "enteralFullDay"];

// Completitud: con la misma regla de la exportación (NA = rama cerrada o sección que no aplica, no cuenta).
const schemaKeys = new Set([...S.ADMISSION_SECTIONS, ...S.HOSP_SECTIONS, ...S.DISCHARGE_SECTIONS].flatMap((s) => s.fields.map((f) => f.key)));
const dischargeKeys = new Set(S.DISCHARGE_SECTIONS.flatMap((s) => s.fields.map((f) => f.key)));
function completeness(p) {
  const t = E.buildExportTable([p]);
  const egresado = !(p.status === "hospitalizado" || p.status === "ingreso_incompleto");
  let total = 0, answered = 0;
  const missing = [];
  t.headers.forEach((h, i) => {
    const k = h[0], v = t.rows[0][i];
    if (!schemaKeys.has(k) || v === "NA") return;
    if (!egresado && dischargeKeys.has(k)) return;
    if (v === "" && START_DAYS.includes(k)) return;
    total++;
    if (v !== "") answered++; else missing.push(k);
  });
  return { pct: total ? Math.round((100 * answered) / total) : 100, missing };
}

check(active.length <= Number(st.serviceBeds || D.SERVICE_BEDS), `internados ${active.length} > ${st.serviceBeds || D.SERVICE_BEDS} cunas`);
const rows = st.patients.map((p) => ({ p, c: completeness(p) }));
for (const { p, c } of rows) {
  if (detail) console.log(`${p.id} ${p.fullName.padEnd(22)} ${String(p.status).padEnd(18)} ${String(p.sector || "-").padEnd(5)} ${String(c.pct).padStart(3)} %  ${c.missing.slice(0, 8).join(", ")}`);
  if (!GAPS_ON_PURPOSE.has(p.id)) check(c.pct >= 90, `${p.id} ${p.fullName}: ${c.pct} % completo (faltan ${c.missing.slice(0, 6).join(", ")}…)`);
}

// Los datos no se contradicen: la epicrisis concisa los pone uno al lado del otro (docs/16 PED-57).
for (const { p } of rows) {
  const lastDay = Math.round((new Date(p.discharge.date || E.REF_DATE) - new Date(p.birthDate)) / 864e5);
  for (const k of [...START_DAYS, "minWeightDay"]) check(!(Number(p.hosp[k]) > lastDay), `${p.id}: ${k} = ${p.hosp[k]} después del último día de internación (${lastDay})`);
  if (p.status !== "ingreso_incompleto" && [...(p.admission.diagnoses || []), ...(p.discharge.diagnoses || [])].some((c) => /^P59/.test(c))) check(p.hosp.hyperbili === "Sí", `${p.id}: internado por ictericia sin hiperbilirrubinemia`);
}

// Cada pestaña de Hospitalización tiene al menos un paciente con datos.
const has = (fn) => st.patients.some(fn);
check(has((p) => (p.hosp.respEvents || []).length > 1), "nadie con línea respiratoria");
check(has((p) => (p.hosp.catheters || []).length), "nadie con catéteres");
check(has((p) => (p.hosp.iaasEpisodes || []).length), "nadie con IAAS");
check(has((p) => (p.hosp.ropExams || []).length), "nadie con controles de ROP");
check(has((p) => (p.hosp.nutrEvents || []).length > 1), "nadie con línea nutricional");
check(has((p) => (p.hosp.transfusions || []).length), "nadie con transfusiones");

// Los antibióticos de la demo salen de la lista cerrada de la ficha (si no, la app no los podría elegir).
const abxList = new Set(D.ANTIBIOTICS || []);
for (const p of st.patients) for (const e of p.hosp.iaasEpisodes || []) for (const k of ["abx1", "abx2", "abx3"]) {
  if (e[k]) check(abxList.has(e[k]), `${p.id}: antibiótico fuera de lista «${e[k]}»`);
}

// Medicación al alta coherente y un alta pendiente (epicrisis sin firmar por un dato sin responder).
check(!st.patients.some((p) => p.discharge.requiresMeds === "Sí" && /^(sin medicaci|ningun)/i.test(String(p.discharge.medications || ""))), "«Requiere medicamentos: Sí» con «Sin medicación»");
check(has((p) => p.status === "egresado" && !p.epicrisisDraft.validated && p.discharge.requiresMeds === "Sí" && !p.discharge.medications), "falta el alta pendiente");

// Recorridos del guion (docs/11 PED-07).
const lvl = (p) => (p.levelHistory || []).map((h) => h.level);
check(has((p) => Number(p.gaWeeks) <= 26 && p.status === "egresado" && ["UCI", "UTI1", "UTI2", "CE"].every((l) => lvl(p).includes(l))), "falta el prematuro extremo que recorre los cuatro niveles hasta el alta");
check(has((p) => Number(p.gaWeeks) >= 30 && Number(p.gaWeeks) <= 32 && (p.hosp.iaasEpisodes || []).some((e) => /sepsis/i.test(e.syndrome || ""))), "falta el prematuro moderado con sepsis tardía");
check(has((p) => p.isolation && p.isolation.active && (p.isolation.types || []).includes("Protector")), "falta el aislamiento protector");
check(has((p) => p.admission.indicationProfile === "tpl-icter" && p.sector === "CE"), "falta el ingreso por ictericia en cuidados especiales");
check(has((p) => p.status === "fallecido"), "falta el fallecido");
check(has((p) => p.status === "ingreso_incompleto"), "falta el ingreso pendiente");
check(has((p) => p.hosp.neuro && p.hosp.neuro.therapeuticHypothermia === "Sí"), "falta la asfixia con hipotermia terapéutica");
const recs = C.generateReceptions(st.patients);
check(recs.length >= 25, `recepciones ${recs.length} < 25`);
check(recs.some((r) => !r.patientId && r.destination === "Internación conjunta"), "falta una recepción sin internación");

// Exportación: ninguna columna vacía en toda la demo.
const t = E.buildExportTable(st.patients);
const empty = t.headers.filter((h, i) => t.rows.every((r) => r[i] === "" || r[i] === "NA")).map((h) => h[0]);
if (detail) console.log("Columnas vacías o NA en toda la demo:", empty.join(", ") || "ninguna");

const avg = Math.round(rows.reduce((a, r) => a + r.c.pct, 0) / rows.length);
console.log(`Demo: ${st.patients.length} pacientes, ${active.length} internados, completitud media ${avg} %, ${recs.length} recepciones · ${fails ? fails + " fallas" : "todo verde"}`);
process.exit(fails ? 1 : 0);
