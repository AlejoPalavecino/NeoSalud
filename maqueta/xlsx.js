// Hoja de indicaciones con el formato del servicio (docs/15 PED-51; Excel «Indicaciones compacta v4»).
// Se arma una sola vez como grilla y de ahí salen el Excel, la versión imprimible y la editable (docs/17
// PED-59), para que sean la misma hoja. No interpreta la indicación: reparte los renglones de la sección 6
// del ingreso en los bloques de la hoja sin cambiar el texto y no elige medicamentos.
// Excel sin dependencias: usa el ZIP de docx.js.
(function (global) {
  const FIRST_HOUR = 6;  // los turnos de enfermería son de 6 horas, desde las 6
  const SHIFT_HOURS = 6;
  const HOURS = Array.from({ length: 24 }, (_, i) => (FIRST_HOUR + i) % 24);
  const MEDS_MIN = 10;   // renglones de medicación de la hoja del servicio
  const SPARE = 3;       // renglones libres como mínimo: la hoja se sigue editando los días siguientes

  const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  function colName(i) {
    let n = i + 1;
    let s = "";
    while (n) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }

  // ---------------------------------------------------------------- Del texto del ingreso a los bloques

  // Grupos de la sección 6: cada encabezado 6.x con sus renglones, en el orden del ingreso.
  function indicationGroups(section) {
    const groups = [];
    for (const raw of (section || []).slice(1)) {
      const line = raw.trim();
      if (!line) continue;
      if (/^Sugerencias automáticas/.test(line)) break; // avisos de la app, no indicaciones
      const h = /^6\.\d+\s+(.*?):?$/.exec(line);
      if (h) { groups.push({ title: h[1], lines: [] }); continue; }
      if (!groups.length) groups.push({ title: "", lines: [] });
      groups[groups.length - 1].lines.push(line.replace(/^[-•]\s*/, ""));
    }
    return groups;
  }

  // Bloques de la hoja. «own» = encabezado del ingreso que ya está dicho en el título del bloque; los
  // demás se escriben como un renglón más. Lo que no se reconoce va a Cuidados, con su encabezado.
  const BLOCKS = [
    { id: "fen", title: "1. FEN (fluidos, electrolitos y nutrición)", match: /\bFEN\b|fluido|hidrat|nutrici|alimentaci/i, own: /^FEN\b/i, min: 0 },
    { id: "care", title: "2. Cuidados de enfermería", match: /cuidado|enfermer/i, own: /^Cuidados de enfermería/i, min: 5 },
    { id: "resp", title: "3. Indicaciones respiratorias", match: /respirat|ventila|ox[ií]geno/i, own: null, min: 3 },
    { id: "meds", title: "4. Medicaciones y bombas de infusión", match: /f[aá]rmac|medicaci|infusi/i, own: /^Indicaciones farmacológicas/i, min: MEDS_MIN },
    { id: "exams", title: "5. Exámenes e interconsultas", match: /ex[aá]men|interconsulta|laboratorio|pendientes/i, own: /^Exámenes/i, min: 1 }
  ];
  const MATCH_ORDER = ["care", "resp", "meds", "exams", "fen"];
  const blockOf = (title) => BLOCKS.find((b) => b.id === MATCH_ORDER.find((id) => BLOCKS.find((x) => x.id === id).match.test(title))) || BLOCKS[1];

  const FEN_ROWS = ["Dieta:", "PHP1:", "PHP2:", "Otros aportes:", "Volumen total:"];
  const DIET = /^(r[eé]gimen|pecho|alimentaci|VE\b|v[ií]a oral|succi[oó]n|gavage|f[oó]rmula|LH\b|LB\b|leche|ayuno)|lactancia/i;
  // Renglón de FEN que le toca a cada línea. Lo que no es dieta, PHP ni volumen total va a «Otros aportes».
  function fenRows(lines) {
    const out = FEN_ROWS.map((label) => ({ label, lines: [] }));
    let php = 0;
    lines.forEach((l) => {
      const i = /^PHP\b/i.test(l) ? Math.min(2, ++php) : /^(VT\b|volumen total)/i.test(l) ? 4 : DIET.test(l) ? 0 : 3;
      out[i].lines.push(l);
    });
    return out.map((r) => ({ kind: "fen", label: r.label, text: r.lines.join("\n") }));
  }
  // «Cafeína: carga _____ mg/kg» → medicamento y detalle. Sin dos puntos cerca, todo queda en la primera celda.
  function medRow(line) {
    const at = line.indexOf(":");
    return at > 0 && at <= 40 && at < line.length - 1
      ? { kind: "med", name: line.slice(0, at).trim(), detail: line.slice(at + 1).trim() }
      : { kind: "med", name: line, detail: "" };
  }

  // [{ id, title, rows }] con los renglones de los cinco bloques; ninguna línea del ingreso se pierde.
  function indicationBlocks(section) {
    const groups = indicationGroups(section);
    return BLOCKS.map((b) => {
      const mine = groups.filter((g) => blockOf(g.title) === b);
      const rows = [];
      mine.forEach((g, i) => {
        const said = !g.title || (i === 0 && b.own && b.own.test(g.title));
        if (b.id === "fen") {
          if (i === 0) rows.push(...fenRows(g.lines));
          else rows.push({ kind: "fen", label: `${g.title}:`, text: g.lines.join("\n") });
          return;
        }
        if (!said) rows.push({ kind: "heading", text: `${g.title}:` });
        g.lines.forEach((l) => rows.push(b.id === "meds" ? medRow(l) : { kind: "line", text: l }));
      });
      if (b.id === "fen" && !rows.length) rows.push(...fenRows([]));
      const blank = b.id === "meds" ? { kind: "med", name: "", detail: "" } : { kind: "line", text: "" };
      const min = b.id === "meds" ? Math.max(b.min, rows.length + SPARE) : b.min;
      while (rows.length < min) rows.push(Object.assign({}, blank));
      if (b.id === "meds") { let n = 0; rows.forEach((r) => { if (r.kind === "med") r.n = ++n; }); }
      return { id: b.id, title: b.title, rows };
    });
  }

  // ---------------------------------------------------------------- Grilla (la misma para Excel y PDF)

  const WIDTHS = [3.6, 15, 27, 34, 6.4, 7.8, ...HOURS.map(() => 2.4), 11, 11, 11]; // columnas A a AG
  const H0 = 6;                    // G: primera hora
  const LAST = WIDTHS.length - 1;  // AG
  const HEAD_ROWS = 5;

  // Colores y tamaños de la hoja del servicio.
  const STYLES = {
    title: { sz: 14, b: 1, h: "center" }, small: { sz: 10, h: "center" }, label: { sz: 10, b: 1, h: "center" }, labelS: { sz: 8, b: 1, h: "center" },
    value: { sz: 12, h: "center" }, date: { sz: 12, h: "center", fmt: "dd/mm/yyyy" }, weight: { sz: 12, h: "center", fmt: "#,##0" },
    head: { sz: 11, b: 1, h: "center", fill: "F2F2F2" }, hour: { sz: 9, b: 1, h: "center", fill: "F2F2F2" }, hourShift: { sz: 9, b: 1, h: "center", fill: "F2F2F2", shift: 1 },
    section: { sz: 11, b: 1, fill: "EAEAEA" }, rowLabel: { sz: 11, b: 1 }, text: { sz: 12 }, med: { sz: 12, fill: "F7F7F7" },
    num: { sz: 10, h: "center" }, slot: { sz: 12, h: "center" }, slotShift: { sz: 12, h: "center", shift: 1 }, obs: { sz: 11 }, plain: { sz: 10, bare: 1 }, listHead: { sz: 10, b: 1, bare: 1 }
  };

  // Alto de la fila en puntos: Excel no agranda solo las celdas combinadas, y una indicación cortada al
  // imprimir es peor que un poco de aire. per = caracteres que entran por renglón.
  function lineCount(text, per) {
    return String(text).split("\n").reduce((total, part) => {
      let used = 0;
      let lines = 1;
      part.split(" ").forEach((w) => {
        const len = w.length;
        if (used && used + 1 + len > per) { lines++; used = len; } else used += (used ? 1 : 0) + len;
        while (used > per) { lines++; used -= per; }
      });
      return total + lines;
    }, 0);
  }
  const heightFor = (min, ...texts) => Math.max(min, ...texts.map(([t, per]) => lineCount(t, per) * 15.5 + 2));
  const sheetHeight = (rows) => rows.reduce((a, r) => a + r.h, 0);
  const serial = (iso) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400000);

  // info = { name, caseNo, coverage, birth, date (ISO), dateAuto, sex: "F"|"M"|"", weightG, note, level,
  //          diagnoses: [texto], section: [líneas], blocks }. «blocks» son los renglones de la hoja editada
  // (sheet.js); sin ellos salen de «section». Lo que falta queda en blanco, para completar a mano.
  function indicationsGrid(info) {
    const rows = [];
    // cell = [desde, hasta, valor, estilo, { rows, f, logo, e }]; «e» = dato de la hoja que muestra, para editarla.
    const add = (min, cells, h, ref) => rows.push(Object.assign({ min, h: h || min, cells }, ref ? { ref } : {}));
    const days = info.birth && info.date ? serial(info.date) - serial(info.birth) : null;
    add(28, [[0, 2, "", "value", { rows: 2, logo: true }], [3, 29, "INDICACIONES MÉDICAS DE NEONATOLOGÍA / RECETARIO INTERNACIÓN", "title"], [30, 32, "HOJA N.º ______", "small", { rows: 2 }]]);
    add(24, [[3, 13, info.note || "", "small"], [14, 29, `Nivel de cuidados: ${info.level || "____________________"}`, "small"]], heightFor(24, [info.note || "", 58]));
    add(17, [[0, 2, "RN APELLIDO Y NOMBRE", "label"], [3, 3, "N.º CASO", "label"], [4, 10, "OBRA SOCIAL", "label"], [11, 17, "F. NACIMIENTO", "label"], [18, 20, "EDAD (d)", "labelS"], [21, 22, "SEXO", "labelS"], [23, 28, "PESO (g)", "label"], [29, 32, "FECHA DE INDICACIÓN", "label"]]);
    add(22, [
      [0, 2, info.name || "", "value"], [3, 3, info.caseNo || "", "value"], [4, 10, info.coverage || "", "value"],
      [11, 17, info.birth ? serial(info.birth) : "", "date", { iso: info.birth }],
      [18, 20, days === null ? "" : days < 0 ? "Revisar" : days, "value", { f: 'IF(OR(L4="",AD4=""),"",IF(INT(AD4)<INT(L4),"Revisar",INT(AD4)-INT(L4)))' }],
      [21, 22, info.sex || "", "value"], [23, 28, typeof info.weightG === "number" ? info.weightG : "", "weight"],
      [29, 32, info.date ? serial(info.date) : "", "date", Object.assign({ iso: info.date }, info.dateAuto ? { f: "TODAY()" } : {})]
    ], heightFor(22, [info.name || "", 38], [info.coverage || "", 22]));
    const shift = (i) => i % SHIFT_HOURS === 0;
    add(25, [[0, 0, "N.º", "head"], [1, 2, "Indicación / medicación", "head"], [3, 3, "Dosis / preparación / detalle", "head"], [4, 4, "Vía", "head"], [5, 5, "Cada\n(h)", "head"],
      ...HOURS.map((h, i) => [H0 + i, H0 + i, h, shift(i) ? "hourShift" : "hour"]), [30, 32, "Observaciones", "head"]], 28);
    const tail = (r) => [...HOURS.map((h, i) => [H0 + i, H0 + i, (r.hours || []).includes(h) ? "X" : "", shift(i) ? "slotShift" : "slot", { e: "hour", h }]), [30, 32, r.obs || "", "obs", { e: "obs" }]];

    const medRows = [];
    const spare = []; // renglones de medicación libres
    (info.blocks || indicationBlocks(info.section)).forEach((b) => {
      add(18, [[0, LAST, b.title, "section"]], 0, { block: b.id });
      let n = 0;
      b.rows.forEach((r, index) => {
        const ref = { block: b.id, row: index, kind: r.kind };
        const obs = [r.obs || "", 26];
        if (r.kind === "fen") add(17, [[0, 0, "", "num"], [1, 1, r.label, "rowLabel"], [2, 5, r.text, "text", { e: "text" }], ...tail(r)], heightFor(17, [r.text, 70], [r.label, 15], obs), ref);
        else if (r.kind === "med") {
          add(27, [[0, 0, ++n, "num", { e: "n" }], [1, 2, r.name, "med", { e: "name" }], [3, 3, r.detail, "text", { e: "detail" }], [4, 4, r.route || "", "small", { e: "route" }], [5, 5, r.every || "", "small", { e: "every" }], ...tail(r)], heightFor(27, [r.name, 38], [r.detail, 31], obs), ref);
          medRows.push(rows.length);
          if (!r.name && !r.detail && !r.obs) spare.push(rows[rows.length - 1]);
        } else add(b.id === "resp" ? 20 : 17, [[0, 0, "", "num", { e: "n" }], [1, 5, r.text, r.kind === "heading" ? "rowLabel" : "text", { e: "text" }], ...tail(r)], heightFor(b.id === "resp" ? 20 : 17, [r.text, 87], obs), ref);
      });
    });
    const dx = (info.diagnoses || []).map((d, i) => `${i + 1}. ${d}`).join("\n");
    add(17, [[0, 3, "DIAGNÓSTICOS", "label"], [4, 21, "SELLO Y FIRMA DEL MÉDICO", "label"], [22, 32, "FIRMA Y SELLO DE FARMACIA", "label"]]);
    add(34, [[0, 3, dx, "obs"], [4, 21, "", "obs"], [22, 32, "", "obs"]], heightFor(34, [dx, 76]));
    // Con muchas indicaciones, los renglones libres se afinan para que la letra no quede chica al imprimir.
    if (sheetHeight(rows) > 800) spare.forEach((r) => { r.min = r.h = 20; });
    return { widths: WIDTHS, rows, medRows, headRows: HEAD_ROWS };
  }

  // Versión imprimible. Tamaños en «calc(n × var(--k))»: la página fija la escala para que entre en una hoja.
  // editCell(ref, dato, valor, x) devuelve el control de una celda editable, o null para dejarla como texto.
  function gridHtml(grid, logoHtml, editCell) {
    const total = grid.widths.reduce((a, w) => a + w, 0);
    const cell = (ref) => ([from, to, value, style, x]) => {
      const o = x || {};
      const text = o.iso ? o.iso.split("-").reverse().join("/") : typeof value === "number" && style === "weight" ? value.toLocaleString("es-AR") : value;
      const control = editCell && ref ? editCell(ref, o.e || (style === "section" ? "section" : ""), text, o) : null;
      return `<td class="if-${style}"${to > from ? ` colspan="${to - from + 1}"` : ""}${o.rows ? ` rowspan="${o.rows}"` : ""}>${o.logo ? logoHtml || "" : control === null ? esc(text).replace(/\n/g, "<br>") : control}</td>`;
    };
    const tr = (r) => `<tr style="--h:${r.min}">${r.cells.map(cell(r.ref)).join("")}</tr>`;
    return `<table class="ind-form"><colgroup>${grid.widths.map((w) => `<col style="width:${((w * 100) / total).toFixed(3)}%">`).join("")}</colgroup><thead>${grid.rows.slice(0, grid.headRows).map(tr).join("")}</thead><tbody>${grid.rows.slice(grid.headRows).map(tr).join("")}</tbody></table>`;
  }

  // ---------------------------------------------------------------- Excel

  const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const DML = "http://schemas.openxmlformats.org/drawingml/2006";
  const HEAD = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;
  const STYLE_IDS = Object.keys(STYLES);

  function stylesXml() {
    const uniq = (list) => [...new Set(list)];
    const all = STYLE_IDS.map((k) => STYLES[k]);
    const fontKey = (s) => `${s.b ? "<b/>" : ""}<sz val="${s.sz}"/><color rgb="FF161616"/><name val="Arial"/><family val="2"/>`;
    const fonts = uniq(all.map(fontKey));
    const fills = uniq(all.map((s) => s.fill).filter(Boolean));
    const fmts = uniq(all.map((s) => s.fmt).filter((f) => f && f !== "#,##0"));
    const thin = (side, st) => `<${side} style="${st || "thin"}"><color rgb="${st ? "FF161616" : "FFA7A7A7"}"/></${side}>`;
    const borders = [`<left/><right/><top/><bottom/><diagonal/>`, `${thin("left")}${thin("right")}${thin("top")}${thin("bottom")}<diagonal/>`, `${thin("left", "medium")}${thin("right")}${thin("top")}${thin("bottom")}<diagonal/>`];
    const xf = (s) => `<xf numFmtId="${!s.fmt ? 0 : s.fmt === "#,##0" ? 3 : 200 + fmts.indexOf(s.fmt)}" fontId="${1 + fonts.indexOf(fontKey(s))}" fillId="${s.fill ? 2 + fills.indexOf(s.fill) : 0}" borderId="${s.bare ? 0 : s.shift ? 2 : 1}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment${s.h ? ` horizontal="${s.h}"` : ""} vertical="center" wrapText="1"/></xf>`;
    // La fuente 0 define la unidad del ancho de columna: Calibri 11, como en el Excel del servicio.
    return `${HEAD}<styleSheet xmlns="${NS}"><numFmts count="${fmts.length}">${fmts.map((f, i) => `<numFmt numFmtId="${200 + i}" formatCode="${esc(f)}"/>`).join("")}</numFmts><fonts count="${fonts.length + 1}"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font>${fonts.map((f) => `<font>${f}</font>`).join("")}</fonts><fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills.map((f) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${f}"/></patternFill></fill>`).join("")}</fills><borders count="${borders.length}">${borders.map((b) => `<border>${b}</border>`).join("")}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${all.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${all.map(xf).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  }

  function cellXml(ref, value, style, formula) {
    const s = STYLE_IDS.indexOf(style) + 1;
    if (formula) return `<c r="${ref}" s="${s}"${typeof value === "string" ? ' t="str"' : ""}><f>${esc(formula)}</f><v>${esc(value)}</v></c>`;
    if (value === "" || value === null || value === undefined) return `<c r="${ref}" s="${s}"/>`;
    if (typeof value === "number") return `<c r="${ref}" s="${s}"><v>${value}</v></c>`;
    return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
  }

  function mainSheetXml(grid, hasLogo) {
    const merges = [];
    const hanging = {}; // celdas que vienen combinadas desde la fila de arriba, para que lleven borde
    const rows = grid.rows.map((r, i) => {
      const n = i + 1;
      const cells = [...r.cells.map((c) => ({ c, first: true })), ...(hanging[i] || []).map((c) => ({ c, first: false }))].sort((a, b) => a.c[0] - b.c[0]);
      const body = cells.map(({ c: [from, to, value, style, x], first }) => {
        const o = x || {};
        const down = first && o.rows ? o.rows - 1 : 0;
        for (let k = 1; k <= down; k++) (hanging[i + k] || (hanging[i + k] = [])).push([from, to, "", style]);
        if (first && (to > from || down)) merges.push(`${colName(from)}${n}:${colName(to)}${n + down}`);
        return Array.from({ length: to - from + 1 }, (_, j) => cellXml(`${colName(from + j)}${n}`, j || !first ? "" : value, style, j || !first ? "" : o.f)).join("");
      }).join("");
      return `<row r="${n}" ht="${r.h}" customHeight="1">${body}</row>`;
    }).join("");
    const span = (a, b) => (grid.medRows.length ? `${a}${grid.medRows[0]}:${b}${grid.medRows[grid.medRows.length - 1]}` : "");
    const list = (ref, from, prompt) => `<dataValidation type="list" errorStyle="information" allowBlank="1" showErrorMessage="0"${prompt ? ` showInputMessage="1" promptTitle="${esc(prompt[0])}" prompt="${esc(prompt[1])}"` : ""} sqref="${ref}"><formula1>${esc(from)}</formula1></dataValidation>`;
    // Las listas sugieren; no impiden escribir otra cosa, como en el Excel del servicio.
    const rules = [
      list("V4", '"F,M"'),
      list(span("B", "C"), "FarmacosHE", ["Medicaciones", "Puede elegir del vademécum o escribir libremente una medicación o preparación."]),
      `<dataValidation type="none" allowBlank="1" showInputMessage="1" promptTitle="Dosis y preparación" prompt="Cantidad y unidad del fármaco en cuántos ml de qué solución. Agregar ml/h para BIC." sqref="${span("D", "D")}"/>`,
      list(span("E", "E"), "ViasHE")
    ];
    // Una hoja, como el original. Si el ingreso trae muchas indicaciones, sigue en otra con el encabezado repetido.
    const onePage = sheetHeight(grid.rows) <= 1050;
    return `${HEAD}<worksheet xmlns="${NS}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${grid.headRows}" topLeftCell="A${grid.headRows + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${grid.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rows}</sheetData><mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells><dataValidations count="${rules.length}">${rules.join("")}</dataValidations><printOptions horizontalCentered="1"/><pageMargins left="0.5906" right="0.3937" top="0.3937" bottom="0.3937" header="0" footer="0"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="${onePage ? 1 : 0}"/>${hasLogo ? '<drawing r:id="rId1"/>' : ""}</worksheet>`;
  }

  // Hoja con listas: { name, widths, rows: [[texto…]] }; la primera fila es el encabezado.
  function listSheetXml(sh) {
    return `${HEAD}<worksheet xmlns="${NS}"><sheetFormatPr defaultRowHeight="15"/><cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${sh.rows.map((r, i) => `<row r="${i + 1}">${r.map((v, j) => cellXml(`${colName(j)}${i + 1}`, v, i ? "plain" : "listHead")).join("")}</row>`).join("")}</sheetData></worksheet>`;
  }

  function drawingXml(logo) {
    const px = 9525;
    const h = 66;
    const w = Math.min(300, Math.round((h * logo.width) / logo.height));
    const left = Math.max(0, Math.round((334 - w) / 2) - 30); // centrado en A:C (334 px); parte de la columna B
    return `${HEAD}<xdr:wsDr xmlns:xdr="${DML}/spreadsheetDrawing" xmlns:a="${DML}/main"><xdr:oneCellAnchor><xdr:from><xdr:col>1</xdr:col><xdr:colOff>${left * px}</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>${2 * px}</xdr:rowOff></xdr:from><xdr:ext cx="${w * px}" cy="${h * px}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Logo" descr="Logo de la institución"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1" xmlns:r="${REL}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`;
  }

  // lists = { meds: [{ generic, brand, form }], routes: [{ name, abbr }], diet: [texto] }; logo = { bytes, width, height } o null.
  // Sin protección: el servicio sigue editando este archivo los días siguientes.
  function indicationsWorkbook(info, lists, logo) {
    const meds = lists.meds.length ? lists.meds : [{ generic: "", brand: "", form: "" }];
    const routes = lists.routes.length ? lists.routes : [{ name: "", abbr: "" }];
    const extra = [
      { name: "Vademecum", widths: [48, 28, 36], rows: [["MEDICAMENTO: NOMBRE GENERICO", "NOMBRE COMERCIAL", "PRESENTACION FCEUTICA"], ...meds.map((m) => [m.generic, m.brand || "", m.form || ""])] },
      { name: "Tabla", widths: [36, 16], rows: [["VIA", "ABREVIATURA"], ...routes.map((r) => [r.name || r.abbr, r.abbr || r.name])] },
      { name: "Dieta", widths: [60], rows: [["DIETA"], ...(lists.diet || []).map((d) => [d])] }
    ];
    const names = ["Indicaciones", ...extra.map((s) => s.name)];
    const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
    const rel = (id, kind, target) => `<Relationship Id="${id}" Type="${REL}/${kind}" Target="${target}"/>`;
    const rels = (list) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.join("")}</Relationships>`;
    return global.NEOSALUD_DOCX.zip([
      { name: "[Content_Types].xml", data: `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${logo ? '<Default Extension="png" ContentType="image/png"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ""}<Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join("")}</Types>` },
      { name: "_rels/.rels", data: rels([rel("rId1", "officeDocument", "xl/workbook.xml")]) },
      { name: "xl/workbook.xml", data: `${HEAD}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">Indicaciones!$1:$${HEAD_ROWS}</definedName><definedName name="FarmacosHE">Vademecum!$A$2:$A$${meds.length + 1}</definedName><definedName name="ViasHE">Tabla!$B$2:$B$${routes.length + 1}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
      { name: "xl/_rels/workbook.xml.rels", data: rels([...names.map((_, i) => rel(`rId${i + 1}`, "worksheet", `worksheets/sheet${i + 1}.xml`)), rel(`rId${names.length + 1}`, "styles", "styles.xml")]) },
      { name: "xl/styles.xml", data: stylesXml() },
      { name: "xl/worksheets/sheet1.xml", data: mainSheetXml(indicationsGrid(info), !!logo) },
      ...(logo ? [
        { name: "xl/worksheets/_rels/sheet1.xml.rels", data: rels([rel("rId1", "drawing", "../drawings/drawing1.xml")]) },
        { name: "xl/drawings/drawing1.xml", data: drawingXml(logo) },
        { name: "xl/drawings/_rels/drawing1.xml.rels", data: rels([rel("rId1", "image", "../media/logo.png")]) },
        { name: "xl/media/logo.png", data: logo.bytes }
      ] : []),
      ...extra.map((s, i) => ({ name: `xl/worksheets/sheet${i + 2}.xml`, data: listSheetXml(s) }))
    ]);
  }

  global.NEOSALUD_XLSX = { HOURS, indicationGroups, indicationBlocks, indicationsGrid, gridHtml, indicationsWorkbook };
})(typeof window !== "undefined" ? window : globalThis);
