// Verifica los documentos del corte 4 (PED-17 punto 3, PED-19 resumen sin alta, PED-20 Word) sobre la
// cohorte ficticia y casos armados a mano. Uso: node maqueta/tests/verificar-documentos.js
const path = require("path");
global.window = global;
for (const f of ["data.js", "cohort.js", "engine.js", "schema.js", "timelines.js", "docx.js"]) require(path.join(__dirname, "..", f));
const D = window.NEOSALUD_DATA;
const E = window.NEOSALUD_ENGINE;
const TL = window.NEOSALUD_TIMELINES;
const X = window.NEOSALUD_DOCX;

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log(`✗ ${msg}`); } };
const clone = (o) => JSON.parse(JSON.stringify(o));

const seed = D.createSeedState();
const patients = seed.patients;
patients.forEach((p) => { p.hosp = p.hosp || {}; TL.upgradeRecords(p); TL.seedSeries(p); D.ensureCareFields(p, E.REF_DATE); });
// El armado completo (con «sin responder») es el del resumen de internación; la epicrisis concisa se
// verifica en verificar-pedidos-7.js.
const complete = (p) => E.generateEpicrisisDraft(p, { complete: true });
const section3 = (text) => text.split("3. MOTIVO DE INGRESO Y EVOLUCIÓN INICIAL\n")[1].split("\n4. EVOLUCIÓN")[0];

// 1) PED-17 · con ingreso firmado, el punto 3 es el texto del ingreso (1 a 5) sin «6. INDICACIONES».
const signed = clone(patients[0]);
const admText = E.generateAdmissionDraft(signed, seed.indicationTemplates).replace("Estado general y piel: _____", "Estado general y piel: activo, rosado");
signed.admissionDraft = { text: admText, validated: true, validatedBy: "Dra. Ficticia", validatedAt: "2026-11-02 10:00" };
const s3 = section3(complete(signed));
check(s3.includes("Tomado del ingreso firmado el 02/11/2026 10:00 por Dra. Ficticia."), "punto 3 dice de dónde sale el texto");
check(s3.includes("Estado general y piel: activo, rosado"), "punto 3 conserva lo que el médico escribió en el ingreso");
for (const [n, t] of [[1, "ANTECEDENTES MATERNOS"], [2, "PARTO Y RECEPCIÓN"], [3, "ANAMNESIS"], [4, "EXAMEN FÍSICO DE INGRESO"], [5, "DIAGNÓSTICOS DE INGRESO"]]) {
  check(s3.includes(`3.${n} ${t}`), `punto 3 trae la sección ${n} (${t})`);
}
check(!/INDICACIONES/.test(s3), "punto 3 no trae las indicaciones de ingreso");
const TITLES = /^[1-5]\. (ANTECEDENTES MATERNOS|PARTO Y RECEPCIÓN|ANAMNESIS|EXAMEN FÍSICO DE INGRESO|DIAGNÓSTICOS DE INGRESO)/;
const body = (t) => t.split("\n").filter((l) => l && !TITLES.test(l));
const admBody = admText.split("6. INDICACIONES")[0].split("1. ANTECEDENTES MATERNOS")[1];
check(body(admBody).every((l) => s3.split("\n").includes(l)), "punto 3 copia cada línea del ingreso firmado, sin cambios");
// Las líneas numeradas que no son títulos (diagnósticos «2. P22.0 …», texto del médico) no se renumeran.
check((signed.admission.diagnoses || []).length > 1, "el caso de prueba tiene más de un diagnóstico de ingreso");
const dxLines = admBody.split("5. DIAGNÓSTICOS DE INGRESO")[1].split("\n").slice(1).filter((l) => /^\d\. /.test(l));
check(dxLines.length > 1 && dxLines.every((l) => s3.split("\n").includes(l)), "los diagnósticos numerados del ingreso quedan tal cual");
check(!/^3\.[2-9] P\d/m.test(s3), "ningún diagnóstico se convierte en «3.N»");
const typed = clone(signed);
typed.admissionDraft.text = admText.replace("Neurológico: _____", "Neurológico:\n1. Hipotonía leve");
check(section3(complete(typed)).split("\n").includes("1. Hipotonía leve"), "una línea numerada escrita por el médico queda tal cual");

// 2) PED-17 · sin ingreso firmado, frases fijas con los datos; lo no registrado dice «sin responder».
const draft = clone(patients[0]);
draft.admissionDraft = { text: admText, validated: false };
const n3 = section3(complete(draft));
check(!n3.includes("Tomado del ingreso"), "un borrador de ingreso no se copia");
check(/^Paciente de sexo (femenino|masculino) que nace por /.test(n3), `párrafo narrativo: ${n3.slice(0, 80)}`);
const empty = clone(patients[0]);
Object.assign(empty, { sex: "", gaWeeks: "", gaDays: "", birthWeight: "" });
Object.assign(empty.admission, { deliveryType: "", resuscitation: "", apgar1: "", apgar5: "", diagnoses: [] });
empty.admissionDraft = { validated: false };
const e3 = section3(complete(empty));
for (const t of ["de sexo sin responder", "tipo sin responder", "edad gestacional sin responder", "peso al nacer sin responder", "Reanimación en sala de partos: sin responder", "Apgar: sin responder", "Motivo de ingreso: sin responder"]) {
  check(e3.includes(t), `sin datos, el párrafo dice «${t}»`);
}
check(!/\bNo requiere|normal\b/i.test(e3), "sin datos no afirma normalidad ni «No»");
// Un ingreso firmado cuyo texto ya no tiene los títulos vuelve a las frases fijas.
const edited = clone(signed);
edited.admissionDraft.text = "Texto libre sin títulos";
check(/^Paciente de sexo/.test(section3(complete(edited))), "ingreso firmado sin títulos: frases fijas");

// 3) PED-19 · resumen sin alta: no tiene egreso, lleva la leyenda y respeta la fecha de corte.
const inpatient = patients.find((p) => p.status === "hospitalizado" && (p.hosp.respEvents || []).length > 1);
const before = JSON.stringify(inpatient);
const cut = E.REF_DATE;
const sum = E.generateInternmentSummary(inpatient, cut);
check(JSON.stringify(inpatient) === before, "generar el resumen no modifica al paciente");
check(sum.startsWith("RESUMEN DE INTERNACIÓN"), "título del resumen");
check(sum.includes(`Paciente internado al ${E.fmtDate(cut)}. Este resumen no constituye epicrisis ni alta.`), "leyenda del resumen");
check(!/CONDICIÓN AL EGRESO|FALLECIMIENTO|INDICACIONES AL ALTA|DIAGNÓSTICOS DE EGRESO|Egreso:/.test(sum), "el resumen no tiene secciones de egreso");
check(sum.includes("10. DIAGNÓSTICOS AL CORTE") && sum.includes("3. MOTIVO DE INGRESO Y EVOLUCIÓN INICIAL"), "el resumen trae punto 3 y diagnósticos");
const dated = inpatient.hosp.respEvents.filter((e) => e.date).map((e) => e.date).sort();
if (dated.length > 1) {
  const early = dated[0];
  const sEarly = E.generateInternmentSummary(inpatient, early);
  const later = inpatient.hosp.respEvents.filter((e) => e.date > early);
  check(later.every((e) => !sEarly.includes(`día ${e.day}${e.precision === "Fecha y hora" && e.time ? ` (${e.time} h)` : ""}: `)) || later.length === 0, "el corte deja afuera los cambios respiratorios posteriores");
  check(sEarly.includes(`Paciente internado al ${E.fmtDate(early)}`), "la leyenda usa la fecha de corte elegida");
}

// Catéteres: el que se colocó después del corte no aparece; el retirado después seguía colocado.
const cathP = clone(inpatient);
cathP.hosp.catheters = [{ type: "PICC", insertDate: "2026-11-10", removeDate: "2026-11-20" }, { type: "CVU", insertDate: "2026-11-19" }];
const atCut = E.patientAtCut ? E.patientAtCut(cathP, "2026-11-15") : null;
if (atCut) {
  check(atCut.hosp.catheters.length === 1 && atCut.hosp.catheters[0].removeDate === "", "corte de catéteres: uno colocado, sin retiro aún");
}
const pastNote = "las respuestas sin fecha (por ejemplo, NEC, anticonvulsivantes o dilatación ventricular) muestran lo último cargado";
check(E.generateInternmentSummary(inpatient, "2026-11-20").includes(pastNote), "con corte anterior a hoy avisa que las respuestas sin fecha son las últimas");
check(!sum.includes(pastNote), "con corte hoy no hace falta el aviso");

// 5) Desfasaje: firmar el ingreso después de generar la epicrisis cambia el punto 3 y se avisa.
const st = clone(draft);
st.epicrisisDraft = { text: E.generateEpicrisisDraft(st), snapshot: E.epicrisisSnapshot(st), validated: false };
st.admissionDraft = { text: admText, validated: true, validatedAt: "2026-11-03 09:00" };
check(E.computeDraftDiff(st, "epicrisis").some((d) => d.field === "admissionNarrative"), "firmar el ingreso deja la epicrisis desfasada en el punto 3");

// 4) PED-20 · Word: ZIP válido con las seis partes y el mismo texto, línea por línea.
const docText = sum;
const bytes = X.textToDocx(docText, "Resumen de internación");
check(bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4, "el .docx empieza con la firma ZIP");
const dv = new DataView(bytes.buffer);
const eocd = bytes.length - 22;
check(dv.getUint32(eocd, true) === 0x06054b50, "fin de directorio ZIP");
check(dv.getUint16(eocd + 10, true) === 6, "seis partes en el .docx");
// Recorre las entradas locales y verifica el CRC de cada una.
const dec = new TextDecoder();
let off = 0;
const parts = {};
while (dv.getUint32(off, true) === 0x04034b50) {
  const crc = dv.getUint32(off + 14, true);
  const size = dv.getUint32(off + 18, true);
  const nameLen = dv.getUint16(off + 26, true);
  const name = dec.decode(bytes.slice(off + 30, off + 30 + nameLen));
  const data = bytes.slice(off + 30 + nameLen, off + 30 + nameLen + size);
  check(X.crc32(data) === crc, `CRC de ${name}`);
  parts[name] = dec.decode(data);
  off += 30 + nameLen + size;
}
for (const n of ["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml"]) check(parts[n], `falta ${n}`);
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const paras = [...parts["word/document.xml"].matchAll(/<w:p\/>|<w:p>.*?<w:t xml:space="preserve">(.*?)<\/w:t>.*?<\/w:p>/g)].map((m) => unesc(m[1] || ""));
check(paras.join("\n") === docText, "el .docx tiene el mismo texto que el documento, línea por línea");
check(X.crc32(new TextEncoder().encode("123456789")) === 0xcbf43926, "CRC-32 contra el valor de referencia");

// 5) PED-21 provisoria (D23) · la hoja copia la sección 6 del ingreso tal cual, dice de dónde sale y
// no se arma sin esa sección.
{
  const p = clone(signed);
  const before = JSON.stringify(p);
  const sheet = E.indicationsSheet(p);
  const lines6 = admText.split("\n");
  const i6 = lines6.findIndex((l) => /^6\.\s*INDICACIONES/.test(l));
  const iEnd = lines6.findIndex((l, i) => i > i6 && /^-{10,}$/.test(l));
  const expected = lines6.slice(i6, iEnd);
  while (!expected[expected.length - 1].trim()) expected.pop();
  check(sheet.includes(expected.join("\n")), "hoja: la sección 6 del ingreso, línea por línea y en el mismo orden");
  check(sheet.includes("Tomado del ingreso firmado el 02/11/2026 10:00 por Dra. Ficticia."), "hoja: origen con fecha y quién firmó");
  check(!sheet.includes("BORRADOR"), "hoja de ingreso firmado: sin marca de borrador");
  check(!sheet.includes("1. ANTECEDENTES MATERNOS"), "hoja: no trae las secciones 1 a 5");
  check(!sheet.includes("Borrador generado por la aplicación"), "hoja: corta en el separador, sin el pie del ingreso");
  check(JSON.stringify(p) === before, "hoja: no modifica al paciente");
  const withSug = clone(signed);
  withSug.admissionDraft.text = admText.replace(/\n\n-{10,}/, "\n\nSugerencias automáticas (revisar):\n- Algo a revisar\n\n" + "-".repeat(64));
  check(E.indicationsSheet(withSug).includes("Sugerencias automáticas (revisar):\n- Algo a revisar"), "hoja: las sugerencias conservan su rótulo");
  const noSep = clone(signed);
  noSep.admissionDraft.text = admText.split(/\n-{10,}/)[0] + "\nNota final del médico";
  check(E.indicationsSheet(noSep).includes("Nota final del médico"), "hoja: sin separador, copia hasta el final del texto");

  const draft = clone(signed);
  draft.admissionDraft = { text: admText, validated: false };
  const ds = E.indicationsSheet(draft);
  check(ds.includes("BORRADOR · SIN VALIDAR") && ds.includes("Tomado del borrador del ingreso, sin validar."), "hoja de borrador: marcada y con su origen");

  const none = clone(signed);
  none.admissionDraft = { text: "" };
  check(E.indicationsSheet(none) === null, "hoja: sin documento de ingreso no se arma");
  const gone = clone(signed);
  gone.admissionDraft.text = admText.replace(/^6\.\s*INDICACIONES.*$/m, "Indicaciones a mano");
  check(E.indicationsSheet(gone) === null, "hoja: sin el título de la sección 6 no se arma (no se rearma desde plantillas)");
}

console.log(`Documentos: punto 3, resumen sin alta, Word y hoja de indicaciones · ${fails ? fails + " fallas" : "todo verde"}`);
process.exit(fails ? 1 : 0);
