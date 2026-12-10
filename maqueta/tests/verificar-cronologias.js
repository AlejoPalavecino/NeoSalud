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

// ---- Neuroimagen (PED-14, D18) ----
const US = (usFinding) => ({ type: "Ecografía cerebral", usFinding });
const MRI = (mriFinding) => ({ type: "Resonancia magnética", mriFinding });
const ni = (list) => ENG.deriveNeuroImaging(pt({ neuroImaging: list }));
const caso = ni([US("HIV grado I"), US("HIV grado II"), US("HIV grado I"), US("Sin hallazgos"), MRI("Sin hallazgos")]);
eq("aceptación: 5 estudios", caso.count, 5);
eq("aceptación: 4 ecografías y 1 RMN", [caso.usCount, caso.mriCount, caso.ctCount], [4, 1, 0]);
eq("aceptación: peor ecografía HIV grado II", caso.worstUs, "HIV grado II");
eq("aceptación: HIV Sí, grave No", [caso.hiv, caso.hivSevere], ["Sí", "No"]);
eq("sin estudios: sin dato", [ni([]).hiv, ni([]).lpv, ni([]).worstUs], ["", "", ""]);
eq("solo «Pendiente»: sin dato, no «No»", [ni([US("Pendiente")]).hiv, ni([US("Pendiente")]).worstUs], ["", ""]);
eq("HIV grado IV no se confunde con «HIV»", ni([US("HIV grado IV")]).hivGrade, 4);
eq("HIV III en un estudio aunque otro sea LPV: grave Sí y LPV Sí",
  [ni([US("Leucomalacia periventricular"), US("HIV grado III")]).hivSevere, ni([US("Leucomalacia periventricular"), US("HIV grado III")]).lpv], ["Sí", "Sí"]);
eq("RMN: rango explícito", ni([MRI("LMPV quística"), MRI("Hemorragia parenquimatosa"), MRI("Pendiente")]).worstMri, "Hemorragia parenquimatosa");
eq("LMPV en RMN cuenta como LPV", ni([US("Sin hallazgos"), MRI("LMPV focal")]).lpv, "Sí");
eq("TAC: se cuenta, no aporta hallazgo", [ni([{ type: "Tomografía de cráneo", ctFinding: "texto" }]).ctCount, ni([{ type: "Tomografía de cráneo", ctFinding: "texto" }]).hiv], [1, ""]);

// ---- Evaluación cardiovascular (PED-11, D17, D19) ----
const cv = (list) => ENG.deriveCardio(pt({ cardioEvents: list }));
const ibu = (dapCycle) => ({ echo: "Sí", dap: "Sí", dapTx: "Ibuprofeno", dapCycle });
const acept = cv([ibu(1), ibu(2), { echo: "Sí", dap: "No" }]);
eq("aceptación: 3 ecocardiogramas y 2 ciclos", [acept.echoCount, acept.cycles, acept.dap], [3, 2, "Sí"]);
eq("el mismo ciclo en dos eventos cuenta una vez", cv([ibu(1), ibu(1)]).cycles, 1);
eq("misma n.º con otra droga son ciclos distintos", cv([ibu(1), { dap: "Sí", dapTx: "Paracetamol", dapCycle: 1 }]).cycles, 2);
eq("droga migrada sin n.º: no es ciclo y se avisa", [cv([{ dap: "Sí", dapTx: "Ibuprofeno" }]).cycles, cv([{ dap: "Sí", dapTx: "Ibuprofeno" }]).uncycled], [0, true]);
eq("«Ninguno» no es tratamiento", cv([{ dap: "Sí", dapTx: "Ninguno" }]).drugs, []);
eq("sin eventos: DAP, HTP y DVA sin dato", [cv([]).dap, cv([]).htp, cv([]).dva], ["", "", ""]);
eq("cierre invasivo registrado", cv([{ dap: "Sí", dapInvasive: "No" }, { dap: "Sí", dapInvasive: "Ligadura quirúrgica" }]).invasive, "Ligadura quirúrgica");
eq("DVA con drogas", [cv([{ dva: "Sí", dvaDrugs: "Dopamina" }, { dva: "No" }]).dva, cv([{ dva: "Sí", dvaDrugs: "Dopamina" }]).dvaDrugs], ["Sí", ["Dopamina"]]);

eq("ciclos sin dato si una droga no tiene n.º", cv([ibu(1), { dap: "Sí", dapTx: "Ibuprofeno" }]).cyclesKnown, false);
eq("ciclos sin dato si un ductus «Sí» no responde el tratamiento", cv([{ dap: "Sí" }]).cyclesKnown, false);
eq("ductus «Sí» sin tratamiento («Ninguno»): 0 ciclos es dato", [cv([{ dap: "Sí", dapTx: "Ninguno" }]).cyclesKnown, cv([{ dap: "Sí", dapTx: "Ninguno" }]).cycles], [true, 0]);
eq("hipoglucemia anterior «Desconocido» no se vuelve «No»", ENG.deriveMetabolic(pt({ hypoglycemia: "Desconocido" })).hypoEver, "");

console.log(`Cronologías: ${total} casos · ${fails ? fails + " diferencias" : "todos coinciden"}`);
process.exit(fails ? 1 : 0);
