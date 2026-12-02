// Reglas de dependencia de docs/10 §2.1. Las verifica `pnpm lint` en el CI.
const PURE = "^src/(clinical-engine|clinical-schema|reference-data)/";

module.exports = {
  forbidden: [
    {
      name: "motor-puro",
      comment:
        "El motor, el esquema y los datos de referencia corren igual en navegador y servidor: no pueden depender de React, Next, Prisma ni de Node.",
      severity: "error",
      from: { path: PURE },
      to: { path: "node_modules/(react|react-dom|next|@prisma|prisma)/" },
    },
    {
      name: "motor-sin-node",
      comment: "Sin módulos de Node (fs, crypto…): el motor también corre en el navegador.",
      severity: "error",
      from: { path: PURE },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "motor-sin-app",
      comment: "El motor no puede importar código de la app ni del servidor.",
      severity: "error",
      from: { path: PURE },
      to: { path: "^src/(app|components|server)/" },
    },
    {
      name: "referencia-solo-datos",
      comment: "reference-data son datos: no importa el motor ni el esquema.",
      severity: "error",
      from: { path: "^src/reference-data/" },
      to: { path: "^src/(clinical-engine|clinical-schema)/" },
    },
    {
      name: "pantallas-sin-prisma",
      comment: "Las pantallas pasan siempre por un módulo de src/server.",
      severity: "error",
      from: { path: "^src/(app|components)/" },
      to: { path: "node_modules/(@prisma|prisma)/|^src/generated/" },
    },
    {
      name: "sin-ciclos",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules|^src/generated/" },
    exclude: { path: "\\.test\\.ts$" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
  },
};
