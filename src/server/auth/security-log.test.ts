import { afterEach, describe, expect, it, vi } from "vitest";
import { logFailedAccess, validIp } from "./security-log";

describe("registro de accesos fallidos para fail2ban", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  afterEach(() => warn.mockClear());

  it("escribe la IP y el motivo, con el formato que lee fail2ban", () => {
    logFailedAccess("203.0.113.7", "bad_password");
    expect(warn).toHaveBeenCalledWith("neosalud-acceso fallido ip=203.0.113.7 motivo=bad_password");
  });

  it("no escribe nada sin una IP válida ni por un bloqueo ya vigente", () => {
    logFailedAccess(null, "bad_password");
    logFailedAccess("1.2.3.4 ip=9.9.9.9", "bad_password");
    logFailedAccess("203.0.113.7", "ip_blocked");
    logFailedAccess("203.0.113.7", "locked");
    expect(warn).not.toHaveBeenCalled();
  });

  it("valida IPv4 e IPv6", () => {
    expect(validIp(" 203.0.113.7 ")).toBe("203.0.113.7");
    expect(validIp("2001:db8::1")).toBe("2001:db8::1");
    expect(validIp("no-es-ip")).toBeNull();
    expect(validIp(undefined)).toBeNull();
  });
});
