import { describe, expect, it } from "vitest";
import { documentHtml } from "./pdf";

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
