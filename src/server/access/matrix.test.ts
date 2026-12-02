import { describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { can, PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS } from "./matrix";

describe("matriz de permisos (docs/01 §4)", () => {
  it("todos los roles tienen permisos y nombre", () => {
    for (const r of Object.values(Role)) {
      expect(ROLE_PERMISSIONS[r]).toBeDefined();
      expect(ROLE_LABELS[r]).toBeTruthy();
      for (const p of ROLE_PERMISSIONS[r]) expect(PERMISSIONS[p]).toBeTruthy();
    }
  });
  it("solo médicos de planta, guardia y jefatura firman", () => {
    const signers = Object.values(Role).filter((r) => can(r, "signDocuments"));
    expect(signers.sort()).toEqual(["HEAD_OF_SERVICE", "ON_CALL_PHYSICIAN", "STAFF_NEONATOLOGIST"]);
  });
  it("dirección no modifica nada", () => {
    for (const p of [
      "createPatient",
      "editClinical",
      "signDocuments",
      "importFiles",
      "manageConfig",
    ] as const)
      expect(can(Role.MANAGEMENT, p)).toBe(false);
  });
  it("administración TI no ve datos clínicos", () => {
    expect(can(Role.IT_ADMIN, "viewClinical")).toBe(false);
    expect(can(Role.IT_ADMIN, "viewStats")).toBe(false);
    expect(can(Role.IT_ADMIN, "manageUsers")).toBe(true);
  });
  it("solo planta y jefatura exportan con identificación", () => {
    const full = Object.values(Role).filter((r) => can(r, "exportFull"));
    expect(full.sort()).toEqual(["HEAD_OF_SERVICE", "STAFF_NEONATOLOGIST"]);
  });
});

describe("permisos efectivos con ajustes de la jefatura", () => {
  it("un ajuste agrega o quita permisos", async () => {
    const { effectiveFrom } = await import("./matrix");
    const set = effectiveFrom(Role.RESIDENT, [
      { permission: "signDocuments", granted: true },
      { permission: "viewStats", granted: false },
      { permission: "inexistente", granted: true },
    ]);
    expect(set.has("signDocuments")).toBe(true);
    expect(set.has("viewStats")).toBe(false);
  });
  it("los permisos fijos no se pueden cambiar", async () => {
    const { effectiveFrom } = await import("./matrix");
    expect(
      effectiveFrom(Role.HEAD_OF_SERVICE, [{ permission: "manageUsers", granted: false }]).has("manageUsers"),
    ).toBe(true);
    expect(
      effectiveFrom(Role.IT_ADMIN, [{ permission: "viewClinical", granted: true }]).has("viewClinical"),
    ).toBe(false);
  });
});
