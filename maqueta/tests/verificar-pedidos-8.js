// Verifica los pedidos del 30/12/2026 (docs/17): PED-59 hoja editable, PED-60 a PED-64, PED-66 tablero y
// PED-67 datos nuevos. Casos ficticios. Uso: node maqueta/tests/verificar-pedidos-8.js
const path = require("path");
global.window = global;
for (const f of ["brand.js", "data.js", "cohort.js", "engine.js", "schema.js", "timelines.js", "docview.js", "arrest.js", "xlsx.js", "sheet.js", "indicators.js"]) require(path.join(__dirname, "..", f));
const D = window.NEOSALUD_DATA;
const E = window.NEOSALUD_ENGINE;
const S = window.NEOSALUD_SCHEMA;
const C = window.NEOSALUD_COHORT;
const TL = window.NEOSALUD_TIMELINES;
const SH = window.NEOSALUD_SHEET;
const I = window.NEOSALUD_INDICATORS;
const A = window.NEOSALUD_ARREST;

let fails = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) { fails++; console.log(`✗ ${name}: esperado ${JSON.stringify(want)} · obtenido ${JSON.stringify(got)}`); }
};
const ok = (name, cond) => eq(name, !!cond, true);
const r2 = (v) => (v === null || v === undefined ? v : Math.round(v * 100) / 100);

// ---- PED-59 · dosis final, vía y horarios ----
{
  const dose = (t, w, every) => { const p = SH.doseProposal(t, w, every); return p && p.text; };
  eq("carga de cafeína: dosis final", dose("20 mg/kg", 1200), "24 mg (20 mg/kg)");
  eq("mantenimiento por día sin intervalo: lo dice", dose("10 mg/kg/día", 1200), "12 mg por día (10 mg/kg/día)");
  eq("por día cada 12 h: dosis de cada toma", dose("100 mg/kg/día", 1000, "12"), "50 mg (100 mg/kg/día)");
  eq("rango: no se elige", dose("5-10 mg/kg", 1000), null);
  eq("ya calculada: no se repite", dose("24 mg (20 mg/kg)", 1200), null);
  eq("sin peso: no calcula", dose("20 mg/kg", null), null);
  eq("horarios desde la primera toma", SH.hoursFrom(6, "8"), [6, 14, 22]);
  eq("vía: solo si está escrita", [SH.routeIn("50 mg endovenosa cada 12 h"), SH.routeIn("50 mg"), SH.routeIn("IV o VO")], ["IV", "", ""]);
  eq("intervalo: solo si es uno", [SH.everyIn("cada 12 h"), SH.everyIn("cada 6 h o cada 8 h")], ["12", ""]);
  // Caso del audio del médico: 200 ml de dextrosa al 10 % a 5 ml/hora.
  const php = SH.php({ weightG: 2000, mlKgDay: 60, dxPct: 10 });
  eq("PHP: 2 kg, 60 ml/kg/día, Dx 10 %", [r2(php.mlDay), r2(php.mlHour), r2(php.glucose)], [120, 5, 4.17]);
  ok("PHP: texto para enfermería", /^Dextrosa 10 %, 200 ml, a 5 ml\/h, IV, en infusión continua\./.test(SH.phpText({ weightG: 2000, mlKgDay: 60, dxPct: 10, bagMl: 200 })));
  eq("PHP sin volumen: nada", SH.php({ weightG: 2000, mlKgDay: "", dxPct: 10 }), null);
  const med = (name, detail) => Object.assign(SH.blankRow("med"), { name, detail });
  const todo = SH.pending([{ id: "x", title: "x", rows: [med("Antibióticos de primera línea", ""), med("Cafeína", "20 mg/kg")] }], 1000);
  eq("avisa lo que falta", [todo.generic.length, todo.noRoute, todo.perKg], [1, ["Cafeína"], ["Cafeína"]]);
}

// ---- PED-60 a PED-63 ----
{
  const p = D.createBlankPatient({ id: "FICT-8", fullName: "Ficticio", sex: "M", birthDate: "2026-11-01", admitDate: "2026-11-01", gaWeeks: 39, gaDays: 1, birthWeight: 3300 });
  p.admission.diagnoses = ["P59.9"];
  p.discharge = Object.assign(p.discharge || {}, { date: "2026-11-05", condition: "Derivado a otra institución", destination: "Hospital ficticio", transferReason: "Límite terapéutico (prestación que no hay acá)" });
  const t = E.generateEpicrisisDraft(p);
  ok("código después del diagnóstico y entre paréntesis", /\n\d+\. (?:\[Principal\] )?[^\n]+ \(CIE-10 P59\.9\)/.test(t));
  ok("motivo del traslado en la epicrisis", t.includes("Motivo: Límite terapéutico"));
  ok("n.º de caso: campo propio y dato identificatorio", S.FIELD_BY_KEY.caseNumber && S.FIELD_BY_KEY.hc);
  const vni = D.INDICATION_TEMPLATES.find((x) => x.id === "tpl-resp-vni");
  ok("VNI unificada", ["CPAP", "NIPPV"].every((m) => vni.modalities.includes(m)) && ["PEEP", "PIM", "FR", "flujo", "Ti", "FiO2"].every((k) => vni.text.includes(k)));
  eq("dos decimales por debajo de 1", [A.fmtAmount(0.06), A.fmtAmount(2.45)], ["0,06", "2,5"]);
}

// ---- PED-66 · tablero, contra cuentas hechas a mano ----
const mk = (id, over) => {
  const p = D.createBlankPatient(Object.assign({ id, fullName: id, sex: "F", hc: id, birthDate: over.admitDate, gaWeeks: 30, gaDays: 0, birthWeight: 1400 }, over));
  Object.assign(p, { status: over.status || "hospitalizado", dischargeDate: over.dischargeDate || null });
  p.admission = Object.assign(p.admission || {}, { origin: "Intramuros", originSector: "Sala de partos" }, over.adm);
  p.levelHistory = over.levels || [{ date: over.admitDate, level: "UCI" }];
  p.hosp = Object.assign({}, over.hosp);
  p.discharge = Object.assign({}, over.dis);
  return p;
};
const home = { condition: "Alta a domicilio" };
const patients = [
  mk("1", { admitDate: "2026-09-01", dischargeDate: "2026-09-11", status: "egresado", dis: home, gaWeeks: 25, gaDays: 6, birthWeight: 800, levels: [{ date: "2026-09-01", level: "UCI" }, { date: "2026-09-05", level: "UTI1" }],
    hosp: { respEvents: [{ date: "2026-09-01", modality: "VMC" }, { date: "2026-09-03", modality: "VAFO" }, { date: "2026-09-04", modality: "CPAP" }],
      catheters: [{ type: "CVU", insertDate: "2026-09-01", removeDate: "2026-09-04" }, { type: "PICC", insertDate: "2026-09-04", removeDate: "2026-09-06" }, { type: "CAU", insertDate: "2026-09-01", removeDate: "2026-09-02" }],
      nutrEvents: [{ date: "2026-09-02", route: "Parenteral", event: "Inicio" }, { date: "2026-09-05", route: "Parenteral", event: "Suspensión" }],
      cardioEvents: [{ date: "2026-09-02", dva: "Sí", dvaEnd: "2026-09-03" }] } }),
  // Entra y sale el mismo día: 1 día-paciente y estancia mínima 1.
  mk("2", { admitDate: "2026-09-10", dischargeDate: "2026-09-10", status: "egresado", dis: { condition: "Derivado a otra institución", transferReason: "Falta de capacidad (cama, equipo o personal)" }, adm: { origin: "Derivado de otra institución" }, gaWeeks: 38, birthWeight: 3000 }),
  // Reingresa a los 2 días por lo mismo, sin programar.
  mk("1b", { hc: "1", birthDate: "2026-09-01", admitDate: "2026-09-13", dischargeDate: "2026-09-20", status: "fallecido", dis: { condition: "Fallecido" }, adm: { origin: "Intramuros", originSector: "Guardia", readmission: "Sí", readmitPlanned: "No", readmitSame: "Sí" }, gaWeeks: 25, gaDays: 6, birthWeight: 800 })
];
const rec = (id, date, f, over) => Object.assign({ id, date, destination: "Internación conjunta", f: Object.assign({ motherName: `Madre ${id}`, deliveryType: "Vaginal", resuscitation: "No", gaWeeks: 39, gaDays: 0, birthWeight: 3200 }, f) }, over);
const receptions = [
  rec("a", "2026-09-01", { gaWeeks: 25, gaDays: 6, birthWeight: 800, resuscitation: "Sí", vppi: "Sí", intubation: "Sí" }, { patientId: "1", destination: "Neonatología" }),
  rec("b", "2026-09-02", { motherDni: "1", deliveryType: "Cesárea" }, { status28: { state: "Vivo" } }),
  rec("c", "2026-09-02", { motherDni: "1", deliveryType: "Cesárea" }, { status28: { state: "Fallecido", deathDate: "2026-09-12" } }),
  rec("d", "2026-09-05", { resuscitation: "" })
];
const model = I.build({ patients, receptions, beds: [{ from: "", beds: 2 }, { from: "2026-09-16", beds: 4 }], today: "2026-10-31" });
const sep = I.periodOf(model, "month", "2026-09");
const k = I.compute(model, sep, {});
const v = (x) => [x.n, x.d === null ? null : r2(x.d), r2(x.value)];
eq("R01 nacidos vivos y eventos (gemelar = un evento)", [k.R01.value, k.R01.events], [4, 3]);
eq("R04 cesárea por evento obstétrico", v(k.R04), [1, 3, 33.33]);
eq("R13 VPP: sin responder, aparte", [...v(k.R13), k.R13.missing], [1, 3, 33.33, 1]);
eq("R19 recepción crítica", v(k.R19), [1, 3, 33.33]);
eq("I01 pacientes y episodios", [k.I01.value, k.I01.episodes], [2, 3]);
eq("I02 nacidos acá que se internaron", v(k.I02), [1, 4, 25]);
eq("I03 nacidos acá sobre primeros ingresos", v(k.I03), [1, 2, 50]);
eq("I09 microprematuro: 25+6 y 800 g cuenta por EG", v(k.I09), [1, 2, 50]);
eq("microprematuro: bordes", [I.isMicro(182, 750), I.isMicro(181, 900), I.isMicro(200, 749), I.isMicro(null, 900), I.isMicro(null, 700)], [false, true, true, null, true]);
eq("A01 egresos", k.A01.value, 3);
eq("A06 falta de capacidad", v(k.A06), [1, 3, 33.33]);
eq("A07 reingreso a 72 h", v(k.A07), [1, 1, 100]);
eq("A10 estancia media y mediana (mínimo 1 día)", [...v(k.A10), k.A10.median], [18, 3, 6, 7]);
eq("O01 días-paciente: sin día de egreso, con el ingreso y egreso del mismo día", k.O01.value, 18);
eq("O05 ocupación con camas por fecha: 15 días × 2 + 15 × 4", v(k.O05), [18, 90, 20]);
eq("O06 día de mayor ocupación", v(k.O06), [2, 2, 100]);
eq("O10 giro-cama", v(k.O10), [3, 3, 1]);
eq("O12 intervalo de sustitución", v(k.O12), [72, 3, 24]);
eq("C01: el día del cambio cuenta el nivel más alto", k.C01.map((x) => x.n), [13, 5, 0]);
eq("C01 suma los días-paciente", k.C01.reduce((s, x) => s + x.n, 0), k.O01.value);
eq("C13 ARM: convencional y alta frecuencia, sin duplicar", [k.C13.value, k.C13.babies], [4, 1]);
eq("C15 vía central: el cambio de catéter es un día", [k.C15.value, k.C15.cua], [6, 2]);
eq("C09 NPT y DVA", [k.C09.find((x) => /parenteral/.test(x.label)).n, k.C09.find((x) => /vasoactivas/.test(x.label)).n], [4, 2]);
eq("C12 excluyente suma los días con soporte", k.C12.rows.reduce((s, x) => s + x.n, 0), k.C12.known);
eq("M01 bruta: por egresos", v(k.M01), [1, 3, 33.33]);
eq("M03 = M04 + M05, provisional por lo que falta", [k.M03.n, k.M04.n + k.M05.n, k.M03.value, k.M03.provisional, k.M03.unknown], [2, 2, 500, true, 1]);
eq("M13 seguimiento", v(k.M13), [3, 4, 75]);
const out = I.compute(model, sep, { origin: "out" });
eq("nacidos afuera: nacimientos y ocupación no corresponden", [out.R01.value, out.M03.value, out.O05.value], [null, null, null]);
const oct = I.compute(model, I.periodOf(model, "month", "2026-10"), {});
eq("denominador cero: no calculable, nunca 0 %", [oct.M01.value, oct.R04.value, oct.A07.value], [null, null, null]);
eq("cambio: cantidades en %, porcentajes en puntos, desde cero no se calcula",
  [I.change({ value: 6, unit: "n" }, { value: 4, unit: "n" }), I.change({ value: 30, unit: "pct" }, { value: 25, unit: "pct" }), I.change({ value: 3, unit: "n" }, { value: 0, unit: "n" }).kind], [{ kind: "pct", value: 50 }, { kind: "pp", value: 5 }, "nc"]);
eq("sin período previo cargado: no compara", I.previousOf(model, sep), null);
eq("estado a los 28 días: bordes", [
  I.status28(rec("x", "2026-09-01", {}), null, "2026-09-28").state, I.status28(rec("x", "2026-09-01", {}), null, "2026-09-29").state,
  I.status28(rec("x", "2026-09-01", {}, { status28: { state: "Fallecido", deathDate: "2026-09-28" } }), null, "2026-10-31").state,
  I.status28(rec("x", "2026-09-01", {}, { status28: { state: "Fallecido", deathDate: "2026-09-29" } }), null, "2026-10-31").state,
  I.status28(rec("x", "2026-09-01", {}, { destination: "Fallecido en sala de partos" }), null, "2026-09-02").state], ["pending", "unknown", "dead", "alive", "dead"]);

// ---- La demo da un tablero con datos y sin cuentas imposibles ----
{
  const st = D.createSeedState();
  st.patients.forEach((p) => { TL.upgradeRecords(p); D.ensureCareFields(p, E.REF_DATE); });
  const recs = C.generateReceptions(st.patients).concat(C.generateReceptionHistory(st.patients));
  const m = I.build({ patients: st.patients, receptions: recs, beds: [{ from: "", beds: 12 }], today: E.REF_DATE });
  for (const kind of ["month", "ytd", "r12"]) {
    const c = I.compute(m, I.periodOf(m, kind, "2026-11"), {});
    const bad = Object.entries(c).flatMap(([key, x]) => (Array.isArray(x) ? x.map((y) => [key, y]) : [[key, x]])).filter(([, x]) => x && x.unit === "pct" && x.value !== null && (x.value < 0 || (x.value > 100 && x.unit === "pct"))).map(([key]) => key);
    eq(`demo ${kind}: porcentajes entre 0 y 100`, bad, []);
    eq(`demo ${kind}: los niveles suman los días-paciente`, c.C01.reduce((s, x) => s + x.n, 0) + c.C03.missing, c.O01.value);
    eq(`demo ${kind}: el soporte excluyente suma los días de atención`, c.C12.rows.reduce((s, x) => s + x.n, 0) + c.C12.missing, c.DA);
  }
  eq("demo: todo nacido acá internado figura en Recepciones", m.eps.filter((e) => e.inborn && e.first && !e.rec).length, 0);
  eq("demo: recepciones sin repetir", new Set(recs.map((r) => r.id)).size, recs.length);
}

console.log(fails ? `${fails} de ${total} con error` : `Pedidos 8 · OK · ${total} casos`);
process.exit(fails ? 1 : 0);
