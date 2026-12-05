// Verifica la exportación completa (PED-05) contra la cohorte ficticia y casos armados a mano.
// Uso: node maqueta/tests/verificar-exportacion.js
const path = require("path");
global.window = global;
for (const f of ["data.js", "cohort.js", "engine.js", "schema.js", "timelines.js"]) require(path.join(__dirname, "..", f));
const D = window.NEOSALUD_DATA;
const E = window.NEOSALUD_ENGINE;
const TL = window.NEOSALUD_TIMELINES;

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`✗ ${msg}`); } };

const patients = D.createSeedState().patients;
patients.forEach((p) => { p.hosp = p.hosp || {}; TL.upgradeRecords(p); TL.seedSeries(p); D.ensureCareFields(p, E.REF_DATE); });

// 1) Una columna por variable del esquema más las derivadas, y las mismas columnas en cada fila.
const S = window.NEOSALUD_SCHEMA;
const nFields = [S.ADMISSION_SECTIONS, S.HOSP_SECTIONS, S.DISCHARGE_SECTIONS].flat().reduce((a, s) => a + s.fields.length, 0);
const t = E.buildExportTable(patients);
check(t.headers.length === 2 + nFields + t.derived.length, `columnas: ${t.headers.length} ≠ 2 + ${nFields} + ${t.derived.length}`);
check(t.rows.every((r) => r.length === t.headers.length), "todas las filas tienen todas las columnas");
const col = (k) => t.headers.findIndex((h) => h[0] === k);
for (const k of ["dias_uci", "dias_uti1", "dias_uti2", "dias_ce", "dias_vm", "dias_cpap", "dias_o2", "dias_cvu", "dias_cau", "dias_picc", "dias_cvc", "dias_antibioticos", "dbp_jensen", "rop_peor_estadio", "nec", "cardio.chd"]) {
  check(col(k) >= 0, `falta la columna ${k}`);
}

// 2) Días por nivel: un recorrido armado a mano suma su estadía.
const demo = JSON.parse(JSON.stringify(patients[0]));
Object.assign(demo, { admitDate: "2026-08-01", dischargeDate: "2026-09-10", status: "egresado" });
demo.levelHistory = [{ date: "2026-08-01", level: "UCI" }, { date: "2026-08-15", level: "UTI1", from: "UCI" }, { date: "2026-08-25", level: "UCI", from: "UTI1" }, { date: "2026-08-30", level: "CE", from: "UCI" }];
const ld = E.deriveLevelDays(demo);
check(ld.days.UCI === 19 && ld.days.UTI1 === 10 && ld.days.UTI2 === 0 && ld.days.CE === 11, `días por nivel ${JSON.stringify(ld.days)}`);
check(ld.changes === 3 && ld.escalations === 1, `cambios ${ld.changes}, escaladas ${ld.escalations}`);
check(Object.values(ld.days).reduce((a, b) => a + b, 0) === E.getPatientStayDays(demo), "los días por nivel suman la estadía");
// Toda la cohorte: los días por nivel suman la estadía de cada paciente con recorrido.
for (const p of patients) {
  const d = E.deriveLevelDays(p);
  if (!d.known) continue;
  const sum = Object.values(d.days).reduce((a, b) => a + b, 0);
  check(sum === E.getPatientStayDays(p), `${p.id}: días por nivel ${sum} ≠ estadía ${E.getPatientStayDays(p)}`);
}

// 3) Antibióticos: suma de episodios; sin episodios y sin cerrar = sin dato, nunca 0.
const abx = (eps, cov) => E.deriveAntibioticDays({ hosp: { iaasEpisodes: eps, iaasCoverage: cov } });
check(abx([{ abx1: "Vancomicina", days: 10 }, { abx1: "Meropenem", days: 7 }], "completa") === 17, "antibióticos suman 17");
check(abx([], "incompleta") === "", "sin episodios ni cierre: vacío");
check(abx([], "completa") === 0, "sin episodios con IAAS cerrada: 0");
check(abx([{ abx1: "Vancomicina", days: "" }], "completa") === "", "días sin cargar: vacío");

// 4) Lo no registrado no se convierte en 0 ni «No»: un paciente en blanco exporta vacíos o NA.
const blank = JSON.parse(JSON.stringify(patients.find((p) => p.status === "ingreso_incompleto") || patients[0]));
blank.hosp = {}; blank.levelHistory = []; blank.admission = { diagnoses: [] }; blank.discharge = {};
TL.upgradeRecords(blank);
const bt = E.buildExportTable([blank]);
const bad = bt.headers.map((h, i) => [h[0], bt.rows[0][i]]).filter(([k, v]) => (v === 0 || v === "No") && !["aislamiento_actual", "estadia_dias"].includes(k));
check(!bad.length, `paciente en blanco con 0/No inventados: ${bad.map(([k, v]) => `${k}=${v}`).join(", ")}`);

// 5) Pseudonimizado: sin identificatorios y fechas a año-mes.
const a = E.buildExportTable(patients, { anon: true });
const keys = a.headers.map((h) => h[0]);
for (const k of ["nombre", "hc", "rnDni", "motherName", "motherDni", "fatherName", "birthTime"]) check(!keys.includes(k), `el pseudonimizado no debe traer ${k}`);
const bd = keys.indexOf("birthDate");
check(a.rows.every((r) => r[bd] === "" || /^\d{2}\/\d{4}$/.test(r[bd])), "fechas a mes/año en el pseudonimizado");
const tb = t.headers.findIndex((h) => h[0] === "birthDate");
check(t.rows.every((r) => r[tb] === "" || /^\d{2}\/\d{2}\/\d{4}$/.test(r[tb])), "fechas dd/mm/aaaa en la base maestra");

console.log(`Exportación: ${t.headers.length} columnas (${nFields} del esquema + ${t.derived.length} derivadas), ${t.rows.length} pacientes · ${fails ? fails + " fallas" : "todo verde"}`);
process.exit(fails ? 1 : 0);
