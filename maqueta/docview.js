// Formato de los documentos (docs/14 PED-41). Lee el texto tal cual (ingreso, epicrisis, resumen,
// indicaciones) y lo separa en bloques: título, secciones, datos y renglones. No cambia ni agrega
// palabras: solo decide cómo se ven. Lo usan la pantalla, el PDF (impresión) y el Word. Puro.
(function (global) {
  const UP = "A-ZÁÉÍÓÚÜÑ";
  const RULE = /^[=\-_]{10,}\s*$/;
  // «3. MOTIVO DE INGRESO…»: la primera palabra va en mayúsculas. «1. P07.0 - …» es un renglón.
  const H1 = new RegExp(`^\\d+\\.\\s+[${UP}]{4,}`);
  const H2 = new RegExp(`^\\d+\\.\\d+\\s+[${UP}]`);
  const TITLE = new RegExp(`^[${UP}][${UP} ]{5,}( ·.*)?$`);
  const LABEL = /^([^:|.]{2,60}):\s+(\S.*)$/;

  const cell = (t) => {
    const m = LABEL.exec(t.trim());
    return m ? { label: m[1], value: m[2] } : { label: "", value: t.trim() };
  };

  // Bloques: title | flag | h1 | h2 | h3 | li | data { cells } | p | rule
  function parse(text) {
    const out = [];
    let titled = false;
    for (const raw of String(text || "").split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      if (RULE.test(line)) { out.push({ t: "rule" }); continue; }
      if (/^BORRADOR · SIN VALIDAR$/.test(line)) { out.push({ t: "flag", text: line }); continue; }
      if (H1.test(line)) { out.push({ t: "h1", text: line }); continue; }
      if (H2.test(line)) { out.push({ t: "h2", text: line }); continue; }
      if (!titled && TITLE.test(line)) { titled = true; out.push({ t: "title", text: line }); continue; }
      if (/^[-•]\s/.test(line)) { out.push(Object.assign({ t: "li" }, { cells: [cell(line.replace(/^[-•]\s+/, ""))] })); continue; }
      if (/^[^:]{3,80}:$/.test(line)) { out.push({ t: "h3", text: line }); continue; }
      const parts = line.includes(" | ") ? line.split(" | ") : line.split(/\s{3,}/);
      const cells = parts.map(cell);
      if ((parts.length > 1 || /^ /.test(raw)) && cells.every((c) => c.label)) out.push({ t: "data", cells });
      else out.push({ t: "p", cells: parts.length > 1 ? [{ label: "", value: line }] : cells });
    }
    return out;
  }

  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const rich = (c) => (c.label ? `<strong>${esc(c.label)}:</strong> ${esc(c.value)}` : esc(c.value));

  function toHtml(text) {
    let html = "";
    let open = "";
    const to = (kind) => {
      if (open === kind) return;
      if (open) html += open === "li" ? "</ul>" : "</div>";
      if (kind) html += kind === "li" ? "<ul>" : `<div class="docv-data">`;
      open = kind;
    };
    for (const b of parse(text)) {
      to(b.t === "li" || b.t === "data" ? b.t : "");
      if (b.t === "li") html += `<li>${rich(b.cells[0])}</li>`;
      else if (b.t === "data") html += b.cells.map((c) => `<p>${rich(c)}</p>`).join("");
      else if (b.t === "title") html += `<h2>${esc(b.text)}</h2>`;
      else if (b.t === "flag") html += `<p class="docv-flag">${esc(b.text)}</p>`;
      else if (b.t === "h1") html += `<h3>${esc(b.text)}</h3>`;
      else if (b.t === "h2") html += `<h4>${esc(b.text)}</h4>`;
      else if (b.t === "h3") html += `<h5>${esc(b.text)}</h5>`;
      else if (b.t === "p") html += `<p>${rich(b.cells[0])}</p>`;
      else html += "<hr />";
    }
    to("");
    return html;
  }

  global.NEOSALUD_DOCVIEW = { parse, toHtml };
})(typeof window !== "undefined" ? window : globalThis);
