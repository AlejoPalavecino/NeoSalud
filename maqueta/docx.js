// Generador mínimo de Word (.docx) para la maqueta (PED-19, PED-20, D12), sin dependencias.
// Un .docx es un ZIP con XML: acá se arma un ZIP sin compresión («stored») con CRC-32 y un documento
// de párrafos. El texto sale tal cual del documento (las mismas líneas que el PDF); las líneas en
// mayúsculas que empiezan con número («3. MOTIVO…») van en negrita como títulos de sección.
(function (global) {
  "use strict";

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  const enc = new TextEncoder();
  const u16 = (n) => [n & 0xff, (n >>> 8) & 0xff];
  const u32 = (n) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

  /** ZIP sin compresión. files: [{ name, data: string }]. Devuelve Uint8Array. */
  function zip(files) {
    const chunks = [];
    const central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      // Hora y fecha DOS fijas (1/1/2026 00:00): el archivo no depende del reloj.
      const local = [
        ...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x5c21),
        ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)
      ];
      chunks.push(Uint8Array.from(local), name, data);
      central.push(Uint8Array.from([
        ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x5c21),
        ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0),
        ...u16(0), ...u16(0), ...u32(0), ...u32(offset)
      ]), name);
      offset += local.length + name.length + data.length;
    }
    const centralSize = central.reduce((a, c) => a + c.length, 0);
    const end = Uint8Array.from([
      ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length),
      ...u32(centralSize), ...u32(offset), ...u16(0)
    ]);
    const all = [...chunks, ...central, end];
    const out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
    let p = 0;
    for (const c of all) { out.set(c, p); p += c.length; }
    return out;
  }

  const xmlEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const isHeading = (line) => /^\d+\.\s+[A-ZÁÉÍÓÚÑ0-9 ,/()–-]+$/.test(line.trim()) || /^[A-ZÁÉÍÓÚÑ ]{6,}( ·.*)?$/.test(line.trim());

  function paragraph(line) {
    if (!line.trim()) return "<w:p/>";
    const bold = isHeading(line) ? "<w:rPr><w:b/></w:rPr>" : "";
    return `<w:p><w:r>${bold}<w:t xml:space="preserve">${xmlEsc(line)}</w:t></w:r></w:p>`;
  }

  // Con docview.js cargado, el Word lleva la misma jerarquía que la pantalla (docs/14 PED-41).
  const run = (t, rp) => `<w:r>${rp ? `<w:rPr>${rp}</w:rPr>` : ""}<w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r>`;
  const rich = (c) => (c.label ? run(`${c.label}: `, "<w:b/>") : "") + run(c.value);
  const block = (inner, pp) => `<w:p>${pp ? `<w:pPr>${pp}</w:pPr>` : ""}${inner}</w:p>`;
  const RULE = '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="9AA8A3"/></w:pBdr>';
  function formattedBody(text) {
    return global.NEOSALUD_DOCVIEW.parse(text).map((b) => {
      if (b.t === "title") return block(run(b.text, '<w:b/><w:sz w:val="30"/>'), '<w:spacing w:before="60" w:after="120"/>');
      if (b.t === "flag") return block(run(b.text, '<w:b/><w:color w:val="A33A27"/>'));
      if (b.t === "h1") return block(run(b.text, '<w:b/><w:color w:val="0A4F49"/><w:sz w:val="24"/>'), `<w:keepNext/>${RULE}<w:spacing w:before="220" w:after="80"/>`);
      if (b.t === "h2") return block(run(b.text, "<w:b/>"), '<w:keepNext/><w:spacing w:before="120" w:after="40"/><w:ind w:left="200"/>');
      if (b.t === "h3") return block(run(b.text, "<w:b/>"), '<w:keepNext/><w:spacing w:before="80" w:after="40"/><w:ind w:left="200"/>');
      if (b.t === "li") return block(run("•\t") + rich(b.cells[0]), '<w:tabs><w:tab w:val="left" w:pos="560"/></w:tabs><w:ind w:left="560" w:hanging="260"/>');
      if (b.t === "data") return b.cells.map((c) => block(rich(c), '<w:spacing w:after="20"/><w:ind w:left="200"/>')).join("");
      if (b.t === "p") return block(rich(b.cells[0]), '<w:ind w:left="200"/>');
      return "";
    }).join("");
  }
  // head = { institution, logo: { bytes, width, height } } (logo en PNG, opcional)
  function letterhead(head) {
    if (!head) return "";
    let img = "";
    if (head.logo) {
      const cy = 540000;
      const cx = Math.round((cy * head.logo.width) / head.logo.height);
      img = `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Logo" descr="Logo de la institución"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>${run("   ")}`;
    }
    return block(img + run(head.institution, '<w:b/><w:color w:val="56655F"/>'), `${RULE}<w:spacing w:after="160"/>`);
  }

  /** .docx con el texto del documento, una línea por párrafo. Devuelve Uint8Array. */
  function textToDocx(text, title, head) {
    const body = letterhead(head) + (global.NEOSALUD_DOCVIEW ? formattedBody(text) : String(text).split("\n").map(paragraph).join(""));
    const logo = head && head.logo;
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    return zip([
      { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
      { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
      { name: "word/_rels/document.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${logo ? '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' : ""}</Relationships>` },
      ...(logo ? [{ name: "word/media/logo.png", data: logo.bytes }] : []),
      { name: "word/styles.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="21"/><w:lang w:val="es-AR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>` },
      { name: "docProps/core.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlEsc(title || "Documento")}</dc:title><dc:creator>NeoSalud</dc:creator></cp:coreProperties>` },
      { name: "word/document.xml", data: doc }
    ]);
  }

  global.NEOSALUD_DOCX = { textToDocx, zip, crc32 };
})(typeof window !== "undefined" ? window : globalThis);
