// Verifica los cortes 1 a 3 de la tercera tanda (docs/13): fecha de corte (PED-32), EG corregida
// (PED-31), método de EG (PED-22), suplementos (PED-25), Respiratorio sin habilitación (PED-23) y
// sección 6 con bloques 6.1… y guiones (PED-24) y neurología (PED-26 a PED-30), con casos ficticios.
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
// Fecha fija: con la fecha real, los días de CPAP crecen y la prueba fallaría sola.
const today = E.todayFor(blank, "2026-12-16");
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
ok("resumen sin suplementos: lo dice", E.generateInternmentSummary(none, "2026-11-22").includes("Suplementos: sin inicio registrado."));
ok("epicrisis sin suplementos: no los nombra (docs/16 PED-57)", !/Suplementos/.test(E.generateEpicrisisDraft(none)));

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

// docs/15 PED-50: Ictericia es un modelo de cuidados básicos, con sus tres bloques.
const withVmc = Object.assign(ind({ indicationProfile: "tpl-icter", indicationAddons: ["tpl-resp"] }), { sector: "CE" });
withVmc.hosp.respEvents = [{ id: "r1", day: 0, date: "2026-11-01", modality: "VMC" }];
const v6 = sec6(withVmc);
const heads = v6.filter((l) => /^6\.\d /.test(l));
eq("modelo Ictericia 6.1 a 6.3 y Respiratorio 6.4", heads, ["6.1 FEN (fluidos, electrolitos y nutrición):", "6.2 Cuidados de enfermería y fototerapia:", "6.3 Exámenes e interconsultas:", "6.4 Soporte respiratorio · VMI:"]);
const elegido = ind({ indicationAddons: ["tpl-resp"], indicationRespBlock: "tpl-resp-cn" });
elegido.hosp.respEvents = [{ id: "r1", day: 0, date: "2026-11-01", modality: "VMC" }];
ok("el bloque elegido manda sobre la modalidad registrada", sec6(elegido).includes("6.5 Soporte respiratorio · Naricera de bajo flujo:"));
ok("la modalidad sin elegir queda como «_____» (pendiente para firmar)", r6.some((l) => l.includes("_____")) && !c6.some((l) => /Modalidad a indicar/.test(l)));

// ---- Corte 3 · neurología (PED-26 a PED-30) ----
const TL = window.NEOSALUD_TIMELINES;
const neu = (neuro, studies, extra) => {
  const p = D.createBlankPatient({ id: "FICT-NEU", fullName: "Ficticio", birthDate: "2026-11-01", admitDate: "2026-11-01", gaWeeks: 39, gaDays: 0 });
  p.hosp = Object.assign(p.hosp || {}, { neuro: Object.assign({}, neuro), neuroImaging: (studies || []).map((r, i) => Object.assign({ id: `n${i}` }, r)) }, extra || {});
  return p;
};
// Frases completas, con «sin responder»: las del resumen. Las de la epicrisis, en verificar-pedidos-7.js.
const sec8 = (p, cut) => (cut ? E.generateInternmentSummary(p, cut) : E.generateEpicrisisDraft(p, { complete: true })).split("8. EVOLUCIÓN NEUROLÓGICA Y OFTALMOLÓGICA\n")[1].split("\n\n")[0].split("\n");
const COMPLETA = "Completa (72 h según protocolo)";
const INTERR = "Interrumpida antes de las 72 h";
const hypo = (n) => sec8(neu(Object.assign({ therapeuticHypothermia: "Sí" }, n))).find((l) => l.startsWith("Recibe"));

// PED-26
eq("hipotermia completa sin complicaciones: frase exacta del pedido", hypo({ hypoDuration: COMPLETA, rewarming: "Sin complicaciones" }),
  "Recibe hipotermia terapéutica durante 72 h según protocolo, con recalentamiento sin complicaciones.");
eq("hipotermia interrumpida con convulsiones", hypo({ hypoDuration: INTERR, hypoStopReason: "hipertensión pulmonar", rewarming: "Con convulsiones" }),
  "Recibe hipotermia terapéutica, interrumpida antes de las 72 h (motivo: hipertensión pulmonar); recalentamiento con convulsiones.");
eq("interrumpida sin motivo ni recalentamiento: sin responder", hypo({ hypoDuration: INTERR }),
  "Recibe hipotermia terapéutica, interrumpida antes de las 72 h (motivo: sin responder); recalentamiento: sin responder.");
eq("completa con otras complicaciones y detalle", hypo({ hypoDuration: COMPLETA, rewarming: "Con otras complicaciones", rewarmingDetail: "hipotensión" }),
  "Recibe hipotermia terapéutica durante 72 h según protocolo; recalentamiento con otras complicaciones (hipotensión).");
eq("solo «Sí»: no inventa las 72 h", hypo({}), "Recibe hipotermia terapéutica (duración: sin responder); recalentamiento: sin responder.");
eq("hipotermia No: sin frase", hypo({ therapeuticHypothermia: "No" }), undefined);
const closed = neu({ therapeuticHypothermia: "No", hypoDuration: INTERR, hypoStopReason: "x", rewarming: "Con convulsiones", rewarmingDetail: "y" });
eq("pasar hipotermia a No descarta las cuatro respuestas", S.discardClosedBranches(closed).map((d) => d.key),
  ["neuro.hypoDuration", "neuro.hypoStopReason", "neuro.rewarming", "neuro.rewarmingDetail"]);

// PED-27
const eeg = (type, date, eegFinding) => ({ type, date, eegFinding });
const eco = (usFinding) => ({ type: "Ecografía cerebral", date: "2026-11-04", usFinding });
ok("EEGa con crisis: fecha y resultado en el resumen", sec8(neu({}, [eeg("EEGa", "2026-11-02", "Con crisis eléctricas")]), "2026-11-10").some((l) => l.includes("EEGa (02/11/2026): con crisis eléctricas")));
eq("un estudio posterior al corte no entra", E.deriveElectro(neu({}, [])).count, 0);
ok("resumen al 01/11: sin el EEGa del 02/11", !sec8(neu({}, [eeg("EEGa", "2026-11-02", "Con crisis eléctricas")]), "2026-11-01").some((l) => l.includes("EEGa")));
eq("crisis: sin estudios no hay dato", E.deriveElectro(neu({})).seizures, "");
eq("crisis: «Pendiente» no es «No»", E.deriveElectro(neu({}, [eeg("EEG", "2026-11-02", "Pendiente")])).seizures, "");
eq("crisis: No con un estudio informado", E.deriveElectro(neu({}, [eeg("VideoEEG", "2026-11-02", "Normal")])).seizures, "No");
eq("crisis: Sí con alguno", E.deriveElectro(neu({}, [eeg("EEG", "2026-11-05", "Normal"), eeg("EEGa", "2026-11-02", "Con crisis eléctricas")])).seizures, "Sí");
const mixed = E.deriveNeuroImaging(neu({}, [eeg("EEG", "2026-11-05", "Normal"), eco("HIV grado II")]));
eq("los EEG no cuentan como imágenes", [mixed.count, mixed.usCount, mixed.worstUs], [1, 1, "HIV grado II"]);
const eegFields = (type) => TL.TIMELINES.neuroimg.fields.filter((f) => f.showIf && f.showIf({ type })).map((f) => f.key);
eq("EEGa pide solo el resultado del EEG", eegFields("EEGa"), ["eegFinding"]);
eq("la ecografía pide solo su hallazgo", eegFields("Ecografía cerebral"), ["usFinding"]);

// PED-28
const conv = (n) => sec8(neu(Object.assign({ seizures: "Sí" }, n))).find((l) => l.startsWith("Convulsiones"));
eq("dos fármacos y queda uno", conv({ acd1: "Fenobarbital", acd2: "Levetiracetam", acdFinal: ["Levetiracetam"] }), "Convulsiones tratadas con fenobarbital y levetiracetam; queda con levetiracetam.");
eq("queda sin fármacos", conv({ acd1: "Fenobarbital", acdFinal: ["Ninguno"] }), "Convulsiones tratadas con fenobarbital; queda sin anticonvulsivantes.");
eq("«Otro» toma el nombre cargado", conv({ acd1: "Fenobarbital", acd2: "Otro", acd2Other: "topiramato", acdFinal: ["Fenobarbital", "Otro"] }), "Convulsiones tratadas con fenobarbital y topiramato; queda con fenobarbital y topiramato.");
eq("convulsiones sin tratamiento cargado: sin responder", conv({}), "Convulsiones: Sí (anticonvulsivantes: sin responder); fármaco que queda: sin responder.");
eq("queda uno que no figura entre los usados: aviso", E.deriveAnticonvulsants(neu({ seizures: "Sí", acd1: "Fenobarbital", acdFinal: ["Lidocaína"] })).unlisted, ["Lidocaína"]);
const visible = (n, k) => S.conditionMet(neu(n), S.FIELD_BY_KEY[k]);
eq("el 2 aparece con el 1 y el 3 con el 2", [visible({ seizures: "Sí" }, "neuro.acd2"), visible({ seizures: "Sí", acd1: "Fenobarbital" }, "neuro.acd2"), visible({ seizures: "Sí", acd1: "Fenobarbital" }, "neuro.acd3")], [false, true, false]);
const noSeiz = neu({ seizures: "No", acd1: "Otro", acd1Other: "x", acd2: "Lidocaína", acd3: "Fenobarbital", acdFinal: ["Otro"] });
eq("pasar convulsiones a No descarta toda la rama", S.discardClosedBranches(noSeiz).map((d) => d.key), ["neuro.acd1", "neuro.acd1Other", "neuro.acd2", "neuro.acd3", "neuro.acdFinal"]);

// PED-29
const vent = (n, st) => sec8(neu(n, st || [eco("HIV grado III")])).find((l) => l.startsWith("Dilatación"));
eq("punciones y derivación subgaleal", vent({ hydrocephalus: "Sí", evacTaps: "Sí", evacTapsCount: 3, hydroSurgery: ["Derivación ventrículo-subgaleal"] }),
  "Dilatación ventricular posthemorrágica: Sí (punciones evacuadoras: 3; tratamiento: derivación ventrículo-subgaleal).");
eq("sin detalle: sin responder", vent({ hydrocephalus: "Sí" }), "Dilatación ventricular posthemorrágica: Sí (punciones evacuadoras: sin responder; tratamiento: sin responder).");
eq("punciones sin cantidad: no es 0", vent({ hydrocephalus: "Sí", evacTaps: "Sí", evacTapsCount: "", hydroSurgery: ["Sin dispositivo"] }), "Dilatación ventricular posthemorrágica: Sí (punciones evacuadoras: sí, cantidad sin responder; tratamiento: sin dispositivo).");
eq("solo con EEG la pregunta no aplica y no se escribe", vent({ hydrocephalus: "" }, [eeg("EEG", "2026-11-02", "Normal")]), undefined);
const mig = (v) => { const p = neu({ hydrocephalus: "Sí", hydroSurgery: v }, [eco("HIV grado III")]); S.migrateNeuroV3(p); S.migrateNeuroV3(p); return p.hosp.neuro.hydroSurgery; };
eq("migración: lo cargado se conserva", ["Sin cirugía", "Reservorio", "Derivación ventrículo-peritoneal", "Sí", ""].map(mig), [["Sin dispositivo"], ["Reservorio"], ["Derivación ventrículo-peritoneal"], ["Sí"], []]);
const old = neu({ hydrocephalus: "Sí", hydroSurgery: "Sin cirugía" }, [eco("HIV grado III")]);
old.epicrisisDraft = { snapshot: { "neuro.hydroSurgery": "Sin cirugía", neuroImaging: JSON.stringify([["2026-11-04", "Ecografía cerebral", "HIV grado III", undefined, undefined]]) } };
S.migrateNeuroV3(old);
eq("un borrador anterior no queda desfasado por el cambio de formato", E.computeDraftDiff(old, "epicrisis"), []);

// PED-30
const seed = D.createSeedState().patients;
const starts = (p) => sec8(p).map((l) => l.split(/[:(,]/)[0].trim());
eq("demo de asfixia: puntos 1 a 4 en orden", starts(seed.find((p) => p.id === "NEO-2026-000013")).slice(1, 5),
  ["Recibe hipotermia terapéutica", "Estudios electrofisiológicos", "Convulsiones tratadas con fenobarbital; queda con fenobarbital.", "Neuroimagen"]);
const alma = sec8(seed.find((p) => p.id === "NEO-2026-000001"));
ok("demo prematura: HIV y dilatación con punciones y derivación", alma.some((l) => /HIV grado III/.test(l)) && alma.includes("Dilatación ventricular posthemorrágica: Sí (punciones evacuadoras: 3; tratamiento: reservorio y derivación ventrículo-peritoneal)."));
eq("paciente en blanco: sin frases de lo no cargado", sec8(neu({})).slice(0, 2), ["Apneas: Sin responder | Hipotermia terapéutica: Sin responder | Convulsiones: Sin responder.", "Neuroimagen: sin estudios registrados."]);

// Exportación
const table = E.buildExportTable([neu({}), neu({ hydrocephalus: "Sí", hydroSurgery: ["Reservorio", "Derivación ventrículo-externa"] }, [eco("HIV grado III"), eeg("EEG", "2026-11-02", "Normal")])]);
const col = (k) => { const i = table.headers.findIndex((h) => h[0] === k); return table.rows.map((r) => r[i]); };
eq("exportación: vacío sin estudios, valores con estudios", [col("estudios_electrofisiologicos"), col("crisis_electricas"), col("neuro.hydroSurgery")], [["", 1], ["", "No"], ["NA", "Reservorio; Derivación ventrículo-externa"]]);
ok("el pseudonimizado no lleva el texto libre de la hipotermia", !E.buildExportTable([neu({})], { anon: true }).headers.some((h) => ["neuro.hypoStopReason", "neuro.rewarmingDetail"].includes(h[0])));

console.log(fails ? `Pedidos 3 · cortes 1 a 3: ${fails} de ${total} fallan` : `Pedidos 3 · cortes 1 a 3: ${total} casos · todos coinciden`);
process.exit(fails ? 1 : 0);
