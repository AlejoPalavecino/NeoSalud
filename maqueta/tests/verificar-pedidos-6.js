// Verifica los pedidos del 28/12/2026 (docs/15, PED-49 a PED-56) que no dependen de la pantalla, con
// casos ficticios. La hoja de paro y el peso de trabajo están en verificar-pedidos-4.js.
// Uso: node maqueta/tests/verificar-pedidos-6.js
const path = require("path");
global.window = global;
for (const f of ["brand.js", "data.js", "cohort.js", "engine.js", "schema.js", "timelines.js", "docview.js", "docx.js", "arrest.js", "vademecum.js", "catalogs.js", "xlsx.js", "growth.js"]) require(path.join(__dirname, "..", f));
const D = window.NEOSALUD_DATA;
const E = window.NEOSALUD_ENGINE;
const X = window.NEOSALUD_XLSX;
const T = D.INDICATION_TEMPLATES;
const baby = (extra) => {
  const p = D.createBlankPatient(Object.assign({ id: "FICT-1", fullName: "Ficticio", sex: "M", birthDate: "2026-10-01", admitDate: "2026-10-01", gaWeeks: 28, gaDays: 0, birthWeight: 1000 }, extra));
  p.hosp = p.hosp || {};
  p.discharge = p.discharge || {};
  return p;
};

let fails = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) { fails++; console.log(`✗ ${name}: esperado ${JSON.stringify(want)} · obtenido ${JSON.stringify(got)}`); }
};
const ok = (name, cond) => eq(name, !!cond, true);

// ---- PED-49 · logo del hospital ----
const B = window.NEOSALUD_BRAND;
const png = Buffer.from(B.logo.src.split(",")[1], "base64");
eq("el logo es un PNG", png.subarray(1, 4).toString(), "PNG");
eq("con el tamaño declarado", [png.readUInt32BE(16), png.readUInt32BE(20)], [B.logo.width, B.logo.height]);
ok("nombre del hospital", B.name.startsWith("Hospital Español de Mendoza"));

// ---- PED-50 · textos de indicaciones ----
ok("el halo ya no está entre los soportes", !T.some((t) => /halo/i.test(t.id + t.name + t.text)));
eq("soportes a indicar", T.filter((t) => t.kind === "resp-block").map((t) => t.id), ["tpl-resp-vmi", "tpl-resp-vafo", "tpl-resp-vni", "tpl-resp-nippv", "tpl-resp-cnaf", "tpl-resp-cn"]);
const icter = (sector) => { const p = baby({ sector }); p.admission.indicationProfile = "tpl-icter"; const b = E.resolveIndications(p, T).base; return b && b.id; };
eq("Ictericia vale en cuidados básicos o sin nivel; en UCI y UTI manda el modelo del nivel", ["CE", "", "UCI", "UTI1", "UTI2"].map(icter), ["tpl-icter", "tpl-icter", "tpl-uci", "tpl-uti", "tpl-uti"]);
const ictText = (() => { const p = baby({ sector: "CE" }); p.admission.indicationProfile = "tpl-icter"; return E.generateAdmissionDraft(p, T); })();
ok("Ictericia: tres bloques numerados", ["6.1 FEN (fluidos, electrolitos y nutrición)", "6.2 Cuidados de enfermería y fototerapia", "6.3 Exámenes e interconsultas"].every((h) => ictText.includes(h)));

// ---- PED-51 · hoja de indicaciones ----
eq("24 horas, de 6 a 5", [X.HOURS.length, X.HOURS[0], X.HOURS[23]], [24, 6, 5]);
const section = ["6. INDICACIONES DE INGRESO", "6.1 Hidratación:", "- Plan <A> & B", "6.2 Indicaciones farmacológicas:", "- Ampicilina: _____ mg/kg", "- Antibióticos según protocolo del servicio, luego de obtener cultivos: revisar", "6.3 Familia:", "- Contacto piel a piel", "", "Sugerencias automáticas (revisar):", "- Aviso de la app"];
const blocks = X.indicationBlocks(section);
const rowsOf = (id) => blocks.find((b) => b.id === id).rows;
eq("los cinco bloques de la hoja", blocks.map((b) => b.title[0]), ["1", "2", "3", "4", "5"]);
eq("FEN: renglones fijos", rowsOf("fen").map((r) => r.label), ["Dieta:", "PHP1:", "PHP2:", "Otros aportes:", "Volumen total:"]);
eq("lo que no es dieta ni PHP va a otros aportes", rowsOf("fen")[3].text, "Plan <A> & B");
eq("medicación: nombre y detalle, tal cual", rowsOf("meds").slice(0, 2).map((r) => [r.n, r.name, r.detail]), [[1, "Ampicilina", "_____ mg/kg"], [2, "Antibióticos según protocolo del servicio, luego de obtener cultivos: revisar", ""]]);
eq("diez renglones de medicación", rowsOf("meds").filter((r) => r.kind === "med").length, 10);
eq("un encabezado desconocido va a Cuidados con su nombre", rowsOf("care").slice(0, 2).map((r) => r.text), ["Familia:", "Contacto piel a piel"]);
ok("los avisos de la app no son indicaciones", !JSON.stringify(blocks).includes("Aviso de la app"));
eq("sin ingreso: la hoja vacía del servicio", X.indicationBlocks([]).map((b) => b.rows.length), [5, 5, 3, 10, 1]);
const many = ["x", "6.1 Indicaciones farmacológicas:", ...Array.from({ length: 12 }, (_, i) => `- Droga ${i + 1}: _____`)];
eq("con 12 medicaciones quedan 3 libres", X.indicationBlocks(many)[3].rows.length, 15);

// Cada línea de cada modelo con cada soporte llega a la hoja, y nada más que eso se escribe.
const words = (s) => s.replace(/:/g, " ").split(/\s+/).filter(Boolean);
let lost = 0;
const bases = T.filter((t) => t.kind === "base");
const blocksResp = T.filter((t) => t.kind === "resp-block");
for (const base of bases) for (const resp of [null, ...blocksResp]) {
  const p = baby({ sector: base.onlyLevels ? "CE" : base.levels[0] });
  Object.assign(p.admission, { indicationProfile: base.id, indicationAddons: resp ? ["tpl-resp"] : [], indicationRespBlock: resp ? resp.id : "" });
  const sec = E.indicationsSection(E.generateAdmissionDraft(p, T));
  const flat = X.indicationBlocks(sec).flatMap((b) => b.rows.flatMap((r) => [r.name, r.detail, r.text])).filter(Boolean).join(" ");
  const have = words(flat).join(" ");
  X.indicationGroups(sec).flatMap((g) => g.lines).forEach((l) => { if (!have.includes(words(l).join(" "))) { lost++; console.log("   falta:", base.id, l); } });
  if (resp && !have.includes(words(resp.text.split("\n")[0]).join(" "))) lost++;
}
eq("ninguna indicación se pierde", lost, 0);

const info = { name: "Ficticio", caseNo: "HC 1", coverage: "OSDE", birth: "2026-10-01", date: "2026-10-05", dateAuto: true, sex: "M", weightG: 1000, note: "BORRADOR · SIN VALIDAR", level: "UCI", diagnoses: ["Uno", "Dos"], section };
const grid = X.indicationsGrid(info);
ok("cada fila cubre las 33 columnas", grid.rows.every((r, i) => { const w = r.cells.reduce((a, c) => a + c[1] - c[0] + 1, 0); return w === 33 || (i === 1 && w === 27); }));
const cells = grid.rows.flatMap((r) => r.cells.map((c) => c[2]));
ok("borrador marcado, edad en días y diagnósticos", cells.includes("BORRADOR · SIN VALIDAR") && cells.includes(4) && cells.includes("1. Uno\n2. Dos"));
const empty = X.indicationsGrid({ section: [] }).rows[3].cells.map((c) => c[2]);
eq("lo que falta queda en blanco, sin ceros", [...new Set(empty)], [""]);
const html = X.gridHtml(grid, "<img>");
ok("imprimible: texto escapado y misma cantidad de filas", html.includes("Plan &lt;A&gt; &amp; B") && (html.match(/<tr/g) || []).length === grid.rows.length);
const book = Buffer.from(X.indicationsWorkbook(info, { meds: [{ generic: "AMPICILINA 1 g", brand: "", form: "amp" }], routes: [{ name: "Endovenosa", abbr: "EV" }], diet: ["LH"] }, { bytes: png, width: 216, height: 152 }));
const xl = book.toString("utf8");
ok("Excel con logo, listas y texto escapado", xl.startsWith("PK") && book.includes(png) && xl.includes("Plan &lt;A&gt; &amp; B") && ["Vademecum", "Tabla", "Dieta"].every((n) => xl.includes(`<sheet name="${n}"`)) && xl.includes('name="FarmacosHE">Vademecum!$A$2:$A$2<'));
ok("fecha y edad se actualizan solas al reabrirlo otro día", xl.includes("<f>TODAY()</f>") && xl.includes("INT(AD4)-INT(L4)"));
ok("editable: sin protección", !/sheetProtection|workbookProtection/.test(xl));
ok("paciente con fecha fija: sin fórmula de hoy", !Buffer.from(X.indicationsWorkbook(Object.assign({}, info, { dateAuto: false }), { meds: [], routes: [], diet: [] }, null)).toString("utf8").includes("TODAY()"));
eq("diagnósticos del texto firmado, sin número ni códigos", E.admissionDiagnoses("5. DIAGNÓSTICOS DE INGRESO (SNOMED CT · CIE-10)\n1. [Principal] Uno · SNOMED CT 1 · CIE-10 P22.0\n2. Dos\n\n6. INDICACIONES DE INGRESO\n- x"), ["Uno", "Dos"]);

// ---- PED-52 · una sola evaluación nutricional ----
const TL = window.NEOSALUD_TIMELINES;
{
  const p = baby({ admitDate: "2026-10-01" });
  p.hosp.growthControls = { d7: { date: "2026-10-08", weight: 1000 }, d14: { date: "2026-10-15", weight: 1100 } };
  eq("sin controles de otra fecha, las velocidades son las mismas", TL.growthVelocities(p, true), TL.growthVelocities(p));
  p.hosp.weightControls = [{ id: "a", date: "2026-10-11", weight: 1050 }];
  const v = TL.growthVelocities(p, true);
  const g = (a, b, days) => Number((1000 * Math.log(b / a) / days).toFixed(1));
  eq("el control de otra fecha se compara con el anterior y es la base del siguiente", [v["libre-a"].gkgd, v.d14.gkgd], [g(1000, 1050, 3), g(1050, 1100, 4)]);
  eq("las estadísticas siguen con los 5 fijos", TL.growthVelocities(p).d14.gkgd, g(1000, 1100, 7));
  const q = Object.assign(baby(), { birthLength: 35 });
  q.hosp.growthControls = { d7: { date: "2026-10-08", weight: 1000 }, d28: { date: "2026-10-29", weight: 1300, length: 39 } };
  eq("talla: 4 cm en 28 días aunque el control de 7 días no la traiga", TL.growthVelocities(q).d28.lweek, 1);
  const check = (r) => TL.TIMELINES.weight.validate(Object.assign({ id: "n", weight: "", length: "", hc: "" }, r), p, p.hosp.weightControls);
  ok("la misma medida del mismo día no se carga dos veces", /control de 7 días/.test(check({ date: "2026-10-08", weight: 1010 }) || ""));
  eq("otra medida de ese día sí", check({ date: "2026-10-08", hc: 26 }), null);
}

// ---- PED-53 · pesquisas ----
const S = window.NEOSALUD_SCHEMA;
const seen = [];
JSON.stringify([S.ADMISSION_SECTIONS, S.HOSP_SECTIONS, S.DISCHARGE_SECTIONS], (k, v) => { if (["label", "sub", "title", "help"].includes(k)) seen.push(v); return v; });
eq("ninguna pantalla de la ficha dice FEI, OEA ni ABR", seen.filter((t) => /\b(FEI|OEA|ABR)\b/.test(t)), []);
const field = (k) => S.HOSP_SECTIONS.flatMap((x) => x.fields).find((f) => f.key === k);
eq("AABR: las tres respuestas del médico", field("screenAbr").options, ["Pasa", "No pasa / refiere", "No realizado"]);
eq("ampliada: Sí o No, no obligatoria", [field("screenFeiExt").type, field("screenFeiExt").optional], ["yesno", true]);
{
  const p = baby();
  Object.assign(p.discharge, { condition: "Alta a domicilio", screenFei: "Tomada · resultado normal", screenOea: "Pasa ambos oídos" });
  const line = () => E.generateEpicrisisDraft(p).split("\n").find((l) => l.startsWith("Pesquisas:"));
  ok("epicrisis: lo no respondido de ampliada y AABR no se nombra", line().startsWith("Pesquisas: endocrino-metabólica Tomada · resultado normal · EOA Pasa ambos oídos · Oximetría"));
  Object.assign(p.discharge, { screenFeiExt: "Sí", screenAbr: "No pasa / refiere" });
  ok("epicrisis: ampliada y AABR", line().includes("· ampliada Sí · EOA Pasa ambos oídos · AABR No pasa / refiere ·"));
}

// ---- PED-54 · ingreso sin códigos ----
const seed = window.NEOSALUD_COHORT && D.createSeedState();
const withCodes = seed.patients.filter((p) => /SNOMED|CIE-10|\b[A-Z]\d{2}\.\d\b/.test(E.generateAdmissionDraft(p, T)));
eq("el ingreso de los 30 pacientes no trae códigos", [seed.patients.length, withCodes.map((p) => p.id)], [30, []]);

// ---- PED-55 · Obstetricia ----
{
  const role = D.EXTRA_ROLES.find((r) => r.id === "obstetricia");
  const keys = D.PERMISSIONS.map(([k]) => k);
  eq("Obstetricia: lo único que puede es cargar recepciones", keys.filter((k) => role.permissions[k]), ["receptions"]);
  eq("todos sus permisos están definidos, ninguno por defecto", keys.filter((k) => typeof role.permissions[k] !== "boolean"), []);
  ok("tiene usuario de demostración, nombre y descripción", D.EXTRA_USERS.some((u) => u.roleId === "obstetricia" && u.active) && D.ROLE_LABELS.obstetricia && D.ROLE_INFO.obstetricia && D.ROLE_ORDER.includes("obstetricia"));
}

console.log(fails ? `${fails} de ${total} con error` : `Pedidos 6 · OK · ${total} casos`);
process.exit(fails ? 1 : 0);
