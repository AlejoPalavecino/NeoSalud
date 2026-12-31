// Hoja de indicaciones editable (docs/17 PED-59). El ingreso dice la conducta («cafeína 20 mg/kg»); la
// hoja dice lo que enfermería tiene que hacer («cafeína 24 mg, IV»). Se arma con la sección 6 del
// ingreso, el médico la edita y se guarda aparte: el texto del ingreso no cambia.
// Puro: sin pantalla ni estado. Las cuentas son una propuesta que el médico acepta o no; nunca se
// escriben solas y la vía no se supone.
(function (global) {
  const TEXT_KEYS = ["label", "text", "name", "detail", "route", "every", "obs"];
  const clean = (v) => String(v === undefined || v === null ? "" : v).replace(/[ \t]+/g, " ").trim();
  const A = () => global.NEOSALUD_ARREST;

  // ---------------------------------------------------------------- Del ingreso a la hoja

  // «cada 24 h» si el texto lo dice una sola vez. «cada 6 / 12 h» son alternativas: no se elige.
  function everyIn(text) {
    const found = [...new Set([...String(text).matchAll(/\bcada\s+(\d{1,2})\s*(?:h\b|hs\b|horas?\b)/gi)].map((m) => String(Number(m[1]))))];
    return found.length === 1 ? found[0] : "";
  }
  // La vía solo si está escrita, y una sola. EV y endovenosa van como IV, que es la abreviatura del catálogo.
  const ROUTES = [["IV", /\b(IV|EV|intravenos[ao]|endovenos[ao])\b/i], ["VO", /\b(VO|v[ií]a oral|oral)\b/i], ["IM", /\b(IM|intramuscular)\b/i], ["SC", /\b(SC|subcut[aá]ne[ao])\b/i], ["SNG", /\b(SNG|sonda nasog[aá]strica)\b/i]];
  function routeIn(text) {
    const found = ROUTES.filter(([, re]) => re.test(String(text)));
    return found.length === 1 ? found[0][0] : "";
  }
  const blankRow = (kind) => ({ kind, label: "", text: "", name: "", detail: "", route: "", every: "", hours: [], obs: "" });
  const isBlank = (r) => !["text", "name", "detail", "route", "every", "obs"].some((k) => clean(r[k])) && !(r.hours || []).length;

  // «Cafeína: carga 20 mg/kg; mantenimiento 10 mg/kg/día, cada 24 h» son dos indicaciones: la carga va una
  // vez y el mantenimiento cada 24 h.
  function medRows(r) {
    const m = /^(carga\b[^;]*);\s*(mantenimiento\b.*)$/i.exec(r.detail || "");
    const make = (name, detail) => Object.assign(blankRow("med"), { name, detail, route: routeIn(detail), every: everyIn(detail) });
    if (!m) return [make(r.name || "", r.detail || "")];
    const part = (s) => s.replace(/^(carga|mantenimiento)\s*/i, "").trim();
    return [make(`${r.name} (carga)`, part(m[1])), make(`${r.name} (mantenimiento)`, part(m[2]))];
  }

  // Bloques de la hoja a partir de la sección 6. Ninguna línea del ingreso se pierde.
  function fromSection(section) {
    return global.NEOSALUD_XLSX.indicationBlocks(section || []).map((b) => ({
      id: b.id,
      title: b.title,
      rows: b.rows.flatMap((r) => (r.kind === "med" ? medRows(r) : [Object.assign(blankRow(r.kind), { label: r.label || "", text: r.text || "" })]))
    }));
  }

  // ---------------------------------------------------------------- Cuentas

  // Sin decimales de más y sin separador de miles, para que 1000 no se lea como 1.
  function fmtDose(v) {
    const d = v >= 100 ? 1 : v >= 1 ? 2 : v >= 0.01 ? 3 : 5;
    return (v * (1 + 1e-9)).toFixed(d).replace(/\.?0+$/, "").replace(".", ",");
  }
  // «2.500» puede ser dos mil quinientos o dos y medio: no se adivina.
  function parseAmount(t) {
    if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) return null;
    const v = Number(t.replace(",", "."));
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  // Dosis por kilo escritas en el renglón → dosis final con el peso de trabajo. «20 mg/kg» con 1,2 kg →
  // «24 mg (20 mg/kg)». Por día y con intervalo, la dosis de cada toma. Los rangos («5-10 mg/kg») y lo ya
  // calculado se dejan como están. Sin peso o sin nada para calcular, null.
  function doseProposal(text, weightG, every) {
    if (!A().usableWeight(weightG)) return null;
    const kg = weightG / 1000;
    const src = String(text || "");
    const items = [];
    const out = src.replace(/(\d+(?:[.,]\d+)*)\s*(mg|mcg|µg|ug|g|UI|mEq|mmol|ml)\s*\/\s*kg(?:\s*\/\s*(d[ií]a|dosis|hora|h|min)\b)?/gi, (all, amount, unit, per, at) => {
      const before = src.slice(0, at);
      if (/\(\s*$/.test(before) || /\d\s*(?:[-–/]|a)\s*$/.test(before)) return all;
      const v = parseAmount(amount);
      if (v === null) return all;
      const time = (per || "").toLowerCase();
      const byDay = /^d/.test(time) && time !== "dosis";
      const gap = Number(clean(every).replace(",", ".")) || Number(everyIn(src));
      const takes = byDay && gap > 0 && 24 % gap === 0 ? 24 / gap : null;
      const total = (v * kg) / (takes || 1);
      const suffix = byDay ? (takes === null ? " por día" : "") : time === "h" || time === "hora" ? "/h" : time === "min" ? "/min" : "";
      const from = all.replace(/\s+/g, " ");
      const to = `${fmtDose(total)} ${unit}${suffix}`;
      items.push({ from, to });
      return `${to} (${from})`;
    });
    return items.length ? { text: out, items } : null;
  }

  // PHP: volumen y concentración → ml/h y flujo de glucosa. ml/kg/día × kg ÷ 24 = ml/h; el flujo en
  // mg/kg/min es ml/kg/día × (% × 10 mg/ml) ÷ 1440. Caso del médico: 2 kg, 60 ml/kg/día y Dx 10 % → 5 ml/h.
  const DAY_MIN = 1440;
  function php(input) {
    const mlKg = Number(input.mlKgDay);
    const pct = Number(input.dxPct);
    if (!A().usableWeight(input.weightG) || !(mlKg > 0) || !(pct > 0) || pct > 50 || mlKg > 400) return null;
    const mlDay = (mlKg * input.weightG) / 1000;
    return { mlDay, mlHour: mlDay / 24, glucose: (mlKg * pct * 10) / DAY_MIN };
  }
  // Concentración que hace falta para el flujo que pide el ingreso con ese volumen.
  const dxFor = (glucose, mlKgDay) => (Number(glucose) > 0 && Number(mlKgDay) > 0 ? (Number(glucose) * DAY_MIN) / (Number(mlKgDay) * 10) : null);
  function phpText(input) {
    const r = php(input);
    if (!r) return null;
    const f = A().fmtAmount;
    const bag = Number(input.bagMl);
    return `Dextrosa ${fmtDose(Number(input.dxPct))} %${bag > 0 ? `, ${f(bag)} ml` : ""}, a ${f(r.mlHour)} ml/h, IV, en infusión continua. (${fmtDose(Number(input.mlKgDay))} ml/kg/día = ${f(r.mlDay)} ml en 24 h; flujo de glucosa ${fmtDose(Number(r.glucose.toFixed(2)))} mg/kg/min).`;
  }
  // Volumen y flujo que ya están escritos en el PHP del ingreso.
  function phpFrom(text) {
    const pick = (re) => { const m = re.exec(String(text || "")); const v = m ? parseAmount(m[1]) : null; return v === null ? "" : v; };
    return { mlKgDay: pick(/(\d+(?:[.,]\d+)?)\s*ml\/kg\/d[ií]a/i), glucose: pick(/(\d+(?:[.,]\d+)?)\s*mg\/kg\/min/i) };
  }

  // Horas de las tomas a partir de la primera: cada 8 h desde las 6 → 6, 14 y 22.
  function hoursFrom(first, every) {
    const gap = Number(clean(every));
    if (!Number.isInteger(gap) || gap <= 0 || 24 % gap !== 0) return [first];
    return Array.from({ length: 24 / gap }, (_, i) => (first + i * gap) % 24);
  }

  // ---------------------------------------------------------------- Lo que falta

  // Avisos para antes de descargar. No bloquean: la hoja también se completa a mano.
  function pending(blocks, weightG) {
    const rows = blocks.flatMap((b) => b.rows);
    const seen = (r) => TEXT_KEYS.map((k) => clean(r[k])).join(" ");
    const short = (r) => { const n = clean(r.name); return n.length > 44 ? `${n.slice(0, 44).replace(/\s+\S*$/, "")}…` : n; };
    // «Antibióticos de primera línea, según protocolo» no le sirve a enfermería: falta decir cuál.
    const isGeneric = (r) => /primera l[ií]nea|seg[uú]n protocolo/i.test(r.name);
    const all = rows.filter((r) => r.kind === "med" && clean(r.name));
    const meds = all.filter((r) => !isGeneric(r) && !/_{3,}/.test(seen(r)));
    return {
      generic: all.filter(isGeneric).map(short),
      blanks: rows.reduce((n, r) => n + (seen(r).match(/_{3,}/g) || []).length, 0),
      noRoute: meds.filter((r) => !clean(r.route)).map(short),
      perKg: meds.filter((r) => doseProposal(r.detail, A().usableWeight(weightG) ? weightG : 1000, r.every)).map(short),
      otherWeight: rows.filter((r) => r.w && weightG && r.w !== weightG).map((r) => short(r) || clean(r.label).replace(/:$/, ""))
    };
  }

  // ---------------------------------------------------------------- Texto (Word)

  function toText(info, blocks) {
    const hour = (h) => `${h} h`;
    const cell = (v) => clean(v).replace(/\s*\n\s*/g, " ");
    const line = (r) => {
      const tail = [r.route && `Vía ${r.route}`, r.every && (/^\d+$/.test(clean(r.every)) ? `Cada ${r.every} h` : r.every), (r.hours || []).length && `Horarios: ${r.hours.map(hour).join(", ")}`, r.obs && `Obs.: ${cell(r.obs)}`].filter(Boolean);
      const head = r.kind === "fen" ? `${cell(r.label)} ${cell(r.text)}` : r.kind === "med" ? [cell(r.name), cell(r.detail)].filter(Boolean).join(": ") : cell(r.text);
      return [head, ...tail].join(" · ");
    };
    const out = [
      "HOJA DE INDICACIONES",
      ...(info.note ? [info.note.split(" · ").join(". ")] : []),
      `Paciente: ${info.name || "_____"} | N.º de caso: ${info.caseNo || "_____"} | Obra social: ${info.coverage || "_____"}`,
      `Nacimiento: ${info.birth ? info.birth.split("-").reverse().join("/") : "_____"} | Sexo: ${info.sex || "_____"} | Peso: ${typeof info.weightG === "number" ? `${info.weightG.toLocaleString("es-AR")} g` : "_____"} | Fecha de indicación: ${info.date ? info.date.split("-").reverse().join("/") : "_____"}`,
      `Nivel de cuidados: ${info.level || "_____"}`
    ];
    blocks.forEach((b) => {
      const rows = b.rows.filter((r) => !isBlank(r));
      out.push("", b.title.toUpperCase());
      if (!rows.length) out.push("Sin indicaciones.");
      rows.forEach((r) => out.push(r.kind === "heading" ? cell(r.text) : `- ${line(r)}`));
    });
    out.push("", "DIAGNÓSTICOS:", ...(info.diagnoses || []).map((d) => `- ${d}`), "", "Indicó (firma y sello): ____________________", "Farmacia (firma y sello): ____________________");
    return out.join("\n");
  }

  global.NEOSALUD_SHEET = { fromSection, doseProposal, php, phpText, phpFrom, dxFor, hoursFrom, pending, toText, everyIn, routeIn, blankRow, isBlank, fmtDose };
})(typeof window !== "undefined" ? window : globalThis);
