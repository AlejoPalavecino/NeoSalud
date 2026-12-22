// Vademécum, vías y dieta (docs/14 PED-34): alta del catálogo provisorio y comparación con una lista
// nueva de farmacia. Puro: sin pantalla ni estado.
(function (global) {
  const KINDS = {
    meds: { label: "Medicamentos", one: "medicamento", cols: [["generic", "Nombre genérico"], ["brand", "Nombre comercial"], ["form", "Presentación"]] },
    routes: { label: "Vías", one: "vía", cols: [["name", "Vía"], ["abbr", "Abreviatura"]] },
    diet: { label: "Dieta", one: "producto", cols: [["name", "Producto"]] }
  };
  const PREFIX = { meds: "med", routes: "via", diet: "die" };
  const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
  const keyOf = (kind, it) => KINDS[kind].cols.map(([k]) => clean(it[k]).toUpperCase()).join("|");

  function nextId(kind, list) {
    const max = list.reduce((m, x) => Math.max(m, Number(x.id.split("-")[1]) || 0), 0);
    return `${PREFIX[kind]}-${max + 1}`;
  }

  function seed() {
    const V = global.NEOSALUD_VADEMECUM;
    const make = (kind, rows) => rows.map((r, i) => {
      const it = { id: `${PREFIX[kind]}-${i + 1}`, active: true };
      if (kind === "meds") it.neo = false;
      KINDS[kind].cols.forEach(([k], c) => { it[k] = r[c] || ""; });
      return it;
    });
    return { meds: make("meds", V.MEDS), routes: make("routes", V.ROUTES), diet: make("diet", V.DIET) };
  }

  // Filas pegadas desde Excel (columnas separadas por tabulación) o CSV con punto y coma.
  function parseRows(kind, text) {
    const cols = KINDS[kind].cols;
    const rows = [];
    let skipped = 0;
    String(text || "").split(/\r?\n/).forEach((line, i) => {
      if (!line.trim()) return;
      const parts = line.split(line.includes("\t") ? "\t" : ";").map((x) => clean(x.replace(/^\s*"(.*)"\s*$/, "$1").replace(/""/g, '"')));
      if (i === 0 && /^(medicamento\b|nombre gen|v[ií]as? de|forma$|dieta$|producto$|v[ií]a$)/i.test(parts[0])) return;
      if (!parts[0]) { skipped++; return; }
      const it = {};
      cols.forEach(([k], c) => { it[k] = parts[c] || ""; });
      rows.push(it);
    });
    return { rows, skipped };
  }

  // Compara por el texto completo de la fila. Un nombre corregido aparece como «nuevo» + «no figura»:
  // no se adivina que son el mismo medicamento.
  function diff(kind, list, rows) {
    const byKey = new Map();
    list.forEach((x) => { const k = keyOf(kind, x); byKey.set(k, (byKey.get(k) || []).concat(x)); });
    const seen = new Set();
    const out = { same: 0, added: [], returning: [], missing: [], repeated: 0 };
    rows.forEach((r) => {
      const k = keyOf(kind, r);
      if (seen.has(k)) { out.repeated++; return; }
      seen.add(k);
      const found = byKey.get(k);
      if (!found) out.added.push(r);
      else if (found.some((x) => x.active)) out.same++;
      else out.returning.push(found[0]);
    });
    out.missing = list.filter((x) => x.active && !seen.has(keyOf(kind, x)));
    return out;
  }

  // Nada se borra: lo que ya no figura se desactiva solo si la persona lo pidió.
  function applyDiff(kind, list, d, opts) {
    const off = new Set(opts.deactivateMissing ? d.missing.map((x) => x.id) : []);
    const on = new Set(opts.reactivate ? d.returning.map((x) => x.id) : []);
    const next = list.map((x) => (off.has(x.id) ? Object.assign({}, x, { active: false }) : on.has(x.id) ? Object.assign({}, x, { active: true }) : x));
    d.added.forEach((r) => next.push(Object.assign({ id: nextId(kind, next), active: true }, kind === "meds" ? { neo: false } : {}, r)));
    return next;
  }

  function repeatedIds(kind, list) {
    const count = {};
    list.forEach((x) => { const k = keyOf(kind, x); count[k] = (count[k] || 0) + 1; });
    return new Set(list.filter((x) => count[keyOf(kind, x)] > 1).map((x) => x.id));
  }

  global.NEOSALUD_CATALOGS = { KINDS, clean, keyOf, nextId, seed, parseRows, diff, applyDiff, repeatedIds };
})(window);
