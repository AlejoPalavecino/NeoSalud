import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [
      "src/generated/**",
      ".next/**",
      "node_modules/**",
      "maqueta/**",
      "next-env.d.ts",
      "coverage/**",
    ],
  },
];

export default config;
