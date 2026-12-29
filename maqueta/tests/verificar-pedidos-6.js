// Verifica los pedidos del 28/12/2026 (docs/15, PED-49 a PED-56) que no dependen de la pantalla, con
// casos ficticios. La hoja de paro y el peso de trabajo están en verificar-pedidos-4.js.
// Uso: node maqueta/tests/verificar-pedidos-6.js
const path = require("path");
global.window = global;
for (const f of ["brand.js", "data.js", "cohort.js", "engine.js", "schema.js", "timelines.js", "docview.js", "docx.js", "arrest.js", "vademecum.js", "catalogs.js", "xlsx.js", "growth.js"]) require(path.join(__dirname, "..", f));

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

console.log(fails ? `${fails} de ${total} con error` : `Pedidos 6 · OK · ${total} casos`);
process.exit(fails ? 1 : 0);
