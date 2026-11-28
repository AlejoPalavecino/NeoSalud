// Verifica el motor de la maqueta contra resultados de referencia.
// Uso: node maqueta/tests/verificar-calculadoras.js
const path = require("path");
global.window = {};
require(path.join(__dirname, "..", "engine.js"));
const ENG = window.NEOSALUD_ENGINE;
const { casos, fuente } = require("./kaiser-casos.json");

const TOL = 0.05; // por 1.000 (la oficial redondea a 2 decimales)
let fails = 0;
let worst = 0;
for (const c of casos) {
  const r = ENG.calcKaiser({ version: c.version, incidence: c.incidencia, gaWeeks: c.egSemanas, gaDays: c.egDias,
    maxTempC: c.tempMaxC, romHours: c.horasRpm, gbs: c.egb, maternalAbx: c.atb, examStatus: "" });
  const got = { alNacer: r.riskBirth, buenAspecto: r.byExam["Buen aspecto"].posterior,
    equivoco: r.byExam["Equívoco"].posterior, enfermedadClinica: r.byExam["Enfermedad clínica"].posterior };
  for (const k of Object.keys(c.oficial)) {
    const diff = Math.abs(got[k] - c.oficial[k]);
    // Tolerancia relativa para riesgos altos (redondeo de las razones de verosimilitud).
    const tol = Math.max(TOL, c.oficial[k] * 0.005);
    worst = Math.max(worst, diff / Math.max(1, c.oficial[k]));
    if (diff > tol) { fails++; console.log(`✗ Kaiser ${c.version} ${JSON.stringify(c)} ${k}: oficial ${c.oficial[k]} · maqueta ${got[k]}`); }
  }
}
console.log(`Kaiser: ${casos.length} casos (${fuente}) · ${fails ? fails + " diferencias" : "todos coinciden"}`);
process.exit(fails ? 1 : 0);
