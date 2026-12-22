// Excel (.xlsx) sin dependencias, para la hoja de indicaciones (docs/14 PED-40). Usa el ZIP de docx.js.
// Propuesta provisoria hasta recibir el esquema del servicio. No interpreta la indicación: copia los
// renglones de la sección 6 del ingreso y deja la cuadrícula horaria para enfermería.
(function (global) {
  const FIRST_HOUR = 8;
  const HOURS = Array.from({ length: 24 }, (_, i) => (FIRST_HOUR + i) % 24);
  const EXTRA_ROWS = 2; // renglones vacíos por grupo: después del ingreso la hoja se sigue a mano
  // Estilos: índices de cellXfs en stylesXml.
  const S = { text: 0, title: 1, group: 2, cell: 3, hour: 4, slot: 5, note: 6, warn: 7 };

  const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  function colName(i) {
    let n = i + 1;
    let s = "";
    while (n) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }

  // sheet = { name, widths, rows: [{ h?, cells: [[texto, estilo], …] }], merges, lists: [{ ref, from }], landscape, head }
  function sheetXml(sh) {
    const rows = sh.rows.map((r, i) => `<row r="${i + 1}"${r.h ? ` ht="${r.h}" customHeight="1"` : ""}>${r.cells.map((c, j) => {
      if (!c) return "";
      const at = `${colName(j)}${i + 1}`;
      return c[0] === "" ? `<c r="${at}" s="${c[1]}"/>` : `<c r="${at}" s="${c[1]}" t="inlineStr"><is><t xml:space="preserve">${xml(c[0])}</t></is></c>`;
    }).join("")}</row>`).join("");
    const merges = (sh.merges || []).length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : "";
    const lists = (sh.lists || []).length ? `<dataValidations count="${sh.lists.length}">${sh.lists.map((l) => `<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${l.ref}"><formula1>${xml(l.from)}</formula1></dataValidation>`).join("")}</dataValidations>` : "";
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetFormatPr defaultRowHeight="15"/><cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rows}</sheetData>${merges}${lists}<pageMargins left="0.4" right="0.4" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="${sh.landscape ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }

  const border = `<border><left style="thin"><color rgb="FF9AA8A3"/></left><right style="thin"><color rgb="FF9AA8A3"/></right><top style="thin"><color rgb="FF9AA8A3"/></top><bottom style="thin"><color rgb="FF9AA8A3"/></bottom><diagonal/></border>`;
  const wrap = (h) => `<alignment${h ? ` horizontal="${h}"` : ""} vertical="center" wrapText="1"/>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="5"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font><font><i/><sz val="9"/><color rgb="FF56655F"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFA33A27"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE1F0EC"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${border}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${wrap()}</xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">${wrap()}</xf><xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${wrap("center")}</xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">${wrap("center")}</xf><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`;

  function workbook(sheets) {
    const n = sheets.map((_, i) => i + 1);
    const head = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;
    const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    return global.NEOSALUD_DOCX.zip([
      { name: "[Content_Types].xml", data: `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${n.map((i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>` },
      { name: "_rels/.rels", data: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { name: "xl/workbook.xml", data: `${head}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>` },
      { name: "xl/_rels/workbook.xml.rels", data: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${n.map((i) => `<Relationship Id="rId${i}" Type="${REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`).join("")}<Relationship Id="rId${n.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>` },
      { name: "xl/styles.xml", data: stylesXml },
      ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) }))
    ]);
  }

  // Alto generoso: una indicación cortada al imprimir es peor que un renglón de más.
  const rowHeight = (t, perLine) => Math.max(20, Math.ceil(t.length / perLine) * 14.5 + 4);

  // Grupos de la sección 6: cada encabezado 6.x con sus renglones, en el orden del ingreso.
  function indicationGroups(section) {
    const groups = [];
    for (const raw of (section || []).slice(1)) {
      const line = raw.trim();
      if (!line) continue;
      if (/^Sugerencias automáticas/.test(line)) break; // avisos de la app, no indicaciones
      const h = /^6\.\d+\s+(.*?):?$/.exec(line);
      if (h) { groups.push({ title: h[1], lines: [] }); continue; }
      if (!groups.length) groups.push({ title: "Indicaciones", lines: [] });
      groups[groups.length - 1].lines.push(line.replace(/^[-•]\s*/, ""));
    }
    return groups.map((g) => Object.assign(g, { drugs: /f[aá]rmac/i.test(g.title) }));
  }

  // info = { institution, head: [líneas], origin, signed, section, meds: [texto], routes: [texto] }
  function indicationsSheets(info) {
    const groups = indicationGroups(info.section);
    const last = colName(1 + HOURS.length);
    const top = (title) => [
      { h: 22, cells: [[`${title} · ${info.institution}`, S.title]] },
      ...info.head.map((l) => ({ cells: [[l, S.text]] })),
      { cells: [[info.origin, S.note]] },
      ...(info.signed ? [] : [{ cells: [["BORRADOR · SIN VALIDAR", S.warn]] }]),
      { cells: [["Formato provisorio, a confirmar con el servicio. Se genera el día del ingreso y se sigue editando en Excel.", S.note]] },
      { cells: [] }
    ];
    const lists = [];
    const main = top("Hoja de indicaciones");
    main.push({ h: 20, cells: [["Indicación", S.group], ["Medicamento (vademécum)", S.group], ...HOURS.map((h) => [String(h), S.hour])] });
    const merges = [];
    for (const g of groups) {
      main.push({ h: 18, cells: [[g.title, S.group], ...Array.from({ length: HOURS.length + 1 }, () => ["", S.group])] });
      merges.push(`A${main.length}:${last}${main.length}`);
      const from = main.length + 1;
      [...g.lines, ...Array(EXTRA_ROWS).fill("")].forEach((t) => main.push({ h: rowHeight(t, 44), cells: [[t, S.cell], ["", S.cell], ...HOURS.map(() => ["", S.slot])] }));
      if (g.drugs && info.meds.length) lists.push({ ref: `B${from}:B${main.length}`, from: `Listas!$A$2:$A$${info.meds.length + 1}` });
    }
    main.push({ cells: [] }, { cells: [["Indicó (firma y sello): ____________________     Recibió enfermería (firma y hora): ____________________", S.text]] });

    const pharma = top("Copia para farmacia");
    pharma.push({ h: 20, cells: ["Indicación", "Medicamento (vademécum)", "Dosis", "Vía", "Frecuencia", "Cantidad", "Entregó"].map((t) => [t, S.group]) });
    const pf = pharma.length + 1;
    [...groups.filter((g) => g.drugs).flatMap((g) => g.lines), ...Array(6).fill("")].forEach((t) => pharma.push({ h: rowHeight(t, 40), cells: [[t, S.cell], ...Array.from({ length: 6 }, () => ["", S.cell])] }));
    const pl = [];
    if (info.meds.length) pl.push({ ref: `B${pf}:B${pharma.length}`, from: `Listas!$A$2:$A$${info.meds.length + 1}` });
    if (info.routes.length) pl.push({ ref: `D${pf}:D${pharma.length}`, from: `Listas!$B$2:$B$${info.routes.length + 1}` });
    pharma.push({ cells: [] }, { cells: [["Médico (firma y sello): ____________________     Farmacia (firma y hora): ____________________", S.text]] });

    const len = Math.max(info.meds.length, info.routes.length);
    return [
      { name: "Indicaciones", landscape: true, widths: [50, 26, ...HOURS.map(() => 3.6)], rows: main, merges, lists },
      { name: "Farmacia", landscape: true, widths: [46, 36, 14, 12, 14, 12, 14], rows: pharma, lists: pl },
      { name: "Listas", widths: [70, 24], rows: [{ cells: [["Medicamentos del vademécum", S.group], ["Vías", S.group]] },
        ...Array.from({ length: len }, (_, i) => ({ cells: [[info.meds[i] || "", S.text], [info.routes[i] || "", S.text]] }))] }
    ];
  }

  global.NEOSALUD_XLSX = { HOURS, workbook, indicationGroups, indicationsSheets };
})(typeof window !== "undefined" ? window : globalThis);
