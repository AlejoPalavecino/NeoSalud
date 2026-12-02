// Fecha de hoy en Argentina (aaaa-mm-dd). El motor no lee el reloj: el servidor le pasa esta fecha.
export function todayAR(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(now);
}
