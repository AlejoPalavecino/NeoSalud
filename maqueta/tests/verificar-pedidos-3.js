// Verifica los cortes 1 y 2 de la tercera tanda (docs/13): fecha de corte (PED-32), EG corregida
// (PED-31), método de EG (PED-22), suplementos (PED-25), Respiratorio sin habilitación (PED-23) y
// sección 6 con bloques 6.1… y guiones (PED-24), con casos ficticios.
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

// ---- Corte 2 · PED-23 (Respiratorio sin habilitación, D25) y PED-24 (6.1–6.5 y guiones, D26) ----
const TPLS = D.createSeedState().indicationTemplates;
const sec6 = (p) => {
  const lines = E.generateAdmissionDraft(p, TPLS).split("\n");
  const i = lines.findIndex((l) => /^6\. INDICACIONES/.test(l));
  const j = lines.findIndex((l, k) => k > i && (l === "" || /^-{10,}/.test(l)));
  return lines.slice(i + 1, j);
};
const ind = (extra) => {
  const p = D.createBlankPatient({ id: "FICT-IND", fullName: "Ficticio", birthDate: "2026-11-01", admitDate: "2026-11-01", sector: "UCI", gaWeeks: 29, gaDays: 0 });
  p.hosp = p.hosp || {};
  Object.assign(p.admission, { indicationProfile: "tpl-uci" }, extra || {});
  return p;
};
const noResp = ind();
eq("sin soporte registrado, el paciente no tiene soporte", E.resolveIndications(noResp, TPLS).respSupport, false);
const base6 = sec6(noResp);
eq("cuatro encabezados 6.1–6.4 en el modelo UCI", base6.filter((l) => /^6\.\d /.test(l)).map((l) => l.slice(0, 4)), ["6.1 ", "6.2 ", "6.3 ", "6.4 "]);
ok("cada indicación lleva guion", base6.filter((l) => !/^6\.\d /.test(l)).every((l) => l.startsWith("- ")));
ok("ninguna indicación lleva número", !base6.some((l) => /^\d+\. /.test(l)));

const respNone = ind({ indicationAddons: ["tpl-resp"] });
const plan = E.resolveIndications(respNone, TPLS);
eq("Respiratorio se suma sin soporte registrado", plan.addons.map((t) => t.id), ["tpl-resp"]);
const r6 = sec6(respNone);
ok("sin bloque elegido: 6.5 «Soporte respiratorio:» y modalidad a completar", r6.includes("6.5 Soporte respiratorio:") && r6.some((l) => /^- Modalidad a indicar \(sin soporte registrado\): _____/.test(l)));

const respCnaf = ind({ indicationAddons: ["tpl-resp"], indicationRespBlock: "tpl-resp-cnaf" });
const c6 = sec6(respCnaf);
ok("bloque CNAF elegido a mano: 6.5 Soporte respiratorio · CNAF", c6.includes("6.5 Soporte respiratorio · CNAF:"));
ok("sin los bloques de VMI ni VNI", !c6.some((l) => /VMI|VNI/.test(l)));
eq("elegir el bloque no crea eventos respiratorios", (respCnaf.hosp.respEvents || []).length, 0);

const withVmc = ind({ indicationAddons: ["tpl-icter", "tpl-resp"] });
withVmc.hosp.respEvents = [{ id: "r1", day: 0, date: "2026-11-01", modality: "VMC" }];
const v6 = sec6(withVmc);
const heads = v6.filter((l) => /^6\.\d /.test(l));
eq("Respiratorio va 6.5 antes de Ictericia (6.6, con su nombre como encabezado)", heads.slice(4), ["6.5 Soporte respiratorio · VMI:", "6.6 Ictericia:"]);
const elegido = ind({ indicationAddons: ["tpl-resp"], indicationRespBlock: "tpl-resp-cn" });
elegido.hosp.respEvents = [{ id: "r1", day: 0, date: "2026-11-01", modality: "VMC" }];
ok("el bloque elegido manda sobre la modalidad registrada", sec6(elegido).includes("6.5 Soporte respiratorio · Naricera de bajo flujo:"));
ok("la modalidad sin elegir queda como «_____» (pendiente para firmar)", r6.some((l) => l.includes("_____")) && !c6.some((l) => /Modalidad a indicar/.test(l)));

console.log(fails ? `Pedidos 3 · cortes 1 y 2: ${fails} de ${total} fallan` : `Pedidos 3 · cortes 1 y 2: ${total} casos · todos coinciden`);
process.exit(fails ? 1 : 0);
