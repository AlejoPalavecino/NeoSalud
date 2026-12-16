// Verifica el corte 1 de la tercera tanda (docs/13): fecha de corte (PED-32), EG corregida (PED-31),
// método de EG (PED-22) y suplementos (PED-25), con casos ficticios.
// Uso: node maqueta/tests/verificar-pedidos-3.js
const path = require("path");
global.window = global;
for (const f of ["data.js", "cohort.js", "engine.js", "schema.js", "timelines.js"]) require(path.join(__dirname, "..", f));
const D = window.NEOSALUD_DATA;
const E = window.NEOSALUD_ENGINE;
const S = window.NEOSALUD_SCHEMA;

let fails = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) { fails++; console.log(`✗ ${name}: esperado ${JSON.stringify(want)} · obtenido ${JSON.stringify(got)}`); }
};
const ok = (name, cond) => eq(name, !!cond, true);

// ---- PED-32 · «hoy» por paciente ----
eq("demo (ingreso antes del REF_DATE): hoy es el REF_DATE", E.todayFor({ admitDate: "2026-11-01" }, "2026-12-16"), E.REF_DATE);
eq("ingreso posterior al REF_DATE: hoy es la fecha real", E.todayFor({ admitDate: "2026-12-15" }, "2026-12-16"), "2026-12-16");
eq("ingreso a futuro: nunca antes del ingreso", E.todayFor({ admitDate: "2027-01-05" }, "2026-12-16"), "2027-01-05");
eq("sin fechas: REF_DATE", E.todayFor({}, "2026-12-16"), E.REF_DATE);
eq("la fecha real nunca queda antes del REF_DATE", E.latestToday("2026-10-01"), E.REF_DATE);

// Paciente cargado en diciembre: el resumen al corte cuenta sus registros (antes salía todo al 22/11).
const blank = D.createBlankPatient({ id: "FICT-DIC", fullName: "Paciente Ficticio", sex: "F", birthDate: "2026-12-14", admitDate: "2026-12-14", sector: "UCI", gaWeeks: 30, gaDays: 2, birthWeight: 1400 });
blank.hosp = blank.hosp || {};
blank.hosp.respEvents = [{ id: "r1", day: 0, date: "2026-12-14", modality: "CPAP", fio2: 30, event: "Inicio de soporte" }];
const today = E.todayFor(blank);
ok("el corte por defecto no queda antes del ingreso", today >= blank.admitDate);
const summary = E.generateInternmentSummary(blank, today);
ok("el resumen al corte incluye el CPAP del 14/12", /CPAP/.test(summary));
ok("el resumen no dice «sin eventos respiratorios registrados»", !/Sin eventos respiratorios registrados/.test(summary));
ok("leyenda con la fecha de corte elegida", summary.includes(`Paciente internado al ${E.fmtDate(today)}`));
const early = E.generateInternmentSummary(blank, "2026-12-13");
const respOf = (t) => t.split("4. EVOLUCIÓN RESPIRATORIA\n")[1].split("\n\n")[0];
ok("con el corte de hoy, la sección respiratoria cuenta 2 d de CPAP", /CPAP 2 d/.test(respOf(summary)));
ok("un corte anterior al ingreso deja afuera el CPAP", /Sin eventos respiratorios registrados/.test(respOf(early)));

// ---- PED-31 · EG corregida ----
const cga = (p, d) => E.fmtCorrectedGa(E.correctedGa(p, d));
eq("28+3 en su día 10 → 29+6", cga({ gaWeeks: 28, gaDays: 3, birthDate: "2026-11-01" }, "2026-11-11"), "29+6");
eq("día 0 → la EG al nacer", cga({ gaWeeks: 28, gaDays: 3, birthDate: "2026-11-01" }, "2026-11-01"), "28+3");
eq("cambio de semana: 28+6 + 1 día → 29+0", cga({ gaWeeks: 28, gaDays: 6, birthDate: "2026-11-01" }, "2026-11-02"), "29+0");
eq("EG sin días: aproximada desde +0", cga({ gaWeeks: 30, gaDays: "", birthDate: "2026-11-01" }, "2026-11-04"), "≈ 30+3");
eq("sin EG: no se calcula", E.correctedGa({ gaWeeks: "", birthDate: "2026-11-01" }), null);
eq("sin fecha de nacimiento: no se calcula", E.correctedGa({ gaWeeks: 30, birthDate: "" }), null);
eq("fecha anterior al nacimiento: no se calcula", E.correctedGa({ gaWeeks: 30, birthDate: "2026-11-10" }, "2026-11-01"), null);

// ---- PED-22 · método de EG ----
const gaMethod = S.FIELD_BY_KEY.gaMethod;
eq("cuatro opciones nuevas", gaMethod.options, ["FUM confiable", "Ecografía precoz (< 14 sem)", "Ecografía tardía (≥ 14 sem)", "Examen físico (Capurro / Ballard)"]);
ok("«< 20 sem» ya no se ofrece", !gaMethod.options.includes("Ecografía precoz (< 20 sem)"));
ok("«< 20 sem» se lee como opción anterior", /opción anterior/.test(gaMethod.legacy["Ecografía precoz (< 20 sem)"]));

// ---- PED-25 · suplementos ----
for (const k of ["vitAcdDay", "phosphateDay", "calciumDay"]) ok(`campo ${k} en Nutrición`, S.FIELD_BY_KEY[k] && S.FIELD_BY_KEY[k].type === "number");
const sup = D.createBlankPatient({ id: "FICT-SUP", fullName: "Ficticio", birthDate: "2026-11-01", admitDate: "2026-11-01" });
sup.hosp = Object.assign(sup.hosp || {}, { ironDay: 28, vitAcdDay: 14, calciumDay: "" });
const epi = E.generateEpicrisisDraft(sup);
ok("epicrisis: solo los suplementos registrados", epi.includes("Suplementos: hierro (DDV 28), vitaminas A-C-D (DDV 14)."));
ok("epicrisis: calcio vacío no aparece como 0", !/calcio/.test(epi.split("Suplementos:")[1].split("\n")[0]));
const none = D.createBlankPatient({ id: "FICT-SUP2", fullName: "Ficticio", birthDate: "2026-11-01", admitDate: "2026-11-01" });
ok("epicrisis sin suplementos: lo dice", E.generateEpicrisisDraft(none).includes("Suplementos: sin inicio registrado."));

console.log(fails ? `Pedidos 3 · corte 1: ${fails} de ${total} fallan` : `Pedidos 3 · corte 1: ${total} casos · todos coinciden`);
process.exit(fails ? 1 : 0);
