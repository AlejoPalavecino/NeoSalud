// Curvas de crecimiento y resumen nutricional (docs/14 PED-37). Puro: devuelve datos, texto y SVG.
// ⚠️ MAQUETA: la referencia es la aproximada del motor (engine.js GROWTH_REF), no los coeficientes
// oficiales de Fenton. El gráfico lo dice.
(function (global) {
  const E = () => global.NEOSALUD_ENGINE;
  const TL = () => global.NEOSALUD_TIMELINES;
  const METRICS = {
    weight: { label: "Peso", unit: "g", birth: "birthWeight" },
    length: { label: "Talla", unit: "cm", birth: "birthLength" },
    hc: { label: "Circunferencia cefálica", unit: "cm", birth: "birthHc" }
  };
  // z de cada percentil de la distribución normal.
  const LINES = [["P3", -1.881], ["P10", -1.282], ["P50", 0], ["P90", 1.282], ["P97", 1.881]];

  const fmtNum = (v) => Number(v).toLocaleString("es-AR");

  // Todos los controles con fecha: nacimiento, los fijos de la tabla y los de fecha libre, en orden.
  function controls(p) {
    const num = E().num;
    const out = [];
    if (p.birthDate) out.push({ source: "Nacimiento", date: p.birthDate, weight: num(p.birthWeight), length: num(p.birthLength), hc: num(p.birthHc) });
    const fixed = (p.hosp || {}).growthControls || {};
    for (const row of TL().GROWTH.rows) {
      const c = fixed[row.id];
      if (c && c.date) out.push({ source: `Control ${row.label}`, date: c.date, weight: num(c.weight), length: num(c.length), hc: num(c.hc) });
    }
    for (const c of (p.hosp || {}).weightControls || []) {
      if (c.date) out.push({ source: "Control con fecha libre", date: c.date, weight: num(c.weight), length: num(c.length), hc: num(c.hc) });
    }
    return out.filter((c) => c.weight !== null || c.length !== null || c.hc !== null)
      .map((c) => Object.assign(c, { ga: E().correctedGa(p, c.date) }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  function points(p, metric) {
    return controls(p).filter((c) => c[metric] !== null && c.ga)
      .map((c) => ({ x: c.ga.weeks + c.ga.days / 7, y: c[metric], ga: c.ga, date: c.date, source: c.source }));
  }

  function curves(metric, sex) {
    if (sex !== "F" && sex !== "M") return [];
    const [from, to] = E().GROWTH_REF.fenton.range;
    return LINES.map(([id, z]) => {
      const pts = [];
      for (let w = from; w <= to; w++) {
        const m = E().growthMoments("fenton", metric, w, sex);
        pts.push([w, m.mean + z * m.sd]);
      }
      return { id, pts };
    });
  }

  const niceStep = (span) => [1, 2, 5, 10, 200, 500, 1000, 2000].find((s) => span / s <= 6) || 5000;

  function chartSvg(p, metric) {
    const M = METRICS[metric];
    const W = 360, H = 260, L = 46, R = 34, T = 12, B = 34;
    const [x0, x1] = E().GROWTH_REF.fenton.range;
    const all = points(p, metric);
    const pts = all.filter((d) => d.x >= x0 && d.x <= x1);
    const cs = curves(metric, p.sex);
    const ys = [...cs.flatMap((c) => c.pts.map((q) => q[1])), ...pts.map((d) => d.y)];
    if (!ys.length) return { svg: "", shown: 0, hidden: all.length };
    const step = niceStep(Math.max(...ys) - Math.min(...ys));
    const lo = Math.floor(Math.min(...ys) / step) * step;
    const hi = Math.max(lo + step, Math.ceil(Math.max(...ys) / step) * step);
    const X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
    const Y = (v) => H - B - ((v - lo) / (hi - lo)) * (H - T - B);
    const path = (q) => q.map(([a, b], i) => `${i ? "L" : "M"}${X(a).toFixed(1)} ${Y(b).toFixed(1)}`).join("");
    let grid = "";
    for (let v = lo; v <= hi + 1e-9; v += step) grid += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="gc-grid"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${fmtNum(v)}</text>`;
    for (let w = x0; w <= x1; w += 4) grid += `<text x="${X(w)}" y="${H - B + 16}" text-anchor="middle">${w}</text>`;
    const ref = cs.map((c) => {
      const end = c.pts[c.pts.length - 1];
      const main = c.id !== "P10" && c.id !== "P90";
      return `<path d="${path(c.pts)}" class="gc-ref${main ? "" : " is-thin"}"/>${main ? `<text x="${X(end[0]) + 4}" y="${Y(end[1]) + 4}">${c.id}</text>` : ""}`;
    }).join("");
    const line = pts.length > 1 ? `<path d="${path(pts.map((d) => [d.x, d.y]))}" class="gc-line"/>` : "";
    const dots = pts.map((d) => {
      const tip = `${fmtNum(d.y)} ${M.unit} · ${E().fmtCorrectedGa(d.ga)} · ${E().fmtDate(d.date)} · ${d.source}`;
      return `<g class="gc-pt" tabindex="0" role="img" aria-label="${tip}" data-gc-tip="${tip}"><circle cx="${X(d.x).toFixed(1)}" cy="${Y(d.y).toFixed(1)}" r="12" class="gc-hit"/><circle cx="${X(d.x).toFixed(1)}" cy="${Y(d.y).toFixed(1)}" r="4" class="gc-dot"/><title>${tip}</title></g>`;
    }).join("");
    return {
      shown: pts.length, hidden: all.length - pts.length,
      svg: `<svg viewBox="0 0 ${W} ${H}" class="gc" role="group" aria-label="${M.label} según edad gestacional corregida">${grid}${ref}${line}${dots}<text x="${(L + W - R) / 2}" y="${H - 3}" text-anchor="middle">Semanas de EG corregida</text></svg>`
    };
  }

  // Solo lo registrado; lo que falta dice «Sin responder» o «Sin registros».
  function nutritionSummary(p, today) {
    const e = E();
    const h = p.hosp || {};
    const val = (v, unit) => (v === null || v === undefined || v === "" ? "Sin responder" : `${fmtNum(v)}${unit ? ` ${unit}` : ""}`);
    const list = controls(p).filter((c) => c.date <= today);
    const n = e.deriveNutrition(p);
    const nutr = TL().TIMELINES.nutr;
    const events = [...(h.nutrEvents || [])].filter((r) => !r.date || r.date <= today).sort((a, b) => a.day - b.day);
    const nut = (v) => (v === null || v === undefined ? "Sin dato" : `día ${v}`);
    return [
      "RESUMEN NUTRICIONAL · UNIDAD DE NEONATOLOGÍA",
      "================================================================",
      "1. DATOS DEL PACIENTE",
      `Paciente: ${p.fullName} | ID: ${p.id} | HC: ${p.hc || "Sin responder"} | Sexo: ${e.sexLabel(p.sex)}`,
      `EG al nacer: ${e.fmtGa(p.gaWeeks, p.gaDays)} | Peso al nacer: ${e.fmtWeight(p.birthWeight)} | Talla al nacer: ${val(e.num(p.birthLength), "cm")} | CC al nacer: ${val(e.num(p.birthHc), "cm")}`,
      `Peso mínimo: ${val(e.num(h.minWeight), "g")}${e.num(h.minWeightDay) === null ? "" : ` (día ${h.minWeightDay})`} | Fecha del resumen: ${e.fmtDate(today)}`,
      "",
      "2. EVOLUCIÓN DEL CRECIMIENTO",
      ...(list.length ? list.map((c) => `- ${e.fmtDate(c.date)}${c.ga ? ` (${e.fmtCorrectedGa(c.ga)})` : ""}: ${[c.weight !== null ? `peso ${fmtNum(c.weight)} g` : "", c.length !== null ? `talla ${fmtNum(c.length)} cm` : "", c.hc !== null ? `CC ${fmtNum(c.hc)} cm` : ""].filter(Boolean).join(", ")}. ${c.source}.`) : ["Sin controles registrados."]),
      "",
      "3. ALIMENTACIÓN",
      ...((h.nutrEvents || []).length ? [`Nutrición parenteral: ${n.nptDays} días | Inicio enteral: ${nut(n.enteralStartDay)} | 100 cc/kg/día: ${nut(n.day100cc)} | Fortificación: ${nut(n.fortificationDay)}`] : []),
      ...(events.length ? events.map((r) => `- ${nutr.columns.map(([lab, fn]) => [lab, fn(r, p)]).filter(([, v]) => v && v !== "—").map(([lab, v]) => (lab === "Día" ? v : `${lab.toLowerCase()} ${v}`)).join(", ")}.`) : ["Sin eventos nutricionales registrados."]),
      e.supplementsLine(h),
      `NEC: ${h.nec || "Sin responder"}`,
      "",
      "----------------------------------------------------------------",
      `Generado por la aplicación al ${e.fmtDate(today)}, sin validación médica.`
    ].join("\n");
  }

  global.NEOSALUD_GROWTH = { METRICS, controls, points, curves, chartSvg, nutritionSummary };
})(typeof window !== "undefined" ? window : globalThis);
