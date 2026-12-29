// Verifica los pedidos del 29/12/2026 (docs/16): PED-57 epicrisis solo con lo positivo y PED-58 hoja de
// indicaciones al alta. Casos ficticios. Uso: node maqueta/tests/verificar-pedidos-7.js
const path = require("path");
global.window = global;
for (const f of ["brand.js", "data.js", "cohort.js", "engine.js", "schema.js", "timelines.js", "docview.js"]) require(path.join(__dirname, "..", f));
const D = window.NEOSALUD_DATA;
const E = window.NEOSALUD_ENGINE;
const S = window.NEOSALUD_SCHEMA;
const TL = window.NEOSALUD_TIMELINES;
const T = D.INDICATION_TEMPLATES;
const clone = (o) => JSON.parse(JSON.stringify(o));

let fails = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) { fails++; console.log(`✗ ${name}: esperado ${JSON.stringify(want)} · obtenido ${JSON.stringify(got)}`); }
};
const ok = (name, cond) => eq(name, !!cond, true);

const baby = (hosp, discharge, extra) => {
  const p = D.createBlankPatient(Object.assign({ id: "FICT-7", fullName: "Ficticio", sex: "M", birthDate: "2026-11-01", admitDate: "2026-11-02", gaWeeks: 39, gaDays: 1, birthWeight: 3300 }, extra));
  p.hosp = Object.assign(p.hosp || {}, hosp);
  p.discharge = Object.assign(p.discharge || {}, discharge);
  return p;
};
const titles = (t) => t.split("\n").filter((l) => /^\d+\. [A-ZÁÉÍÓÚÑ]{4,}/.test(l));
const GAP = /sin responder|sin consignar|sin dato|_____|undefined|null|NaN\b/i;

// ---- PED-57 · el ejemplo del pedido: tres días por ictericia ----
{
  const p = baby({ hyperbili: "Sí", phototherapy: "Sí", phototherapyType: "Intensiva", neuro: { seizures: "No", apnea: "No" }, nec: "No", sdr: "No" },
    { date: "2026-11-05", condition: "Alta a domicilio", weightG: 3250, requiresMeds: "No", indications: "Control en 48 h." });
  p.admission.diagnoses = ["P59.9"];
  const t = E.generateEpicrisisDraft(p);
  eq("ictericia: solo los apartados con algo para contar, numerados sin huecos", titles(t), [
    "1. DATOS DEL PACIENTE Y DE LA HOSPITALIZACIÓN", "2. MOTIVO DE INGRESO Y EVOLUCIÓN INICIAL", "3. EVOLUCIÓN HEMATOLÓGICA",
    "4. CONDICIÓN AL EGRESO", "5. DIAGNÓSTICOS DE EGRESO (CIE-10)", "6. TRATAMIENTO E INDICACIONES AL ALTA"]);
  ok("ictericia: dice el tratamiento", t.includes("Hiperbilirrubinemia tratada con fototerapia intensiva."));
  ok("ictericia: medicación «No» es «no requiere», no «sin responder»", t.includes("Medicación: no requiere."));
  ok("ictericia: ningún hueco escrito", !GAP.test(t));
  ok("ictericia: entra en una hoja", t.split("\n").length < 45);
  ok("no afirma nada sobre lo que falta", /Que un dato no figure no significa que se haya descartado\./.test(t));
}

// Paciente vacío: no inventa nada ni escribe apartados.
eq("sin datos: queda el encabezado del paciente", titles(E.generateEpicrisisDraft(baby({}, {}, { sex: "", gaWeeks: "", gaDays: "", birthWeight: "" }))), ["1. DATOS DEL PACIENTE Y DE LA HOSPITALIZACIÓN"]);

// ---- Los 30 pacientes de la demo ----
const st = D.createSeedState();
st.patients.forEach((p) => {
  p.hosp = p.hosp || {}; TL.upgradeRecords(p); TL.seedSeries(p); D.ensureCareFields(p, E.REF_DATE);
  if (p.admissionDraft.validated) Object.assign(p.admissionDraft, { text: E.generateAdmissionDraft(p, T), snapshot: E.admissionSnapshot(p) });
});
for (const p of st.patients) {
  const before = JSON.stringify(p);
  const t = E.generateEpicrisisDraft(p);
  const own = t.split("\n").filter((l) => !/^(Medicación|Indicaciones|- )/.test(l)).join("\n");
  ok(`${p.id}: sin huecos escritos`, !GAP.test(own));
  eq(`${p.id}: numeración corrida`, titles(t).map((l) => parseInt(l, 10)), titles(t).map((_, i) => i + 1));
  ok(`${p.id}: subtítulos con el número del apartado`, t.split("\n").filter((l) => /^\d+\.\d [A-Z]/.test(l)).every((l) => titles(t).includes(`${l.split(".")[0]}. MOTIVO DE INGRESO Y EVOLUCIÓN INICIAL`)));
  ok(`${p.id}: más corta que la completa`, t.length < E.generateEpicrisisDraft(p, { complete: true }).length);
  ok(`${p.id}: no modifica al paciente`, JSON.stringify(p) === before);
}

// ---- Nada positivo se pierde: cada respuesta de Hospitalización y Egreso cambia el texto ----
{
  // Preguntas que habilitan un registro o que ya se leen por otro dato: no son un hallazgo.
  const GATES = ["dbpEval36", "growthSeries", "biweeklyLabs", "requiresMeds", "minWeightDay"];
  const set = (p, f, v) => {
    const keys = f.key.split(".");
    let o = f.scope === "h" ? p.hosp : f.scope === "d" ? p.discharge : p.admission;
    while (keys.length > 1) { const k = keys.shift(); o = o[k] = o[k] || {}; }
    o[keys[0]] = v;
  };
  const opts = (f) => (f.options || []).map((x) => (Array.isArray(x) ? x[0] : x));
  // La última opción de la lista: distinta de la primera, que usan las preguntas de las que depende.
  const answer = (f) => (f.type === "yesno" ? "Sí" : f.type === "checkgroup" ? opts(f).slice(-1) : f.type === "select" ? opts(f).filter((x) => !/^(No|Ningun[oa]|Desconocido|Sin DBP|No evaluable)$/.test(x)).slice(-1)[0]
    : f.type === "number" ? 7 : f.type === "date" ? "2026-11-04" : "dato escrito");
  const open = (p, f) => {
    const c = f.showIf;
    const parent = c && S.FIELD_BY_KEY[c.key];
    if (!parent) return;
    open(p, parent);
    set(p, parent, c.eq !== undefined ? c.eq : c.in ? c.in[0] : c.notEq !== undefined ? opts(parent).find((x) => x !== c.notEq) : answer(parent));
  };
  const silent = [];
  for (const f of [...S.HOSP_SECTIONS, ...S.DISCHARGE_SECTIONS].flatMap((s) => s.fields)) {
    if (GATES.includes(f.key)) continue;
    const p = baby({ neuroImaging: [{ id: "e1", date: "2026-11-03", day: 2, type: "Ecografía cerebral", usFinding: "HIV grado III" }] }, {});
    open(p, f);
    const without = E.generateEpicrisisDraft(p);
    set(p, f, answer(f));
    if (E.generateEpicrisisDraft(p) === without) silent.push(f.key);
  }
  eq("todo lo positivo cargado sale en la epicrisis", silent, []);
}

// Resultados normales y respuestas «No».
{
  const p = baby({ cardioEvents: [{ id: "c", date: "2026-11-03", day: 2, echo: "Sí", dap: "No", ventDysf: "No", htp: "No", dva: "No" }], neuro: { seizures: "No" } },
    { condition: "Alta a domicilio", screenOea: "Pasa ambos oídos", screenAbr: "No pasa / refiere", homeO2: "No" });
  const t = E.generateEpicrisisDraft(p);
  ok("ecocardiograma sin hallazgos: dice qué se descartó en el estudio", t.includes("Ecocardiogramas: 1 (sin DAP, sin alteración de la función ventricular, sin HTP)."));
  ok("pesquisas: salen el normal y el que no pasa", t.includes("Pesquisas: EOA Pasa ambos oídos · AABR No pasa / refiere."));
  ok("los «No» no salen", !/onvulsiones|Oxígeno domiciliario/.test(t));
}
// Serología materna reactiva: la conducta con el bebé sale también si es «No».
{
  const p = baby({}, {});
  Object.assign(p.admission, { vdrl: "Reactiva" });
  const f = S.HOSP_SECTIONS.flatMap((s) => s.fields).find((x) => x.key === "syphilisRn");
  p.hosp.syphilisRn = (f.options || ["No"]).map((x) => (Array.isArray(x) ? x[0] : x)).find((x) => /^No/.test(x)) || "No";
  ok("transmisión vertical: «No» con madre reactiva se informa", E.generateEpicrisisDraft(p).includes(`Transmisión vertical: Sífilis congénita: ${p.hosp.syphilisRn}.`));
}
// Displasia: la consignada que no coincide con la calculada queda a la vista.
{
  const p = clone(st.patients.find((x) => x.fullName === "Alma Ríos"));
  const line = (v) => { Object.assign(p.hosp, { dbpEval36: "Sí", dbpJensenConsigned: v }); return E.generateEpicrisisDraft(p).split("\n").find((l) => l.startsWith("DBP consignada")); };
  const [none, g1, g2] = ["Sin DBP", "Grado 1", "Grado 2"].map((x) => S.FIELD_BY_KEY.dbpJensenConsigned.options.find((o) => String(o).startsWith(x)));
  eq("DBP consignada «Sin DBP» con cálculo de grado 2", line(none), "DBP consignada por el servicio: Sin DBP.");
  eq("DBP consignada de otro grado", line(g1), `DBP consignada por el servicio: Jensen ${g1}.`);
  eq("DBP consignada igual a la calculada: no se repite", line(g2), undefined);
}
// Frases de neurología (docs/13 PED-26 a PED-30): completas, tal cual; incompletas, sin el hueco.
{
  const neuro = (n) => E.generateEpicrisisDraft(baby({ neuro: n }, {}));
  ok("hipotermia completa: frase del pedido", neuro({ therapeuticHypothermia: "Sí", hypoDuration: "Completa (72 h según protocolo)", rewarming: "Sin complicaciones" })
    .includes("Recibe hipotermia terapéutica durante 72 h según protocolo, con recalentamiento sin complicaciones."));
  ok("hipotermia sin duración: no la inventa", neuro({ therapeuticHypothermia: "Sí" }).includes("\nRecibe hipotermia terapéutica.\n"));
  ok("convulsiones sin fármaco registrado", neuro({ seizures: "Sí" }).includes("\nConvulsiones.\n"));
}

// ---- Motivo de ingreso: se copia el ingreso firmado, sin los huecos ----
eq("una línea completa no se toca", E.dropUnanswered("Edad materna: 25 años · Fórmula obstétrica: primípara."), "Edad materna: 25 años · Fórmula obstétrica: primípara.");
eq("se quita solo lo que no tiene dato", E.dropUnanswered("Edad materna: Sin responder · Fórmula obstétrica: primípara."), "Fórmula obstétrica: primípara.");
eq("al medio de la línea", E.dropUnanswered("Peso: 1.120 g · Talla: Sin responder · PC: 27,5 cm"), "Peso: 1.120 g · PC: 27,5 cm");
eq("línea sin ningún dato: no se escribe", E.dropUnanswered("Abdomen: _____"), null);
eq("Apgar con el minuto 1 sin dato: aclara de cuál es el que hay", E.dropUnanswered("Apgar Sin responder / 8. No requirió reanimación."), "Apgar: 8 (5 min). No requirió reanimación.");
eq("gases cargados sin datos de la recepción: no se pierden", E.dropUnanswered("No se consignaron las condiciones de la transición ni las maniobras de reanimación. Gases: pH 7,31, HCO3 Sin responder, EB -4,5."), "Gases: pH 7,31, EB -4,5.");
eq("texto del médico: «sin responder a estímulos» queda", E.dropUnanswered("Neurológico: hipotónico, sin responder a estímulos."), "Neurológico: hipotónico, sin responder a estímulos.");
{
  const p = clone(st.patients.find((x) => x.fullName === "Emma Acosta"));
  const t = E.generateEpicrisisDraft(p);
  ok("ingreso firmado: dice de dónde sale", /Tomado del ingreso firmado el .+ por .+\. Se omite lo que no tenía dato\./.test(t));
  ok("antecedentes: no repite lo que ya trae el ingreso", !/VDRL/.test(t.split("ANTECEDENTES PERINATALES")[1].split("\n\n")[0]));
  p.admission.hcv = "Reactiva";
  ok("antecedentes: una serología posterior a la firma sí sale", /Hepatitis C \(HCV\): Reactiva/.test(E.generateEpicrisisDraft(p).split("ANTECEDENTES PERINATALES")[1].split("\n\n")[0]));
}

// El resumen de internación sigue marcando lo que falta (P27).
ok("resumen de internación: sin cambios", /Sin responder/.test(E.generateInternmentSummary(baby({}, {}), "2026-11-05")));

// ---- PED-58 · hoja de indicaciones al alta ----
{
  const tpl = T.find((x) => x.kind === "discharge");
  ok("hay plantilla, marcada como ejemplo", tpl && tpl.example);
  eq("sin nada escrito no hay hoja", E.dischargeSheet(baby({}, { condition: "Alta a domicilio" })), null);
  ok("fallecido sin más datos: la epicrisis lo dice", /FALLECIMIENTO\nCondición: Fallecido/.test(E.generateEpicrisisDraft(baby({}, { condition: "Fallecido" }))));
  eq("fallecido: no hay hoja", E.dischargeSheet(baby({}, { condition: "Fallecido", indications: "x" })), null);
  const p = baby({}, { condition: "Alta a domicilio", date: "2026-11-05", weightG: 3250, requiresMeds: "Sí", medications: "Vitamina D 400 UI/día\nHierro 2 mg/kg/día", indications: tpl.text });
  const sheet = E.dischargeSheet(p);
  ok("borrador: lo dice", sheet.startsWith("INDICACIONES AL ALTA\nBORRADOR · SIN VALIDAR\n"));
  ok("cada renglón de la plantilla es un ítem", tpl.text.split("\n").every((l) => sheet.includes(`- ${l}`)));
  ok("medicación en lista", sheet.includes("Medicación:\n- Vitamina D 400 UI/día\n- Hierro 2 mg/kg/día"));
  ok("lleva firma del médico", /Firma y sello del médico: _+$/m.test(sheet));
  ok("lo que no está registrado no se nombra", !/Sin responder|Alimentación/.test(sheet));
  const epi = E.generateEpicrisisDraft(p);
  ok("mismas líneas que la epicrisis", sheet.split("\n").filter((l) => /^(- |Medicación|Indicaciones)/.test(l)).every((l) => epi.split("\n").includes(l)));
  // Firmada: la hoja es la de la epicrisis firmada, aunque después cambie la ficha.
  p.epicrisisDraft = { text: epi, validated: true, validatedBy: "Dra. Ficticia", validatedAt: "2026-11-05 11:00" };
  p.discharge.indications = "Texto cambiado después";
  const signed = E.dischargeSheet(p);
  ok("firmada: copia el documento firmado", signed.includes(`- ${tpl.text.split("\n")[0]}`) && !signed.includes("Texto cambiado después"));
  ok("firmada: dice de dónde sale y no es borrador", signed.includes("Tomado de la epicrisis firmada el 05/11/2026 11:00 por Dra. Ficticia.") && !/BORRADOR/.test(signed));
  eq("medicación sin responder: no se inventa «no requiere»", /Medicación/.test(E.dischargeSheet(baby({}, { condition: "Alta a domicilio", indications: "Control en 48 h." }))), false);
}

console.log(fails ? `${fails} de ${total} con error` : `Pedidos 7 · OK · ${total} casos`);
process.exit(fails ? 1 : 0);
