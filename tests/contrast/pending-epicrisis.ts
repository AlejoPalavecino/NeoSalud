// Diferencia de la maqueta que espera la validación del médico (docs/15 PED-53; ver pending-maqueta.ts).
// Va aparte, sin Vitest, porque también la usa el recorrido 4 de Playwright. Se borra junto con
// pending-maqueta.ts: cuando el producto cambie los nombres, las comparaciones que la usan fallan.

/** Epicrisis de la maqueta con los nombres anteriores de las pesquisas y sin la ampliada. */
export const epicrisisWithOldNames = (text: string) =>
  text.replace(
    /^Pesquisas: endocrino-metabólica (.+?)(?: · ampliada [^·]+)? · EOA (.+)$/m,
    "Pesquisas: FEI $1 · OEA $2",
  );
