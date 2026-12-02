import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";

export const TOTP_ISSUER = "NeoSalud";

export function newTotpSecret(): string {
  return generateSecret();
}

export async function checkTotp(secret: string, code: string): Promise<boolean> {
  const token = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return false;
  // Tolera un paso de 30 s antes o después (relojes de teléfonos algo desfasados).
  const result = await verify({ secret, token, epochTolerance: 30 });
  return result.valid;
}

export async function totpQrSvg(secret: string, username: string): Promise<string> {
  const uri = generateURI({ issuer: TOTP_ISSUER, label: username, secret });
  return QRCode.toString(uri, { type: "svg", margin: 1, color: { dark: "#1b2b2c", light: "#fffcf5" } });
}
