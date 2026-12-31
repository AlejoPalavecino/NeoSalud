// Tablero de indicadores (docs/17 PED-66): 12 tarjetas, los 6 paneles que eligió el médico y uno de
// morbilidad. Solo arma el HTML; los números salen de indicators.js y los clics los atiende app.js.
(function (global) {
  const I = global.NEOSALUD_INDICATORS;
  const E = () => global.NEOSALUD_ENGINE;
  const esc = (s) => String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const monthName = (ym) => `${MONTHS[Number(ym.slice(5)) - 1]} de ${ym.slice(0, 4)}`;
  const f1 = (v, d) => { const t = Number(v.toFixed(d === undefined ? 1 : d)); return (Object.is(t, -0) ? 0 : t).toLocaleString("es-AR", { maximumFractionDigits: d === undefined ? 1 : d }); };
  const plural = (n, one, many) => `${f1(n)} ${n === 1 ? one : many}`;

  const UNIT = { pct: " %", mil: " por mil", days: " días", pd: "", n: "", avg: "", turn: "" };
  const fmt = (x) => (x.value === null ? "—" : `${f1(x.value, x.unit === "turn" ? 2 : 1)}${UNIT[x.unit] === " días" && f1(x.value) === "1" ? " día" : UNIT[x.unit]}`);
  const nN = (x) => (x.value === null ? x.why : x.d === null || x.unit === "avg" ? "" : `${f1(x.n)} de ${f1(x.d)}`);
  function delta(cur, prev) {
    const c = I.change(cur, prev);
    if (!c) return "";
    if (c.kind === "nc") return "antes 0: sin comparación";
    const v = f1(c.value);
    const sign = v === "0" ? "" : c.value > 0 ? "+" : "−";
    if (v === "0") return "sin cambios";
    return `${sign}${v.replace("-", "")}${c.kind === "pct" ? " %" : c.kind === "pp" ? (/^[+−-]?1$/.test(v) ? " punto" : " puntos") : " por mil"}`;
  }

  function rangeText(per) {
    const a = I.isoOf(per.from), b = I.isoOf(per.to);
    const day = (iso) => Number(iso.slice(8));
    if (a.slice(0, 7) === b.slice(0, 7)) return `${day(a)} al ${day(b)} de ${monthName(a.slice(0, 7))}`;
    return `${day(a)} de ${monthName(a.slice(0, 7))} al ${day(b)} de ${monthName(b.slice(0, 7))}`;
  }

  // ---------------------------------------------------------------- Piezas

  const tip = (text) => ` tabindex="0" data-tip="${esc(text)}" aria-label="${esc(text)}" role="img"`;
  const legend = (items) => `<ul class="db-legend">${items.map(([cls, label]) => `<li><i class="${cls}"></i>${esc(label)}</li>`).join("")}</ul>`;
  const details = (label, html) => `<details class="db-more"><summary>${esc(label)}</summary>${html}</details>`;
  const plainTable = (head, rows) => `<div class="table-wrap"><table class="clinical-table db-plain"><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td class="num">${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>`;
  const panel = (title, sub, body, cls) => `<section class="panel${cls ? ` ${cls}` : ""}"><div class="panel-head"><div><h2 class="panel-title">${esc(title)}</h2>${sub ? `<p class="panel-sub">${esc(sub)}</p>` : ""}</div></div><div class="panel-body">${body}</div></section>`;

  // Indicador por renglón: valor, casos y cambio. Lo que falta va debajo del nombre.
  function rows(list, hasPrev) {
    return `<div class="table-wrap"><table class="db-table"><thead><tr><th scope="col">Indicador</th><th scope="col">Valor</th><th scope="col">Casos</th>${hasPrev ? `<th scope="col">Cambio</th>` : ""}</tr></thead>
      <tbody>${list.map(([label, cur, prev, note]) => `<tr><th scope="row">${esc(label)}${[cur.missing ? `${cur.missing} sin dato` : "", note || ""].filter(Boolean).map((n) => `<span>${esc(n)}</span>`).join("")}</th>
        <td class="num"><strong>${esc(fmt(cur))}</strong></td><td class="num">${esc(cur.value === null ? (/^No hay/.test(cur.why) ? "sin casos" : "no corresponde") : nN(cur))}</td>${hasPrev ? `<td class="num">${esc(delta(cur, prev))}</td>` : ""}</tr>`).join("")}</tbody></table></div>`;
  }

  // Barras horizontales de una sola serie. El largo es sobre 100 % o sobre el valor más grande.
  function hbars(list, full) {
    if (list.length && list.every((x) => x.d === 0)) return `<p class="field-hint">Sin casos en el período.</p>`;
    const max = full ? 100 : Math.max(1, ...list.map((x) => x.value || 0));
    return `<div class="db-bars">${list.map((x) => `<div class="db-bar"${tip(`${x.label}: ${fmt(x)}${x.d ? ` (${f1(x.n)} de ${f1(x.d)})` : ""}`)}><span>${esc(x.label)}</span><span class="db-track"><i style="width:${(100 * (x.value || 0)) / max}%"></i></span><span class="num">${esc(x.text || (x.d === null ? fmt(x) : `${f1(x.n)} · ${fmt(x)}`))}</span></div>`).join("")}</div>`;
  }

  // Columnas por mes: una o dos series, mismo eje.
  function columns(months, series, caption) {
    const max = Math.max(0, ...series.flatMap((s) => s.values.map((v) => v.value || 0))) || 1;
    return `<figure class="db-cols-wrap"><div class="db-cols">${months.map((ym, i) => `<div class="db-col"><div class="db-col-bars">${series.map((s) => { const v = s.values[i]; const label = `${s.label ? `${s.label}, ` : ""}${monthName(ym)}: ${v.value === null ? v.why : fmt(v)}${v.d && v.unit !== "avg" ? ` (${nN(v)})` : ""}`;
      return `<div class="db-col-one"${tip(label)}><span class="db-col-v num">${v.value === null ? "—" : f1(v.value, v.unit === "turn" ? 2 : 1)}</span><i class="${s.cls}" style="height:${(100 * (v.value || 0)) / max}%"></i></div>`; }).join("")}</div><span class="db-col-x">${MONTHS[Number(ym.slice(5)) - 1].slice(0, 3)}</span></div>`).join("")}</div>${caption ? `<figcaption class="field-hint">${esc(caption)}</figcaption>` : ""}</figure>`;
  }

  // Pacientes al cierre de cada día contra las camas operativas.
  function censusChart(daily) {
    if (!daily.length) return "";
    const n = daily.length;
    const top = Math.max(1, ...daily.map((d) => Math.max(d.close, d.beds || 0))) + 1;
    const W = 1000, H = 200;
    const x = (i) => (i * W) / n, y = (v) => H - (v * H) / top;
    const step = (get) => daily.map((d, i) => { const v = get(d); return v === null ? "" : `${i && get(daily[i - 1]) !== null ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}H${x(i + 1).toFixed(1)}`; }).join("");
    const line = step((d) => d.close);
    const last = daily[n - 1];
    const label = (d) => `${E().fmtDate(d.date)}: ${plural(d.close, "paciente", "pacientes")} al cierre, ${plural(d.beds || 0, "cama operativa", "camas operativas")}`;
    const ticks = [0, Math.round(top / 2), top].filter((v, i, a) => a.indexOf(v) === i);
    return `<div class="db-line"><div class="db-line-y">${ticks.map((v) => `<span class="num" style="bottom:${(100 * v) / top}%">${v}</span>`).join("")}</div>
      <div class="db-line-plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${ticks.map((v) => `<path class="db-grid" d="M0 ${y(v).toFixed(1)}H${W}"/>`).join("")}<path class="db-area" d="${line}V${H}H0Z"/><path class="db-cap" d="${step((d) => d.beds)}"/><path class="db-census" d="${line}"/></svg>
        <div class="db-hits">${daily.map((d) => `<span data-tip="${esc(label(d))}"></span>`).join("")}</div>
        <span class="db-cap-label" style="bottom:${(100 * (last.beds || 0)) / top}%">${plural(last.beds || 0, "cama operativa", "camas operativas")}</span></div>
      <div class="db-line-x"><span>${E().fmtDate(daily[0].date)}</span><span>${E().fmtDate(last.date)}</span></div></div>`;
  }

  // Una sola barra partida: las partes suman el total.
  function stacked(parts, classes) {
    const shown = parts.map((p, i) => [p, classes[i]]).filter(([p]) => p.n > 0);
    return `<div class="db-stack">${shown.map(([p, cls]) => `<span class="${cls}" style="flex-grow:${p.n}"${tip(`${p.label}: ${fmt(p)} (${f1(p.n)} de ${f1(p.d)} días-paciente)`)}>${p.value >= 9 ? esc(`${f1(p.value, 0)} %`) : ""}</span>`).join("")}</div>${legend(parts.map((p, i) => [classes[i], `${p.label}: ${f1(p.n || 0)} días`]))}`;
  }

  function matrix(m) {
    const max = Math.max(1, ...m.cells.flat());
    const GA = ["< 28", "28 a 31", "32 a 33", "34 a 36", "37 a 41", "≥ 42"];
    return `<div class="table-wrap"><table class="db-matrix"><caption>Peso al nacer por semanas de gestación (${plural(m.known, "bebé", "bebés")}${m.missing ? `, ${m.missing} sin dato` : ""})</caption><thead><tr><th scope="col"><span class="sr-only">Peso</span></th>${GA.map((g) => `<th scope="col">${g}</th>`).join("")}</tr></thead>
      <tbody>${m.cells.map((row, i) => `<tr><th scope="row">${I.WT_BANDS[i][1]}</th>${row.map((v) => `<td class="num" style="--p:${v ? Math.round(15 + (45 * v) / max) : 0}%">${v || ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  // ---------------------------------------------------------------- Pantalla

  const CARD_SUB = {
    R01: (c, x) => [`${plural(c.R01.events || 0, "parto o cesárea", "partos o cesáreas")}`, x.kind !== "ytd" && x.ytd.R01.value !== null ? `En el año: ${fmt(x.ytd.R01)}` : ""],
    I01: (c) => [plural(c.I01.episodes, "episodio de internación", "episodios de internación")],
    O01: (c) => [`Censo promedio: ${fmt(c.O04)} por día`],
    O05: (c) => [c.O05.value === null ? "" : `${f1(c.O05.n)} de ${f1(c.O05.d)} días-cama`],
    A10: (c) => [c.A10.value === null ? "" : `Mediana: ${f1(c.A10.median)} días · ${plural(c.A10.d, "egreso", "egresos")}`],
    O10: (c) => [c.O10.value === null ? "" : `${plural(c.O10.n, "egreso", "egresos")} en ${f1(c.O10.d)} camas`],
    C03: (c) => [c.C03.value === null ? "" : `UCI ${fmt(c.C01[0])} · UTI ${fmt(c.C01[1])}`],
    C13: (c) => [`${plural(c.C13.babies, "bebé", "bebés")}`],
    C15: (c) => [`${plural(c.C15.babies, "bebé", "bebés")}`, `Arterial umbilical aparte: ${plural(c.C15.cua, "día", "días")}`],
    M01: (c, x) => [nN(c.M01), x.kind !== "r12" ? `12 meses: ${fmt(x.r12.M01)} (${nN(x.r12.M01)})` : ""],
    M03: (c, x) => [nN(c.M03), c.M03.value !== null && c.M03.provisional ? "Provisional" : "", x.kind !== "r12" && x.r12.M03.value !== null ? `12 meses: ${fmt(x.r12.M03)} (${nN(x.r12.M03)})` : ""],
    A07: (c, x) => [nN(c.A07), c.A07.provisional ? "Provisional" : "", x.kind !== "r12" ? `12 meses: ${fmt(x.r12.A07)} (${nN(x.r12.A07)})` : ""]
  };

  function html({ model, view, morbidity, bookGap, bedsNote }) {
    const months = I.monthsOf(model);
    const ym = months.includes(view.ym) ? view.ym : months[0];
    const kind = view.kind || "month";
    const f = { origin: view.origin || "all", ga: view.ga || "all", weight: view.weight || "all" };
    const per = I.periodOf(model, kind, ym);
    const prevPer = I.previousOf(model, per);
    const c = I.compute(model, per, f);
    const p = prevPer ? I.compute(model, prevPer, f) : null;
    const extra = { kind, ytd: kind === "ytd" ? c : I.compute(model, I.periodOf(model, "ytd", ym), f), r12: kind === "r12" ? c : I.compute(model, I.periodOf(model, "r12", ym), f) };
    const series = months.filter((m) => m <= ym).slice(0, 12).reverse();
    const byMonth = series.map((m) => I.compute(model, I.periodOf(model, "month", m), f));
    const pick = I.CARDS.some(([k]) => k === view.card) ? view.card : "R01";
    const pv = (k) => (p ? p[k] : null);
    const row = (label, k, note) => [label, c[k], pv(k), note];
    const has = !!p;
    const partial = model.today < Date.parse(`${I.addMonths(ym, 1)}-01T00:00:00Z`) / 86400000 - 1;

    const select = (id, label, opts, val) => `<div class="field"><label for="db-${id}">${label}</label><select class="select" id="db-${id}" data-db="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === val ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`;
    const cards = I.CARDS.map(([k, label]) => {
      const d = has ? delta(c[k], pv(k)) : "";
      const sub = CARD_SUB[k](c, extra).filter(Boolean);
      return `<button class="db-card" type="button" data-db-card="${k}" aria-pressed="${k === pick}"><span class="db-card-label">${esc(label)}</span><span class="db-card-value">${esc(fmt(c[k]))}</span>
        ${c[k].value === null ? `<span class="db-card-sub">${esc(c[k].why)}</span>` : sub.map((s) => `<span class="db-card-sub">${esc(s)}</span>`).join("")}${d ? `<span class="db-card-delta">${esc(d)}</span>` : ""}</button>`;
    }).join("");
    const def = I.CARDS.find(([k]) => k === pick);
    const trend = byMonth.map((m) => m[pick]);
    const reasons = Object.entries(c.A04.reasons || {});
    const mort = c.M07.filter((x) => x.value !== null);

    return `
      <div class="page-header"><div><h1 class="page-title">Tablero</h1>
        <p class="page-desc">Actividad y resultados del servicio, con las fórmulas del diccionario de indicadores del 29/12/2026.</p></div></div>
      <section class="panel"><div class="panel-body db-filters">
        ${select("kind", "Período", I.PERIODS, kind)}${select("ym", kind === "month" ? "Mes" : "Hasta", months.map((m) => [m, monthName(m)]), ym)}
        ${select("origin", "Lugar de nacimiento", I.FILTERS.origin, f.origin)}${select("ga", "Edad gestacional", I.FILTERS.ga, f.ga)}${select("weight", "Peso al nacer", I.FILTERS.weight, f.weight)}
        <p class="db-period"><strong>${esc(rangeText(per))}</strong>${partial ? ` (${MONTHS[Number(ym.slice(5)) - 1]} sigue en curso)` : ""}. ${per.clipped ? "Antes no hay datos cargados. " : ""}${has ? `Los cambios comparan con ${esc(rangeText(prevPer))}.` : "Sin un período anterior completo para comparar."}${I.isFiltered(f) ? ` <button class="link-btn" type="button" data-db-clear>Quitar filtros</button>` : ""}</p>
      </div></section>
      ${bookGap ? `<div class="banner banner-warn"><div><strong>${bookGap === 1 ? "Un bebé nacido acá no figura" : `${bookGap} bebés nacidos acá no figuran`} en Recepciones.</strong> No ${bookGap === 1 ? "cuenta" : "cuentan"} como ${bookGap === 1 ? "nacido vivo" : "nacidos vivos"} hasta que se ${bookGap === 1 ? "cargue" : "carguen"}.</div></div>` : ""}
      <div class="db-cards">${cards}</div>
      ${panel(`${def[1]}, mes a mes`, `${def[2]}. Tocá otra tarjeta para ver la suya`, `${columns(series, [{ label: "", cls: "db-s1", values: trend }], partial ? `${monthName(ym)}: hasta el día ${Number(I.isoOf(per.to).slice(8))}` : "")}
        ${details("Ver los números", plainTable(["Mes", "Valor", "Casos"], series.map((m, i) => [monthName(m), fmt(trend[i]), nN(trend[i])])))}`)}
      <div class="db-panels"><div>
        ${panel("Nacimientos y recepción", "Recién nacidos vivos en el hospital", `${rows([
          row("Cesáreas, por evento obstétrico", "R04"), row("VPP al nacer", "R13"), row("Recepción crítica", "R19", "Intubación, compresiones o adrenalina"),
          row("Normotermia al ingreso a Neo", "R25", c.R25.value === null ? "" : `Menos de 36,5 °C: ${c.R25.low} · más de 37,5 °C: ${c.R25.high}`), row("Temperatura registrada", "R26")], has)}`)}
        ${panel("Flujo de pacientes", "Ingresos y egresos de Neonatología", `${legend([["db-s1", "Ingresos"], ["db-s2", "Egresos"]])}${columns(series, [{ label: "Ingresos", cls: "db-s1", values: byMonth.map((m) => ({ value: m.I01.episodes, unit: "n", d: null })) }, { label: "Egresos", cls: "db-s2", values: byMonth.map((m) => m.A01) }])}
          ${rows([row("Egresos", "A01"), row("Altas a domicilio", "A02"), row("Pases a otro servicio", "A03"), row("Traslados a otra institución", "A04"), row("Traslados por límite terapéutico", "A05"), row("Traslados por falta de capacidad", "A06", "Cama, equipo o personal")], has)}
          ${reasons.length ? `<h3 class="db-sub">Motivos de traslado</h3>${hbars(reasons.map(([label, n]) => ({ label, n, d: null, value: n, unit: "n" })))}` : ""}`)}
        ${panel("Cuidados y soporte", `${plural(c.O01.value, "día-paciente", "días-paciente")}. Cada día cuenta el nivel más alto`, `${c.C03.value === null ? `<p class="field-hint">${esc(c.C03.why)}</p>` : stacked(c.C01, ["db-o1", "db-o2", "db-o3"])}${c.C03.missing ? `<p class="field-hint">${c.C03.missing} días sin nivel cargado</p>` : ""}
          <h3 class="db-sub">Días con cada soporte</h3><p class="field-hint">Un día puede tener varios: no se suman.</p>${hbars(c.C09.map((x) => Object.assign({}, x, { text: plural(x.n, "día", "días") })))}
          ${c.C09.some((x) => x.missing) ? `<p class="field-hint">Hay drogas vasoactivas sin «Último día con DVA»: se cuenta solo el día cargado.</p>` : ""}
          <h3 class="db-sub">Soporte respiratorio más intenso de cada día</h3>${hbars(c.C12.rows.filter((x) => x.n > 0 || !["ECMO", "VAFO"].includes(x.id)), true)}${c.C12.missing ? `<p class="field-hint">${plural(c.C12.missing, "día", "días")} de atención sin soporte registrado, aparte.</p>` : ""}`)}
        ${panel("Morbilidad", "Bebés ingresados en el período; los mismos cálculos de Estadísticas", morbidityHtml(morbidity(c.cohort)))}
        </div><div>
        ${panel("Demanda y perfil neonatal", "Bebés con su primer ingreso en el período", `${rows([row("Nacidos acá que se internaron", "I02"), row("Nacidos acá, sobre los ingresos", "I03", c.I03.value === null ? "" : `Nacidos afuera: ${c.I03.outborn}`), row("Microprematuros", "I09", "Menos de 26 semanas o menos de 750 g")], has)}
          <h3 class="db-sub">Por edad gestacional${c.I07.missing ? ` (${c.I07.missing} sin dato)` : ""}</h3>${hbars(c.I07.rows, true)}
          <h3 class="db-sub">Por peso al nacer${c.I08.missing ? ` (${c.I08.missing} sin dato)` : ""}</h3>${hbars(c.I08.rows, true)}
          ${c.I08.known ? `<p class="field-hint">Acumulados: ${c.I08cuts.map((x) => `${x.label.toLowerCase()}, ${fmt(x)} (${f1(x.n)})`).join("; ")}.</p>` : ""}
          ${details("Ver peso y edad gestacional juntos", matrix(c.I10))}`)}
        ${panel("Capacidad y saturación", bedsNote, `${I.isFiltered(f) ? `<p class="field-hint">${esc(c.O05.why)}. Quitá los filtros para verla.</p>` : `${legend([["db-s1", "Pacientes al cierre del día"], ["db-dash", "Camas operativas"]])}${censusChart(c.daily)}`}
          ${rows([row("Censo promedio", "O04"), row("Ocupación del día más cargado", "O06", c.O06.day ? E().fmtDate(c.O06.day) : ""), row("Días con la unidad llena", "O08"), row("Días con sobreocupación", "O09"), row("Días libres de cada cama entre bebés", "O12", c.O12.value !== null && c.O12.value < 0 ? "Negativo: más días-paciente que camas. Revisar la capacidad cargada" : "")], has)}
          ${I.isFiltered(f) ? "" : details("Ver día por día", plainTable(["Día", "Pacientes al cierre", "Camas"], c.daily.map((d) => [E().fmtDate(d.date), String(d.close), String(d.beds ?? "—")])))}`)}
        ${panel("Resultados y mortalidad", "Con pocos casos conviene mirar 12 meses", `${rows([row("Neonatal precoz (menos de 7 días)", "M04"), row("Neonatal tardía (7 a 27 días)", "M05"), row("Vivos al alta a domicilio", "M09", [c.M09.pending ? `${c.M09.pending} siguen internados` : "", c.M09.moved ? `${c.M09.moved} en otro servicio u hospital` : ""].filter(Boolean).join(" · ")),
          row("Seguimiento a 28 días", "M13", [c.M13.pending ? `${c.M13.pending} todavía no los cumplen` : "", c.M13.unknown ? `${c.M13.unknown} sin responder` : ""].filter(Boolean).join(" · "))], has)}
          ${c.M03.value !== null && c.M03.provisional ? `<p class="field-hint"><strong>Mortalidad neonatal provisional:</strong> es el mínimo observado hasta completar el seguimiento a 28 días. Se responde en Recepciones.</p>` : ""}
          <h3 class="db-sub">Mortalidad neonatal por peso y edad gestacional</h3>${mort.length ? plainTable(["Grupo", "Por mil", "Casos"], mort.map((x) => [x.label, f1(x.value), nN(x)])) : `<p class="field-hint">${esc(c.M03.why || "No nacieron bebés de estos grupos en el período")}.</p>`}`)}
      </div>      </div>
      <section class="panel"><div class="panel-body">${details("Cómo se calcula cada indicador", `<div class="table-wrap"><table class="clinical-table db-plain"><thead><tr><th scope="col">Código</th><th scope="col">Indicador</th><th scope="col">Fórmula</th></tr></thead><tbody>${I.DEFS.map(([k, l, t]) => `<tr><td class="mono">${k}</td><th scope="row">${esc(l)}</th><td>${esc(t)}</td></tr>`).join("")}</tbody></table></div>
        <p class="field-hint">Si el denominador es cero se muestra «—», nunca 0 %. Lo que falta cargar se informa aparte. Los cambios de porcentajes van en puntos.</p>`)}</div></section>`;
  }

  function morbidityHtml(m) {
    const t = (label, x, note) => [label, { value: x.rate, n: x.yes, d: x.denom, unit: "pct", why: "No hay casos evaluables", missing: x.missing }, null, note];
    const per = (label, n, d, rate, note) => [label, { value: rate, n, d, unit: "mil", why: "No hay días en el período" }, null, note];
    return rows([
      t("Infección asociada al cuidado (IAAS)", m.iaas), per("Infección asociada a catéter", m.clabsiEvents, m.totalCatheterDays, m.clabsiRate1000, "Por mil días-catéter"),
      per("Neumonía asociada a ventilación (NAVM)", m.navEvents, m.totalVentDays, m.navRate1000, "Por mil días de ventilación"),
      t("Displasia broncopulmonar (DBP)", m.dbp, "En menores de 32 semanas"), t("ROP, cualquier estadio", m.ropAny, "En bebés con riesgo"), t("ROP grave o tratada", m.ropSevere)
    ], false);
  }

  global.NEOSALUD_DASHBOARD = { html, fmt, delta };
})(window);
