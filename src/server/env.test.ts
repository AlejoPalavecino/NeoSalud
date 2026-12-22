import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { envSchema } from "./env";

const vps = {
  NEOSALUD_ENV: "prod",
  DATABASE_URL: "postgresql://u:p@db:5432/neosalud",
  NEOSALUD_SECRET_KEY: randomBytes(32).toString("base64"),
  GOTENBERG_URL: "http://gotenberg:3000",
  TRUST_PROXY: "true",
};
const problems = (e: Record<string, string | undefined>) =>
  envSchema.safeParse(e).error?.issues.map((i) => i.path.join(".")) ?? [];

describe("configuración del servidor", () => {
  it("acepta la configuración de la VPS", () => {
    expect(problems(vps)).toEqual([]);
  });

  it.each([
    ["NEOSALUD_SECRET_KEY", "bG9jYWwtc29sby1kYXRvcy1maWN0aWNpb3MtMzJiISE="],
    ["NEOSALUD_SECRET_KEY", "Y2ktb25seS1rZXktMzItYnl0ZXMtbG9uZy0hISEhISE="],
    ["TRUST_PROXY", undefined],
    ["COOKIE_SECURE", "false"],
    ["GOTENBERG_URL", undefined],
  ])("en preprod y prod rechaza %s = %s", (key, value) => {
    for (const NEOSALUD_ENV of ["preprod", "prod"])
      expect(problems({ ...vps, NEOSALUD_ENV, [key]: value })).toEqual([key]);
  });

  it("en una computadora local alcanza con la base y la clave", () => {
    expect(
      problems({
        DATABASE_URL: vps.DATABASE_URL,
        NEOSALUD_SECRET_KEY: "bG9jYWwtc29sby1kYXRvcy1maWN0aWNpb3MtMzJiISE=",
      }),
    ).toEqual([]);
  });
});
