/**
 * Vías de administración del servicio: [vía, abreviatura]. Salen de la hoja «Tabla» del Excel de
 * indicaciones del hospital (docs/15), sin corregir la escritura. Iguales a maqueta/vademecum.js.
 */
export const ADMIN_ROUTES = [
  ["Gastrostoma", "GT"],
  ["Inhalatoria", "INH"],
  ["Intramuscular", "IM"],
  ["Intranasal", "Intranasal"],
  ["Intraosea", "Intraosea"],
  ["Intravenosa", "IV"],
  ["Oftalmica", "Oftamica"],
  ["Oral", "VO"],
  ["Otica", "Otica"],
  ["Rectal", "Vrectal"],
  ["Sonda nasogastrica", "SNG"],
  ["Sonda nasoyeyunal", "SNY"],
  ["Subcutanea", "SC"],
  ["Sublingual", "SL"],
  ["Topica", "Topica"],
  ["Trasdermica", "Transdermica"],
  ["Vaginal", "Vagina"],
] as const;
