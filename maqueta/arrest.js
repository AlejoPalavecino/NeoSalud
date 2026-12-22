// Hoja de paro (docs/14 PED-33). Fórmulas del listado del servicio del 17/12/2026, que transcribe la
// primera hoja de su Excel y actualiza los cortes del tubo. Puro: sin pantalla ni estado.
// Los resultados NO se redondean acá; el redondeo es solo de la vista (fmtAmount).
(function (global) {
  const REVISION = "2026-12-17";
  const VALID_DAYS = 7;            // «Fecha de actualización» del Excel = impresión + 7 días
  const INFUSION_VOLUME = 24;      // mL
  // Fuera de este rango el peso se toma como error de carga (p. ej. kilos en lugar de gramos).
  const MIN_G = 300;
  const MAX_G = 10000;

  // Volumen (mL) = dosis por kg × peso ÷ concentración ya diluida.
  const BOLUSES = [
    { id: "adreEv", group: "reanimacion", name: "Adrenalina EV", presentation: "1:1000 (1 mg/mL)", route: "EV", doseText: "0,02 mg/kg (repetible cada 3-5 min)", prep: "1 mL + 9 mL SF = 0,1 mg/mL", dose: 0.02, conc: 0.1 },
    { id: "adreEt", group: "reanimacion", name: "Adrenalina ET", presentation: "1:1000 (1 mg/mL)", route: "ET", doseText: "0,1 mg/kg", prep: "1 mL + 9 mL SF = 0,1 mg/mL", dose: 0.1, conc: 0.1 },
    { id: "naloxona", group: "reanimacion", name: "Naloxona", presentation: "0,4 mg/mL", route: "EV / IM", doseText: "0,1 mg/kg", prep: "Sin diluir = 0,4 mg/mL", dose: 0.1, conc: 0.4 },
    // El servicio usa el factor fijo 0,033 (0,1 ÷ 3 = 0,0333…). Se respeta el listado.
    { id: "adenosina", group: "reanimacion", name: "Adenosina", presentation: "6 mg/2 mL", route: "EV", doseText: "0,1 mg/kg", prep: "Sin diluir = 3 mg/mL", mlPerKg: 0.033 },
    { id: "glucosa", group: "reanimacion", name: "Suero glucosado 10 %", presentation: "100 mL", route: "EV", doseText: "200 mg/kg de glucosa (lento)", prep: "Sin diluir = 100 mg/mL", dose: 200, conc: 100 },
    { id: "fisiologico", group: "reanimacion", name: "Suero fisiológico", presentation: "100 mL", route: "EV", doseText: "10 mL/kg (en 10 min)", prep: "Expansor", mlPerKg: 10 },
    { id: "morfina", group: "intubacion", name: "Morfina", presentation: "10 mg/mL", route: "EV / IM / SC", doseText: "0,1 mg/kg (lento, 5 min)", prep: "1 mL + 9 mL SF = 1 mg/mL", dose: 0.1, conc: 1 },
    { id: "fentanilo", group: "intubacion", name: "Fentanilo", presentation: "0,1 mg/2 mL", route: "EV", doseText: "2 µg/kg (lento)", prep: "2 mL + 8 mL SF = 10 µg/mL", dose: 2, conc: 10 },
    { id: "midazolam", group: "intubacion", name: "Midazolam", presentation: "5 mg/mL", route: "EV / IM / rectal / nasal", doseText: "0,1 mg/kg (lento)", prep: "1 mL + 4 mL SF = 1 mg/mL", dose: 0.1, conc: 1 },
    // En el Excel la celda copia la de midazolam; acá sale de su propia dosis (mismo resultado).
    { id: "vecuronio", group: "intubacion", name: "Vecuronio", presentation: "10 mg/2,5 mL", route: "EV", doseText: "0,1 mg/kg", prep: "Diluir a 10 mL SF = 1 mg/mL", dose: 0.1, conc: 1 },
    { id: "rocuronio", group: "intubacion", name: "Rocuronio", presentation: "50 mg/5 mL", route: "EV", doseText: "0,1 mg/kg", prep: "1 mL + 9 mL SF = 1 mg/mL", dose: 0.1, conc: 1 },
    { id: "atropina", group: "intubacion", name: "Atropina", presentation: "1 mg/1 mL", route: "EV", doseText: "0,02 mg/kg (repetible cada 10-15 min)", prep: "1 mL + 9 mL SF = 0,1 mg/mL", dose: 0.02, conc: 0.1 }
  ];

  // rate = dosis que pasa a 1 mL/h. perUnit lleva rate × peso × min a la unidad de la cantidad
  // (1000 = µg → mg). ampoule = concentración de la ampolla, en la unidad de la cantidad por mL.
  const INFUSIONS = [
    { id: "vasopresina", name: "Vasopresina", presentation: "20 UI/mL", range: "0,0002 - 0,0012", rate: 0.0012, rateUnit: "UI/kg/min", unit: "UI", perUnit: 1, ampoule: 20 },
    { id: "dobutamina", name: "Dobutamina", presentation: "50 mg/mL", range: "1 - 14", rate: 20, rateUnit: "µg/kg/min", unit: "mg", perUnit: 1000, ampoule: 50,
      warn: "A 1 mL/h pasan 20 µg/kg/min, por encima del rango de la fila (1-14). Verificar la ampolla: el vademécum del hospital figura con 250 mg/20 mL (12,5 mg/mL), no con 50 mg/mL." },
    { id: "adrenalina", name: "Adrenalina", presentation: "4 mg/4 mL", range: "0,01 - 0,1", rate: 0.1, rateUnit: "µg/kg/min", unit: "mg", perUnit: 1000, ampoule: 1 },
    { id: "noradrenalina", name: "Noradrenalina", presentation: "1 mg/mL", range: "0,01 - 0,1", rate: 0.1, rateUnit: "µg/kg/min", unit: "mg", perUnit: 1000, ampoule: 1 },
    { id: "prostaglandina", name: "Prostaglandina", presentation: "500 µg/mL", range: "0,005 - 0,1", rate: 0.01, rateUnit: "µg/kg/min", unit: "µg", perUnit: 1, ampoule: 500 },
    { id: "milrinona", name: "Milrinona", presentation: "10 mg/10 mL", range: "0,3 - 1", rate: 1, rateUnit: "µg/kg/min", unit: "mg", perUnit: 1000, ampoule: 1 }
  ];

  const usableWeight = (g) => typeof g === "number" && Number.isFinite(g) && g >= MIN_G && g <= MAX_G;

  // Los cortes se comparan en gramos: 1.200 g → 2,5 mm y 2.200 g → 3,0 mm.
  function tubeDiameter(g) {
    return g <= 1200 ? 2.5 : g <= 2200 ? 3 : 3.5;
  }

  // Sin un peso utilizable devuelve null: nunca se calcula con 0 ni con un valor supuesto.
  function arrestSheet(weightG) {
    if (!usableWeight(weightG)) return null;
    const kg = weightG / 1000;
    return {
      weightG,
      kg,
      boluses: BOLUSES.map((b) => Object.assign({}, b, { ml: b.mlPerKg !== undefined ? b.mlPerKg * kg : (b.dose * kg) / b.conc })),
      infusions: INFUSIONS.map((i) => {
        const amount = (i.rate * kg * 60 * INFUSION_VOLUME) / i.perUnit;
        return Object.assign({}, i, { amount, ml: amount / i.ampoule, volume: INFUSION_VOLUME });
      }),
      tube: { diameterMm: tubeDiameter(weightG), depthCm: kg + 6 },
      catheters: { arterialCm: 3 * kg + 9, venousCm: 1.5 * kg + 5.5 },
      cardioversion: { firstJ: kg, nextJ: 2 * kg },
      surfactant: { firstMl: 2.5 * kg, nextMl: 1.25 * kg }
    };
  }

  // Pesos ya registrados, el más reciente primero. No se carga un peso aparte (dato único).
  function weightOptions(p, asOf) {
    const num = (v) => (v === null || v === undefined || String(v).trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));
    const out = [];
    const controls = (p.hosp || {}).growthControls || {};
    Object.keys(controls).forEach((id) => {
      const c = controls[id] || {};
      const g = num(c.weight);
      if (g !== null && c.date && c.date <= asOf) out.push({ id: `control-${id}`, grams: g, date: c.date, source: "Nutrición y crecimiento" });
    });
    // Controles con fecha libre (docs/14 PED-36).
    ((p.hosp || {}).weightControls || []).forEach((c) => {
      const g = num(c.weight);
      if (g !== null && c.date && c.date <= asOf) out.push({ id: `libre-${c.id}`, grams: g, date: c.date, source: "Nutrición y crecimiento" });
    });
    out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const birth = num(p.birthWeight);
    if (birth !== null) out.push({ id: "nacimiento", grams: birth, date: p.birthDate || "", source: "Peso al nacer" });
    return out;
  }

  // Días entre el peso y la fecha de la hoja; null si el peso no tiene fecha.
  function weightAgeDays(date, asOf) {
    if (!date) return null;
    return Math.round((Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86400000);
  }

  // Dos decimales (tres por debajo de 0,1), con coma. Más detalle que el Excel, que muestra uno.
  function fmtAmount(v) {
    const d = Math.abs(v) < 0.1 ? 3 : 2;
    return v.toFixed(d).replace(/\.?0+$/, "").replace(".", ",");
  }

  global.NEOSALUD_ARREST = { REVISION, VALID_DAYS, INFUSION_VOLUME, usableWeight, arrestSheet, weightOptions, weightAgeDays, fmtAmount };
})(window);
