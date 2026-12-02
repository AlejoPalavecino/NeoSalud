// INTERGROWTH-21st: referencia de tamaño al nacer para muy prematuros (24+0 a 32+6 semanas).
// Villar J, Giuliani F, Fenton TR, et al. Lancet 2016;387:844–5 (doi:10.1016/S0140-6736(16)00384-6),
// ecuaciones del apéndice. Distribución normal; el peso, en escala logarítmica.
//   GA en semanas decimales (días / 7); sexo: 1 = masculino, 0 = femenino.
// Verificado el 02/12/2026 contra las tablas oficiales de z-score (intergrowth21.com,
// grow_verypreterm-zs-*): ver src/clinical-engine/growth.test.ts.
// Las tablas oficiales advierten: «Centiles below 28 weeks should be interpreted with caution».

export type GrowthMetric = "weight" | "length" | "hc";

export const IG_VERY_PRETERM = {
  minDays: 24 * 7,
  maxDays: 32 * 7 + 6,
  /** Peso en kg: ln(peso) ~ N(mu, sigma). */
  weight: { intercept: -7.00303, sqrtGa: 1.325911, ga: 0, male: 0.0571937, variance: 0.0373218, log: true },
  /** Talla en cm. */
  length: { intercept: 1.307633, sqrtGa: 0, ga: 1.270022, male: 0.4263885, variance: 6.757543, log: false },
  /** Perímetro cefálico en cm. */
  hc: { intercept: 0.7866522, sqrtGa: 0, ga: 0.887638, male: 0.2513385, variance: 2.433481, log: false },
} as const;
