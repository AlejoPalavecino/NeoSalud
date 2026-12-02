import { fmtDate, fmtGa, fmtWeight, num } from "@/clinical-engine/format";

/** «28+2 sem · 1.120 g» con el formato de la maqueta para listas y cunas. */
export function gaWeight(gaWeeks: unknown, gaDays: unknown, birthWeight: unknown) {
  return `${fmtGa(gaWeeks, gaDays, "EG s/d")}${num(gaWeeks) === null ? "" : " sem"} · ${fmtWeight(birthWeight, "peso s/d")}`;
}

/** Quita tildes y pasa a minúsculas, para buscar sin importar cómo se escribió. */
export function fold(t: string | null | undefined) {
  return String(t ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export { fmtDate };
