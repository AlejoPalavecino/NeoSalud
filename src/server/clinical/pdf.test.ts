import { describe, expect, it } from "vitest";
import { documentHtml, documentPlainText } from "./pdf";

const base = {
  institution: "Servicio de Neonatología",
  title: "Ingreso",
  patient: { fullName: "RN <script>alert(1)</script>", code: "NEO-2026-000001", hc: "HC-1" },
  body: "Linea 1\n<b>no es HTML</b> & más",
  signer: { fullName: "Dra. Prueba", license: "MN 1" },
  validatedAt: new Date("2026-12-02T15:00:00Z"),
  sha256: "a".repeat(64),
  amendReason: null,
  generatedAt: new Date("2026-12-02T16:00:00Z"),
};

describe("HTML del PDF", () => {
  it("escapa el texto clínico (no se puede inyectar HTML)", () => {
    const html = documentHtml({ ...base, status: "validated" });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;b&gt;no es HTML&lt;/b&gt; &amp; más");
  });
  it("firmado: bloque de firma con matrícula, fecha argentina y huella", () => {
    const html = documentHtml({ ...base, status: "validated" });
    expect(html).toContain("Dra. Prueba · MN 1");
    expect(html).toContain("02/12/2026 12:00");
    expect(html).toContain("a".repeat(64));
    expect(html).not.toContain("BORRADOR");
  });
  it("borrador: leyenda sin validez y sin bloque de firma", () => {
    const html = documentHtml({ ...base, status: "draft", signer: null, sha256: null, validatedAt: null });
    expect(html).toContain("BORRADOR — sin validez");
    expect(html).not.toContain("Firmado por");
  });
});

// PED-20: el Word sale de documentPlainText; lleva el mismo cuerpo y las mismas marcas que el PDF.
describe("texto del Word", () => {
  it("firmado: cuerpo sin escapar, firma con matrícula, fecha y huella, sin marca de borrador", () => {
    const t = documentPlainText({ ...base, status: "validated" });
    expect(t).toContain("Linea 1\n<b>no es HTML</b> & más");
    expect(t).toContain("Firmado por: Dra. Prueba · MN 1");
    expect(t).toContain("Fecha y hora: 02/12/2026 12:00");
    expect(t).toContain("a".repeat(64));
    expect(t).not.toContain("BORRADOR");
  });
  it("borrador y versión enmendada llevan la misma marca que el PDF", () => {
    for (const [status, mark] of [
      ["draft", "BORRADOR — sin validez"],
      ["amended", "VERSIÓN REEMPLAZADA POR UNA ENMIENDA"],
    ] as const) {
      expect(documentPlainText({ ...base, status })).toContain(mark);
      expect(documentHtml({ ...base, status })).toContain(mark);
    }
  });
  it("resumen sin alta: sin firma ni marca de borrador, con la aclaración en los dos formatos", () => {
    const input = { ...base, status: "summary" as const, signer: null, sha256: null, validatedAt: null };
    for (const out of [documentPlainText(input), documentHtml(input)]) {
      expect(out).toContain("No constituye epicrisis ni alta.");
      expect(out).not.toContain("BORRADOR");
      expect(out).not.toContain("Firmado por");
    }
  });
});

// PED-21 provisoria (D23): la hoja no tiene firma propia ni marca de documento; lleva su aclaración.
describe("hoja de indicaciones", () => {
  it("aclara que es provisoria en el PDF y en el Word, sin bloque de firma ni la nota del resumen", () => {
    const input = { ...base, status: "indications" as const, signer: null, sha256: null, validatedAt: null };
    for (const out of [documentPlainText(input), documentHtml(input)]) {
      expect(out).toContain("Formato a confirmar con el servicio.");
      expect(out).not.toContain("No constituye epicrisis ni alta.");
      expect(out).not.toContain("Firmado por");
      expect(out).not.toContain("BORRADOR — sin validez");
    }
  });
});
