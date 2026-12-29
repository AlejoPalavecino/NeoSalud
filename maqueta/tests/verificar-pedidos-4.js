// Verifica la hoja de paro (PED-33) contra los resultados que guarda el Excel del servicio para un
// peso de 1.755 g, con las dosis que corrigió el médico el 28/12/2026 (docs/15 PED-46), y el vademécum
// editable (PED-34). Sin datos de pacientes.
// Uso: node maqueta/tests/verificar-pedidos-4.js
const path = require("path");
global.window = global;
for (const f of ["arrest.js", "vademecum.js", "catalogs.js"]) require(path.join(__dirname, "..", f));
const A = window.NEOSALUD_ARREST;
const C = window.NEOSALUD_CATALOGS;

let fails = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) { fails++; console.log(`✗ ${name}: esperado ${JSON.stringify(want)} · obtenido ${JSON.stringify(got)}`); }
};
const near = (name, got, want) => {
  total++;
  if (!(Math.abs(got - want) < 1e-9)) { fails++; console.log(`✗ ${name}: esperado ${want} · obtenido ${got}`); }
};

// ---- Hoja de paro: valores calculados por el Excel (celdas entre paréntesis) ----
const s = A.arrestSheet(1755);
const b = Object.fromEntries(s.boluses.map((x) => [x.id, x.ml]));
near("adrenalina EV (I16)", b.adreEv, 0.351);
near("adrenalina ET (I17)", b.adreEt, 1.755);
near("naloxona (I18)", b.naloxona, 0.43875);
near("adenosina, peso × 0,1 / 3 (médico, 28/12)", b.adenosina, 0.0585);
near("glucosado 10 % (I20)", b.glucosa, 3.51);
near("fisiológico (I21)", b.fisiologico, 17.55);
near("morfina (I24)", b.morfina, 0.1755);
near("fentanilo (I25)", b.fentanilo, 0.351);
near("midazolam (I26)", b.midazolam, 0.1755);
near("vecuronio (I27)", b.vecuronio, 0.1755);
near("rocuronio 0,6 mg/kg (médico, 28/12)", b.rocuronio, 1.053);
near("atropina (I29)", b.atropina, 0.351);
const inf = Object.fromEntries(s.infusions.map((x) => [x.id, [x.amount, x.ml]]));
const wantInf = {
  vasopresina: [3.03264, 0.151632], dobutamina: [50.544, 4.04352], adrenalina: [0.25272, 0.25272],
  noradrenalina: [0.25272, 0.25272], prostaglandina: [25.272, 0.050544], milrinona: [2.5272, 2.5272]
};
for (const [id, [m, v]] of Object.entries(wantInf)) { near(`${id}: cantidad (E33:E38)`, inf[id][0], m); near(`${id}: volumen a extraer (F33:F38)`, inf[id][1], v); }
near("catéter arterial (C42)", s.catheters.arterialCm, 14.265);
near("catéter venoso (C44)", s.catheters.venousCm, 8.1325);
near("profundidad del tubo (E44)", s.tube.depthCm, 7.755);
near("cardioversión inicial (I43)", s.cardioversion.firstJ, 1.755);
near("cardioversión posterior (J43)", s.cardioversion.nextJ, 3.51);
const surf = Object.fromEntries(s.surfactant.map((x) => [x.id, [x.firstMl, x.nextMl]]));
near("Curosurf 1.ª dosis (E45)", surf.curosurf[0], 4.3875);
near("Curosurf 2.ª dosis (G45)", surf.curosurf[1], 2.19375);
near("Survanta, 100 mg/kg del prospecto", surf.survanta[0], 7.02);
near("Survanta, dosis siguientes", surf.survanta[1], 7.02);
eq("concentraciones de las ampollas (médico, 28/12)", ["dobutamina", "adrenalina", "noradrenalina"].map((id) => s.infusions.find((i) => i.id === id).ampoule), [12.5, 1, 1]);
eq("rango de la vasopresina", s.infusions.find((i) => i.id === "vasopresina").range, "0,0002 - 0,0012");
eq("volumen final de todas las infusiones", [...new Set(s.infusions.map((i) => i.volume))], [24]);
// CUA = peso × 3 + 9; CUV = CUA / 2 + 1 (médico, 28/12).
near("catéter arterial con 1.000 g", A.arrestSheet(1000).catheters.arterialCm, 12);
near("catéter venoso con 1.000 g", A.arrestSheet(1000).catheters.venousCm, 7);

// ---- Tubo: menos de 1,2 kg, de 1,2 a 2,2 y más de 2,2 (médico, 28/12) ----
for (const [g, mm] of [[600, 2.5], [1001, 2.5], [1199, 2.5], [1200, 3], [2200, 3], [2201, 3.5], [3600, 3.5]]) eq(`tubo con ${g} g`, A.arrestSheet(g).tube.diameterMm, mm);

// ---- Sin peso utilizable no hay cálculo ----
for (const v of [null, undefined, "", 0, NaN, -5, 1.755, 25000, "1755"]) eq(`peso ${JSON.stringify(v)} no calcula`, A.arrestSheet(v), null);

// ---- De dónde sale el peso ----
const p = { birthWeight: 1500, birthDate: "2026-11-01", hosp: { growthControls: { d7: { date: "2026-11-08", weight: 1450 }, d14: { date: "2026-11-15", weight: 1600 }, d28: { date: "2026-11-29", weight: 1900 }, w36: { date: "2026-11-20", weight: "" } } } };
eq("el más reciente primero; ni futuros ni vacíos", A.weightOptions(p, "2026-11-22").map((x) => [x.id, x.grams]), [["control-d14", 1600], ["control-d7", 1450], ["nacimiento", 1500]]);
eq("antigüedad del peso", [A.weightAgeDays("2026-11-10", "2026-11-22"), A.weightAgeDays("2026-11-22", "2026-11-22"), A.weightAgeDays("", "2026-11-22")], [12, 0, null]);
eq("sin pesos cargados", A.weightOptions({ birthWeight: "", hosp: {} }, "2026-11-22"), []);
eq("un decimal; más solo por debajo de 1", [0.351, 0.0585, 17.55, 1.04, 3, 10, 0.1, 0.0195].map(A.fmtAmount), ["0,35", "0,059", "17,6", "1", "3", "10", "0,1", "0,02"]);
eq("distancias siempre con un decimal", [7.755, 8, 14.265].map(A.fmtCm), ["7,8", "8,0", "14,3"]);

// ---- Peso de trabajo (docs/15 PED-47) ----
const pick = (w) => (w ? [w.kind, w.grams, w.needsDefinition] : null);
const baby = (over) => Object.assign({ birthWeight: 1500, birthDate: "2026-11-01", hosp: { growthControls: { d3: { date: "2026-11-04", weight: 1400 }, d10: { date: "2026-11-11", weight: 1550 } } } }, over);
const define = (...workWeights) => baby({ hosp: Object.assign({ workWeights }, baby().hosp) });
eq("primera semana: el del nacimiento aunque haya uno real", pick(A.workingWeight(baby(), "2026-11-05")), ["nacimiento", 1500, false]);
eq("día 7: todavía el del nacimiento", pick(A.workingWeight(baby(), "2026-11-08")), ["nacimiento", 1500, false]);
eq("día 8 sin definir: el último real, avisando", pick(A.workingWeight(baby(), "2026-11-09")), ["real", 1400, true]);
eq("día 10 sin definir: el real de ese día", pick(A.workingWeight(baby(), "2026-11-11")), ["real", 1550, true]);
const w1 = { date: "2026-11-05", grams: 1300, basis: "Otro valor", reason: "Edema", by: "Dra. Ficticia" };
const w2 = { date: "2026-11-10", grams: 1450, basis: "Otro valor", reason: "Edema", by: "Dra. Ficticia" };
eq("lo definido por un médico manda en la primera semana", pick(A.workingWeight(define(w1), "2026-11-06")), ["definido", 1300, false]);
eq("lo definido en la primera semana no pasa a la segunda", pick(A.workingWeight(define(w1), "2026-11-09")), ["real", 1400, true]);
eq("lo definido desde el día 8 sigue vigente", pick(A.workingWeight(define(w1, w2), "2026-11-20")), ["definido", 1450, false]);
eq("no usa una definición con fecha posterior", pick(A.workingWeight(define(w2), "2026-11-09")), ["real", 1400, true]);
eq("dos del mismo día: la última cargada", A.workingWeight(define(w2, Object.assign({}, w2, { grams: 1480 })), "2026-11-10").grams, 1480);
eq("sin fecha de nacimiento no se supone la primera semana", pick(A.workingWeight(baby({ birthDate: "", hosp: {} }), "2026-11-05")), ["nacimiento", 1500, true]);
eq("sin ningún peso no hay peso de trabajo", A.workingWeight({ birthWeight: "", birthDate: "2026-11-01", hosp: {} }, "2026-11-05"), null);

// ---- Vademécum ----
const cat = C.seed();
eq("cantidades del catálogo provisorio", [cat.meds.length, cat.routes.length, cat.diet.length], [653, 17, 39]);
eq("nadie queda marcado como neonatal de entrada", cat.meds.some((m) => m.neo), false);
eq("repetidos exactos señalados", C.repeatedIds("meds", cat.meds).size, 10);
const base = [
  { id: "med-1", generic: "FICTICINA 10MG amp", brand: "UNO", form: "amp", neo: true, active: true },
  { id: "med-2", generic: "FICTICINA 20MG amp", brand: "UNO", form: "amp", neo: false, active: true },
  { id: "med-3", generic: "FICTICINA 30MG amp", brand: "UNO", form: "amp", neo: false, active: false }
];
const parsed = C.parseRows("meds", 'MEDICAMENTO: NOMBRE GENERICO\tNOMBRE COMERCIAL\tPRESENTACION\nficticina 10mg  amp\tUno\tamp\nFICTICINA 30MG amp\tUNO\tamp\n\nNUEVINA 5MG\tDOS\tcomp\nNUEVINA 5MG\tDOS\tcomp\n\tSIN NOMBRE\tamp');
eq("lee lo pegado sin el encabezado", [parsed.rows.length, parsed.skipped], [4, 1]);
const d = C.diff("meds", base, parsed.rows);
eq("comparación", [d.same, d.added.length, d.returning.map((x) => x.id), d.missing.map((x) => x.id), d.repeated], [1, 1, ["med-3"], ["med-2"], 1]);
const keep = C.applyDiff("meds", base, d, {});
eq("sin pedirlo no desactiva ni reactiva", keep.map((x) => [x.id, x.active]), [["med-1", true], ["med-2", true], ["med-3", false], ["med-4", true]]);
eq("conserva la marca neonatal", keep[0].neo, true);
eq("si se pide, desactiva y reactiva", C.applyDiff("meds", base, d, { deactivateMissing: true, reactivate: true }).map((x) => x.active), [true, false, true, true]);
eq("el catálogo original no se modifica", base[1].active, true);
const self = C.diff("meds", cat.meds, C.parseRows("meds", cat.meds.map((m) => [m.generic, m.brand, m.form].join("\t")).join("\n")).rows);
eq("pegar la misma lista no cambia nada", [self.same, self.added.length, self.missing.length, self.repeated], [648, 0, 0, 5]);

console.log(fails ? `${fails} de ${total} con error` : `OK · ${total} casos`);
process.exit(fails ? 1 : 0);
