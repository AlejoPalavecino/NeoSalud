// Verifica los pedidos de la reunión de diciembre (docs/14, PED-35 a PED-45) que no dependen de la
// pantalla, con casos ficticios. Uso: node maqueta/tests/verificar-pedidos-5.js
const path = require("path");
global.window = global;
for (const f of ["data.js", "cohort.js", "engine.js", "schema.js", "timelines.js", "docview.js", "docx.js", "arrest.js", "vademecum.js", "catalogs.js", "xlsx.js", "growth.js"]) require(path.join(__dirname, "..", f));
const D = window.NEOSALUD_DATA;
const E = window.NEOSALUD_ENGINE;
const S = window.NEOSALUD_SCHEMA;
const TL = window.NEOSALUD_TIMELINES;
const A = window.NEOSALUD_ARREST;
const G = window.NEOSALUD_GROWTH;
const V = window.NEOSALUD_DOCVIEW;
const X = window.NEOSALUD_XLSX;

let fails = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) { fails++; console.log(`✗ ${name}: esperado ${JSON.stringify(want)} · obtenido ${JSON.stringify(got)}`); }
};
const ok = (name, cond) => eq(name, !!cond, true);
const baby = (extra) => {
  const p = D.createBlankPatient(Object.assign({ id: "FICT-1", fullName: "Ficticio", sex: "M", birthDate: "2026-10-01", admitDate: "2026-10-01", gaWeeks: 28, gaDays: 0, birthWeight: 1000 }, extra));
  p.hosp = p.hosp || {};
  p.discharge = p.discharge || {};
  return p;
};

// ---- PED-36 · controles con fecha libre ----
const W = TL.TIMELINES.weight;
const p = baby();
const rec = (date, weight, more) => Object.assign({ id: `w${date}`, date, weight, length: "", hc: "" }, more);
eq("control válido", W.validate(rec("2026-10-15", 1200), p, []), null);
ok("sin medidas no se guarda", W.validate(rec("2026-10-15", ""), p, []));
ok("fecha futura no", W.validate(rec("2027-10-15", 1200), p, []));
ok("antes del nacimiento no", W.validate(rec("2026-09-15", 1200), p, []));
ok("peso en kilos no", W.validate(rec("2026-10-15", 1.2), p, []));
ok("misma fecha no se duplica", W.validate(Object.assign(rec("2026-10-15", 1200), { id: "otro" }), p, [rec("2026-10-15", 1100)]));
p.hosp.weightControls = [rec("2026-10-15", 1200, { length: 38 }), rec("2026-10-22", 1330)];
eq("la hoja de paro propone el último peso", A.weightOptions(p, "2026-11-01")[0].grams, 1330);
eq("a una fecha anterior no usa el peso posterior", A.weightOptions(p, "2026-10-16")[0].grams, 1200);

// ---- PED-37 · curvas ----
const pts = G.points(p, "weight");
eq("puntos: solo lo cargado, en orden", pts.map((d) => d.y), [1000, 1200, 1330]);
eq("eje en EG corregida", pts.map((d) => [d.ga.weeks, d.ga.days]), [[28, 0], [30, 0], [31, 0]]);
eq("talla: solo el control que la trae", G.points(p, "length").map((d) => d.y), [38]);
eq("sin sexo no hay curvas de referencia", G.curves("weight", "").length, 0);
const p50 = G.curves("weight", "M").find((c) => c.id === "P50").pts.find((q) => q[0] === 28)[1];
eq("P50 del gráfico = percentil 50 de la evaluación seriada", Math.round(Number(E.calcGrowth("fenton", "weight", 28, 0, "M", p50).percentile)), 50);
const ns = G.nutritionSummary(p, "2026-11-01");
ok("resumen nutricional con peso al nacer y evolución", ns.includes("Peso al nacer: 1.000 g") && ns.includes("22/10/2026 (31+0): peso 1.330 g"));
ok("sin eventos: lo dice, no inventa días de NPT", ns.includes("Sin eventos nutricionales registrados.") && !/parenteral: 0/i.test(ns));
ok("talla al nacer sin cargar: Sin responder", ns.includes("Talla al nacer: Sin responder"));

// ---- PED-38 y PED-39 · indicaciones ----
const T = D.INDICATION_TEMPLATES;
const blockFor = (m) => T.filter((t) => t.kind === "resp-block" && (t.modalities || []).includes(m)).map((t) => t.id);
eq("una sola opción por modalidad", ["VMC", "VAFO", "CPAP", "NIPPV", "O2"].map(blockFor), [["tpl-resp-vmi"], ["tpl-resp-vafo"], ["tpl-resp-vni"], ["tpl-resp-nippv"], []]);
ok("alta frecuencia y halo sin parámetros inventados", ["tpl-resp-vafo", "tpl-resp-halo"].every((id) => { const t = T.find((x) => x.id === id); return t.confirm && !/\d/.test(t.text); }));
const ict = baby();
ict.admission.indicationProfile = "tpl-icter";
const plan = E.resolveIndications(ict, T);
eq("Ictericia es el modelo", plan.base && plan.base.id, "tpl-icter");
eq("no se propone por nivel", ["UCI", "UTI1", "UTI2", "CE"].map((sector) => { const q = baby({ sector }); return (E.resolveIndications(q, T).base || {}).id === "tpl-icter"; }), [false, false, false, false]);

// ---- PED-40 · Excel ----
const section = ["6. INDICACIONES MÉDICAS AL INGRESO", "6.1 Hidratación:", "- Plan <A> & B", "6.2 Farmacológico:", "- Ampicilina _____", "", "Sugerencias automáticas (revisar):", "- Aviso de la app"];
const groups = X.indicationGroups(section);
eq("grupos y renglones tal cual, sin avisos de la app", groups.map((g) => [g.title, g.lines]), [["Hidratación", ["Plan <A> & B"]], ["Farmacológico", ["Ampicilina _____"]]]);
eq("24 horas, de 8 a 7", [X.HOURS.length, X.HOURS[0], X.HOURS[23]], [24, 8, 7]);
const info = { institution: "Hospital", head: ["Paciente: Ficticio"], origin: "Borrador", signed: false, section, meds: ["AMPICILINA 1 g"], routes: ["EV"] };
const sheets = X.indicationsSheets(info);
eq("hojas", sheets.map((x) => x.name), ["Indicaciones", "Farmacia", "Listas"]);
const flat = (sh) => sh.rows.flatMap((r) => r.cells.map((c) => c && c[0]));
ok("borrador marcado en las dos hojas", sheets.slice(0, 2).every((x) => flat(x).includes("BORRADOR · SIN VALIDAR")));
ok("firmado: sin marca", !flat(X.indicationsSheets(Object.assign({}, info, { signed: true }))[0]).includes("BORRADOR · SIN VALIDAR"));
ok("farmacia: solo lo farmacológico", flat(sheets[1]).includes("Ampicilina _____") && !flat(sheets[1]).includes("Plan <A> & B"));
const xl = Buffer.from(X.workbook(sheets)).toString("utf8");
ok("XML escapado y cuadrícula sin horas precargadas", xl.includes("Plan &lt;A&gt; &amp; B") && xl.startsWith("PK"));

// ---- PED-41 · formato sin tocar el texto ----
const st = D.createSeedState();
st.patients.forEach((x) => { x.hosp = x.hosp || {}; TL.upgradeRecords(x); TL.seedSeries(x); D.ensureCareFields(x, E.REF_DATE); });
const words = (t) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/[=_\-•|]+/g, " ").replace(/\s+/g, " ").trim().split(" ").join("");
const strip = (h) => h.replace(/<[^>]+>/g, " ");
let lost = 0;
st.patients.forEach((x) => [E.generateAdmissionDraft(x, T), E.generateEpicrisisDraft(x)].forEach((t) => { if (words(strip(V.toHtml(t))) !== words(t)) { if (!lost) { const a = words(strip(V.toHtml(t))), b = words(t); let i = 0; while (a[i] === b[i]) i++; console.log("   ", a.slice(i - 40, i + 40), "\n   ", b.slice(i - 40, i + 40)); } lost++; } }));
eq("los documentos de los 30 pacientes conservan todas las palabras y su orden", lost, 0);
ok("texto escapado", !V.toHtml("- <img src=x>").includes("<img"));
const doc = V.parse(E.generateAdmissionDraft(st.patients[0], T)).map((b) => b.t);
ok("ingreso con título, secciones y datos", ["title", "h1", "h2", "li", "data"].every((t) => doc.includes(t)));

// ---- PED-42 · prematurez y screening ----
const term = baby({ gaWeeks: 39, birthWeight: 3300 });
const rop = S.HOSP_SECTIONS.find((x) => x.id === "h-rop");
eq("término sin responder: ROP no cuenta", E.sectionApplies(term, rop.applies, rop), false);
term.hosp.ropScreening = "Sí";
eq("término con ROP respondida: se conserva", E.sectionApplies(term, rop.applies, rop), true);
eq("término sin controles: fuera de riesgo", E.deriveRopWorst(baby({ gaWeeks: 39, birthWeight: 3300 })).inRisk, false);
const secOf = (k) => [...S.ADMISSION_SECTIONS, ...S.HOSP_SECTIONS, ...S.DISCHARGE_SECTIONS].filter((x) => x.fields.some((f) => f.key === k)).map((x) => x.id);
eq("dato único: FEI, OEA y ABR en una sola sección", ["screenFei", "screenOea", "screenAbr"].map(secOf), [["h-screening"], ["h-screening"], ["h-screening"]]);
const noAbr = E.generateEpicrisisDraft(st.patients.find((x) => x.status === "egresado"));
ok("epicrisis sin ABR cargado: no cambia", !/ABR/.test(noAbr));

console.log(fails ? `${fails} de ${total} con error` : `Pedidos 5 · OK · ${total} casos`);
process.exit(fails ? 1 : 0);
