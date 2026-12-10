// Verifica las derivadas de las cronologías por eventos (MEC-B, docs/12 corte 3) con casos ficticios.
// Uso: node maqueta/tests/verificar-cronologias.js
const path = require("path");
global.window = {};
require(path.join(__dirname, "..", "engine.js"));
const ENG = window.NEOSALUD_ENGINE;

let fails = 0;
let total = 0;
function eq(name, got, want) {
  total++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fails++; console.log(`✗ ${name}: esperado ${JSON.stringify(want)} · obtenido ${JSON.stringify(got)}`); }
}
const pt = (hosp) => ({ id: "FICT-1", birthDate: "2026-11-01", hosp });

// ---- Metabólico (PED-16, D14) ----
eq("sin eventos ni respuesta anterior: sin dato", ENG.deriveMetabolic(pt({})).hypoEver, "");
eq("respuesta anterior «No» sin eventos: No", ENG.deriveMetabolic(pt({ hypoglycemia: "No" })).hypoEver, "No");
eq("un evento de hipoglucemia: Sí", ENG.deriveMetabolic(pt({ metabEvents: [{ alteration: "Hipoglucemia" }] })).hypoEver, "Sí");
eq("hipoglucemia sin preguntas respondidas: tratamiento EV sin dato",
  ENG.deriveMetabolic(pt({ metabEvents: [{ alteration: "Hipoglucemia" }] })).hypoIvTreated, "");
eq("hipoglucemia con bolo: tratamiento EV Sí",
  ENG.deriveMetabolic(pt({ metabEvents: [{ alteration: "Hipoglucemia", bolus: "Sí" }, { alteration: "Hipoglucemia" }] })).hypoIvTreated, "Sí");
eq("hipoglucemias con bolo y flujo «No»: tratamiento EV No",
  ENG.deriveMetabolic(pt({ metabEvents: [{ alteration: "Hipoglucemia", bolus: "No", flowUp: "No" }] })).hypoIvTreated, "No");
eq("una hipoglucemia sin responder impide el «No»",
  ENG.deriveMetabolic(pt({ metabEvents: [{ alteration: "Hipoglucemia", bolus: "No", flowUp: "No" }, { alteration: "Hipoglucemia", bolus: "No" }] })).hypoIvTreated, "");
eq("solo glucagón no cuenta como tratamiento EV",
  ENG.deriveMetabolic(pt({ metabEvents: [{ alteration: "Hipoglucemia", bolus: "No", flowUp: "No", glucagon: "Sí" }] })).hypoIvTreated, "No");
eq("hiperglucemia con insulina", ENG.deriveMetabolic(pt({ metabEvents: [{ alteration: "Hiperglucemia", insulin: "Sí" }] })).hyperInsulin, "Sí");
eq("recuento por alteración",
  ENG.deriveMetabolic(pt({ metabEvents: [{ alteration: "Hiponatremia" }, { alteration: "Hiponatremia" }, { alteration: "Hipocalcemia" }] })).byAlteration,
  { Hiponatremia: 2, Hipocalcemia: 1 });
eq("eventos presentes: la respuesta anterior «No» no pisa los eventos",
  ENG.deriveMetabolic(pt({ hypoglycemia: "No", metabEvents: [{ alteration: "Hipoglucemia" }] })).hypoEver, "Sí");

console.log(`Cronologías: ${total} casos · ${fails ? fails + " diferencias" : "todos coinciden"}`);
process.exit(fails ? 1 : 0);
