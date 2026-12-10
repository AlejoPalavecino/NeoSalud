import { describe, expect, it } from "vitest";
import { crc32, textToDocx } from "./docx";

// El .docx es un ZIP válido con las seis partes, CRC correcto en cada una y el mismo texto que el
// documento, línea por línea (docs/12 PED-20: «el .docx abre en Word con las mismas secciones y texto»).

function readZip(bytes: Uint8Array) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dec = new TextDecoder();
  const parts: Record<string, { data: string; crcOk: boolean }> = {};
  let off = 0;
  while (dv.getUint32(off, true) === 0x04034b50) {
    const crc = dv.getUint32(off + 14, true);
    const size = dv.getUint32(off + 18, true);
    const nameLen = dv.getUint16(off + 26, true);
    const name = dec.decode(bytes.slice(off + 30, off + 30 + nameLen));
    const data = bytes.slice(off + 30 + nameLen, off + 30 + nameLen + size);
    parts[name] = { data: dec.decode(data), crcOk: crc32(data) === crc };
    off += 30 + nameLen + size;
  }
  const eocd = bytes.length - 22;
  return { parts, eocdOk: dv.getUint32(eocd, true) === 0x06054b50, count: dv.getUint16(eocd + 10, true) };
}

const unesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

describe("textToDocx", () => {
  it("CRC-32 contra el valor de referencia", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("ZIP válido con seis partes y el mismo texto, línea por línea", () => {
    const text = [
      "INGRESO · UNIDAD DE NEONATOLOGÍA",
      "",
      "1. ANTECEDENTES MATERNOS",
      "Madre de 31 años & control <5 consultas",
      "Peso: 1.120 g · EG 28+3",
    ].join("\n");
    const bytes = textToDocx(text, "Ingreso médico");
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
    const z = readZip(bytes);
    expect(z.eocdOk).toBe(true);
    expect(z.count).toBe(6);
    expect(Object.values(z.parts).every((p) => p.crcOk)).toBe(true);
    for (const n of ["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml"])
      expect(z.parts[n]).toBeDefined();
    const doc = z.parts["word/document.xml"]!.data;
    const paras = [...doc.matchAll(/<w:p\/>|<w:p>.*?<w:t xml:space="preserve">(.*?)<\/w:t>.*?<\/w:p>/g)].map(
      (m) => unesc(m[1] ?? ""),
    );
    expect(paras.join("\n")).toBe(text);
    // Títulos en negrita; el texto común no.
    expect(doc).toContain('<w:b/></w:rPr><w:t xml:space="preserve">1. ANTECEDENTES MATERNOS');
    expect(doc).not.toContain('<w:b/></w:rPr><w:t xml:space="preserve">Peso');
  });

  it("no depende del reloj: el mismo texto da los mismos bytes", () => {
    expect(textToDocx("A\nB", "T")).toEqual(textToDocx("A\nB", "T"));
  });
});
