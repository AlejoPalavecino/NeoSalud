(function (global) {
  const REF_DATE = "2026-11-22";

  // «Hoy» de la maqueta (docs/13 PED-32). Los datos demo están armados al REF_DATE; un paciente
  // cargado con ingreso (o nacimiento) posterior usa la fecha real del equipo, para que el corte,
  // los días de vida y los cambios de nivel no queden antes de su ingreso. Nunca antes del ingreso.
  function localIsoToday() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  // Fecha máxima para cargar algo nuevo (nacimientos, ingresos): la real, nunca antes del REF_DATE.
  function latestToday(now) {
    const real = now || localIsoToday();
    return real > REF_DATE ? real : REF_DATE;
  }
  function todayFor(p, now) {
    const start = String((p && (p.admitDate || p.birthDate)) || "").slice(0, 10);
    if (!start || start <= REF_DATE) return REF_DATE;
    const real = latestToday(now);
    return real > start ? real : start;
  }

  // Parámetros institucionales que usan las calculadoras. La incidencia local de sepsis
  // precoz (por 1.000 nacidos vivos) es un dato del hospital: se configura en Administración.
  const institution = { eosIncidence: 0.5, kaiserVersion: "2024" };
  function setInstitution(params) {
    Object.assign(institution, params || {});
  }

  // Un valor vacío es «sin dato», nunca 0. Number("") devolvería 0 y haría pasar
  // a un paciente sin EG como prematuro extremo.
  function num(v) {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  // Formato argentino para mostrar: 2026-07-28 → 28/07/2026 (conserva la hora si viene).
  function fmtDate(v) {
    if (!v) return "";
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})(.*)$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}${m[4]}` : String(v);
  }

  function fmtGa(weeks, days, missing) {
    const w = num(weeks);
    if (w === null) return missing === undefined ? "Sin responder" : missing;
    const d = num(days);
    return d === null ? `${w}` : `${w}+${d}`;
  }

  // EG corregida (docs/13 PED-31): EG al nacer + días de vida a la fecha. Sin EG o sin fecha de
  // nacimiento no se calcula. Si la EG no tiene días cargados se cuenta desde +0 y se marca
  // «approx», para no mostrar como exacto algo que puede correrse hasta 6 días.
  function correctedGa(p, onIso) {
    const w = num(p && p.gaWeeks);
    if (w === null || !p.birthDate) return null;
    const d = num(p.gaDays);
    const end = onIso || (p.dischargeDate || todayFor(p));
    const dol = Math.round((Date.parse(end + "T00:00:00Z") - Date.parse(String(p.birthDate).slice(0, 10) + "T00:00:00Z")) / 86400000);
    if (!Number.isFinite(dol) || dol < 0) return null;
    const total = w * 7 + (d === null ? 0 : d) + dol;
    return { weeks: Math.floor(total / 7), days: total % 7, approx: d === null, dayOfLife: dol };
  }
  function fmtCorrectedGa(c) {
    return c ? `${c.approx ? "≈ " : ""}${c.weeks}+${c.days}` : null;
  }

  function fmtWeight(g, missing) {
    const w = num(g);
    if (w === null) return missing === undefined ? "Sin responder" : missing;
    return `${w.toLocaleString("es-AR")} g`;
  }

  // ---------------------------------------------------------------------------
  // Tamaño al nacer: Fenton 2025 e Intergrowth-21st (peso, talla y perímetro cefálico).
  // ⚠️ MAQUETA: medias y DE aproximadas por semana (varón); la mujer se ajusta con un factor.
  // Producción: coeficientes oficiales (LMS / tablas de centilos) de cada referencia y casos de
  // prueba contra sus calculadoras.
  // [media, DE] por semana cumplida; se interpola por días.
  const GROWTH_REF = {
    fenton: {
      label: "Fenton 2025", range: [22, 42],
      weight: { 22: [480, 70], 23: [560, 82], 24: [650, 95], 25: [750, 110], 26: [865, 130], 27: [1000, 150],
        28: [1145, 175], 29: [1310, 195], 30: [1490, 220], 31: [1685, 245], 32: [1890, 270], 33: [2110, 295],
        34: [2340, 320], 35: [2580, 345], 36: [2820, 365], 37: [3050, 385], 38: [3260, 405], 39: [3440, 420],
        40: [3580, 435], 41: [3680, 445], 42: [3740, 450] },
      length: { 22: [28.0, 1.6], 23: [29.5, 1.7], 24: [31.0, 1.8], 25: [32.5, 1.8], 26: [34.0, 1.9], 27: [35.5, 1.9],
        28: [37.0, 2.0], 29: [38.5, 2.0], 30: [40.0, 2.0], 31: [41.3, 2.0], 32: [42.6, 2.0], 33: [43.9, 2.0],
        34: [45.1, 2.0], 35: [46.3, 2.0], 36: [47.4, 1.9], 37: [48.4, 1.9], 38: [49.3, 1.9], 39: [50.1, 1.9],
        40: [50.8, 1.9], 41: [51.4, 1.9], 42: [51.9, 1.9] },
      hc: { 22: [20.0, 1.1], 23: [21.0, 1.1], 24: [22.0, 1.2], 25: [23.0, 1.2], 26: [24.0, 1.3], 27: [25.0, 1.3],
        28: [26.0, 1.4], 29: [27.0, 1.4], 30: [28.0, 1.4], 31: [29.0, 1.4], 32: [29.9, 1.4], 33: [30.8, 1.4],
        34: [31.6, 1.3], 35: [32.3, 1.3], 36: [33.0, 1.3], 37: [33.6, 1.3], 38: [34.1, 1.3], 39: [34.5, 1.3],
        40: [34.9, 1.3], 41: [35.2, 1.3], 42: [35.5, 1.3] },
      female: { weight: [0.965, 0.97], length: [-0.6, 1], hc: [-0.5, 1] }
    },
    intergrowth: {
      label: "Intergrowth-21st", range: [24, 42],
      weight: { 24: [690, 100], 25: [790, 115], 26: [900, 130], 27: [1020, 150], 28: [1150, 170], 29: [1300, 190],
        30: [1460, 215], 31: [1640, 240], 32: [1830, 265], 33: [2030, 290], 34: [2260, 315], 35: [2490, 340],
        36: [2720, 360], 37: [2940, 380], 38: [3140, 400], 39: [3290, 410], 40: [3410, 420], 41: [3500, 430], 42: [3570, 440] },
      length: { 24: [31.2, 1.8], 25: [32.7, 1.8], 26: [34.2, 1.9], 27: [35.6, 1.9], 28: [37.0, 2.0], 29: [38.4, 2.0],
        30: [39.8, 2.0], 31: [41.0, 2.0], 32: [42.3, 2.0], 33: [43.5, 2.0], 34: [44.6, 2.0], 35: [45.7, 2.0],
        36: [46.7, 1.9], 37: [47.6, 1.9], 38: [48.5, 1.9], 39: [49.3, 1.9], 40: [49.9, 1.9], 41: [50.4, 1.9], 42: [50.9, 1.9] },
      hc: { 24: [22.0, 1.2], 25: [23.0, 1.2], 26: [24.0, 1.3], 27: [25.0, 1.3], 28: [26.0, 1.4], 29: [27.0, 1.4],
        30: [27.9, 1.4], 31: [28.9, 1.4], 32: [29.7, 1.4], 33: [30.5, 1.4], 34: [31.3, 1.3], 35: [32.0, 1.3],
        36: [32.7, 1.3], 37: [33.3, 1.3], 38: [33.8, 1.3], 39: [34.2, 1.2], 40: [34.5, 1.2], 41: [34.8, 1.2], 42: [35.0, 1.2] },
      female: { weight: [0.965, 0.97], length: [-0.7, 1], hc: [-0.6, 1] }
    }
  };

  function erf(x) {
    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
    const t = 1 / (1 + p * x);
    const y = 1 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-x * x);
    return sign * y;
  }

  function zToPercentile(z) {
    const p = 0.5 * (1 + erf(z / Math.SQRT2)) * 100;
    return Math.max(0.1, Math.min(99.9, p));
  }

  // Media y DE de una medida a una edad (en semanas, con decimales), ajustadas por sexo.
  function growthMoments(refKey, metric, ga, sex) {
    const ref = GROWTH_REF[refKey];
    const table = ref[metric];
    const baseW = Math.max(ref.range[0], Math.min(ref.range[1], Math.floor(ga)));
    const nextW = Math.min(ref.range[1], baseW + 1);
    const frac = nextW === baseW ? 0 : Math.max(0, Math.min(1, ga - baseW));
    let mean = table[baseW][0] + (table[nextW][0] - table[baseW][0]) * frac;
    let sd = table[baseW][1] + (table[nextW][1] - table[baseW][1]) * frac;
    if (sex === "F") {
      const [adj, sdAdj] = ref.female[metric];
      if (metric === "weight") { mean *= adj; sd *= sdAdj; } else { mean += adj; sd *= sdAdj; }
    }
    return { mean, sd };
  }

  // Z-score y percentil de una medida (weight | length | hc) contra una referencia (fenton | intergrowth).
  function calcGrowth(refKey, metric, gaWeeks, gaDays, sex, value) {
    const ref = GROWTH_REF[refKey];
    const w = num(gaWeeks);
    const d = num(gaDays) || 0;
    const v = num(value);
    if (w === null || v === null) return { ready: false, reason: "sin dato" };
    if (sex !== "F" && sex !== "M") return { ready: false, reason: "requiere sexo F o M" };
    const ga = w + d / 7;
    if (ga < ref.range[0] || ga >= ref.range[1] + 1) return { ready: false, reason: "fuera de rango de la referencia" };
    const { mean, sd } = growthMoments(refKey, metric, ga, sex);
    const z = (v - mean) / sd;
    return { ready: true, zScore: Number(z.toFixed(2)), percentile: Number(zToPercentile(z).toFixed(1)) };
  }

  function sizeClass(pct) {
    if (pct < 10) return "PEG (Pequeño para EG)";
    if (pct > 90) return "GEG (Grande para EG)";
    return "AEG (Adecuado para EG)";
  }

  // Peso, talla y PC en las dos referencias + clasificación por peso en cada una.
  function calcBirthSize(p) {
    const out = { refs: {} };
    for (const refKey of ["fenton", "intergrowth"]) {
      const r = { label: GROWTH_REF[refKey].label };
      r.weight = calcGrowth(refKey, "weight", p.gaWeeks, p.gaDays, p.sex, p.birthWeight);
      r.length = calcGrowth(refKey, "length", p.gaWeeks, p.gaDays, p.sex, p.birthLength);
      r.hc = calcGrowth(refKey, "hc", p.gaWeeks, p.gaDays, p.sex, p.birthHc);
      r.classification = r.weight.ready ? sizeClass(r.weight.percentile) : null;
      out.refs[refKey] = r;
    }
    const cf = out.refs.fenton.classification;
    const ci = out.refs.intergrowth.classification;
    out.discordant = !!(cf && ci && cf !== ci);
    return out;
  }

  // Compatibilidad: Fenton por peso (lo usan Estadísticas y Exportar).
  function calcFenton2025(gaWeeks, gaDays, sex, weightG) {
    const g = calcGrowth("fenton", "weight", gaWeeks, gaDays, sex, weightG);
    if (!g.ready) {
      return { ready: false, zScore: null, percentile: null,
        classification: g.reason === "requiere sexo F o M" ? "Requiere sexo femenino o masculino" : "Sin datos suficientes (EG y peso)" };
    }
    return { ready: true, zScore: g.zScore, percentile: g.percentile, classification: sizeClass(g.percentile) };
  }

  // ---------------------------------------------------------------------------
  // Scores del prematuro: cada uno con su propio criterio de aplicación (respuesta del médico,
  // 01/12/2026, docs/09 §12 pregunta 2).
  //   CRIB II            · EG 22 a 32 semanas (la tabla no cubre ≥ 33 sem, aunque pese < 1.500 g).
  //   Neocosur mortalidad · peso al nacer 500 a 1.500 g (la EG entra en el cálculo).
  //   Neocosur HIC grave  · peso al nacer 500 a 1.249 g (cohorte del estudio original).
  const SCORE_RULES = {
    crib2: { text: "EG de 22 a 32 semanas" },
    neoMort: { text: "peso al nacer de 500 a 1.500 g", min: 500, max: 1500 },
    neoHic: { text: "peso al nacer de 500 a 1.249 g", min: 500, max: 1249 }
  };
  function crib2Applies(gaWeeks) {
    const ga = num(gaWeeks);
    return ga !== null && ga >= 22 && ga <= 32;
  }
  // Compatibilidad: «algún score del prematuro aplica».
  function pretermScoresApply(gaWeeks, weightG) {
    const wt = num(weightG);
    return crib2Applies(gaWeeks) || (wt !== null && wt >= 500 && wt <= 1500);
  }

  // CRIB II. ⚠️ MAQUETA: puntaje aditivo aproximado; en producción se usa la tabla publicada
  // (Parry 2003: matriz peso × EG por sexo, temperatura y exceso de base) con casos de prueba.
  function calcCrib2(gaWeeks, weightG, sex, tempC, baseExcess) {
    const ga = num(gaWeeks);
    const wt = num(weightG);
    if (!crib2Applies(gaWeeks)) return { applicable: false };
    const t = num(tempC);
    const be = num(baseExcess);
    const missing = [];
    if (ga === null) missing.push("edad gestacional");
    if (wt === null) missing.push("peso al nacer");
    if (sex !== "F" && sex !== "M") missing.push("sexo");
    if (t === null) missing.push("temperatura de ingreso");
    if (be === null) missing.push("exceso de base (Gases en sangre)");
    if (missing.length) return { applicable: true, ready: false, missing };

    let score = 0;
    if (ga <= 24) score += 7;
    else if (ga <= 26) score += 5;
    else if (ga <= 28) score += 3;
    else if (ga <= 30) score += 2;
    else score += 1;

    if (wt < 750) score += 4;
    else if (wt < 1000) score += 3;
    else if (wt < 1250) score += 2;
    else if (wt <= 1500) score += 1;

    if (sex === "M") score += 1;

    if (t < 35.5 || t > 38.0) score += 3;
    else if (t < 36.5 || t > 37.5) score += 1;

    if (be <= -10) score += 4;
    else if (be <= -6) score += 2;
    else if (be <= -3) score += 1;

    let level = "Riesgo bajo-moderado";
    if (score >= 12) level = "Riesgo elevado";
    else if (score >= 8) level = "Riesgo intermedio";
    return { applicable: true, ready: true, score, level };
  }

  // Scores Neocosur (mortalidad y HIC grave). El modelo de cálculo no está publicado para
  // reproducirlo: el sistema reúne los datos que pide cada predictor, tomados de la ficha, y abre la
  // página oficial para calcularlo. Opciones relevadas de neocosur.org el 01/12/2026.
  const NEOCOSUR = {
    mort: { title: "Neocosur · riesgo de muerte", url: "https://neocosur.org/predictor-muerte", rule: SCORE_RULES.neoMort,
      ref: "Marshall G, et al. J Perinatol 2005" },
    hic: { title: "Neocosur · riesgo de HIC grave (III–IV)", url: "https://neocosur.org/predictor-hic", rule: SCORE_RULES.neoHic,
      ref: "Luque MJ, et al. J Perinatol 2014;34(1):43-8" }
  };

  function hospRef(p) { return p.hosp || {}; }

  // Variables comunes y propias de cada predictor. Cada una dice de dónde sale.
  function neocosurInputs(p, kind) {
    const a = p.admission || {};
    const h = hospRef(p);
    const sex = p.sex === "M" ? "Hombre" : p.sex === "F" ? "Mujer" : "";
    const ster = a.antenatalSteroids;
    const val = (v) => (v === "" || v === undefined || v === null ? "" : String(v));
    const rows = [];
    const add = (label, value, from) => rows.push({ label, value: val(value), from });
    add("Peso al nacer (g)", p.birthWeight, "Antropometría");
    add("Edad gestacional (semanas)", p.gaWeeks, "Antropometría");
    add("Apgar 1 minuto", a.apgar1, "Recepción");
    if (kind === "mort") {
      add("Malformaciones congénitas con riesgo vital", a.lifeThreateningMalformation === "Sí" ? "Si" : a.lifeThreateningMalformation === "No" ? "No" : "", "Recepción");
      const map = { "Completo (2 dosis betametasona)": "Completo", "Completo + refuerzo": "Más de uno", "Incompleto (1 dosis)": "Incompleto", "No": "Ninguno", "No aplica": "Ninguno" };
      add("Uso de corticoides prenatal", map[ster] || "", "Embarazo");
      add("Sexo del recién nacido", sex, "Antropometría");
    } else {
      add("Género", sex, "Antropometría");
      const st2 = !ster ? "" : (ster === "No" || ster === "No aplica") ? "No" : "Al menos 1 dosis";
      add("Esteroides prenatales", st2, "Embarazo");
      const dt = a.deliveryType || "";
      add("Cesárea", dt ? (/Cesárea/.test(dt) ? "Si" : "No") : "", "Parto");
      // SDR: respuesta de Hospitalización o, si todavía no se respondió, el diagnóstico P22.0 del ingreso.
      const sdr = h.sdr === "Sí" ? "Si" : h.sdr === "No" ? "No" : (a.diagnoses || []).includes("P22.0") ? "Si" : "";
      add("Síndrome de dificultad respiratoria", sdr, h.sdr ? "Hospitalización · Respiratorio" : "Diagnósticos de ingreso");
      // Ventilación mecánica: cronología respiratoria (VMC / VAFO) o TET en la recepción.
      const vm = (h.respEvents || []).some((e) => e.modality === "VMC" || e.modality === "VAFO") || a.intubation === "Sí";
      const vmKnown = (h.respEvents || []).length || a.resuscitation;
      add("Ventilación mecánica", vm ? "Si" : vmKnown ? "No" : "", "Cronología respiratoria / recepción");
    }
    return rows;
  }

  function calcNeocosur(p, kind) {
    if (!kind) {
      // Compatibilidad: ¿aplica alguno de los dos?
      const m = calcNeocosur(p, "mort");
      const h = calcNeocosur(p, "hic");
      return { applicable: m.applicable || h.applicable, mort: m, hic: h };
    }
    const cfg = NEOCOSUR[kind];
    const wt = num(p.birthWeight);
    if (wt === null || wt < cfg.rule.min || wt > cfg.rule.max) return { applicable: false };
    const inputs = neocosurInputs(p, kind);
    const missing = inputs.filter((r) => r.value === "").map((r) => r.label);
    return { applicable: true, kind, title: cfg.title, url: cfg.url, ref: cfg.ref, rule: cfg.rule.text, inputs, missing,
      result: (p.admission || {})[kind === "mort" ? "neocosurMort" : "neocosurHic"] || "" };
  }

  // Trastornos hipertensivos del embarazo: agrupa SHIE (con su tipo) y HTA crónica en un solo dato
  // para estadística y exportación (pedido del médico, 01/12/2026).
  function hypertensiveDisorders(p) {
    const a = p.admission || {};
    const path = Array.isArray(a.obPath) ? a.obPath : [];
    if (!path.length) return { value: "", items: [] };
    const items = [];
    if (path.includes("SHIE")) items.push(a.hypertension ? `SHIE: ${a.hypertension}` : "SHIE (tipo sin responder)");
    if (path.includes("HTA crónica")) items.push("HTA crónica");
    return { value: items.length ? "Sí" : "No", items };
  }

  // ---------------------------------------------------------------------------
  // Calculadora Kaiser de sepsis precoz (≥ 35 semanas).
  // Modelo logístico publicado (Puopolo 2011 / Kuzniewicz 2017) y su actualización 2024. Los
  // coeficientes se verificaron el 28/11/2026 contra neonatalsepsiscalculator.kaiserpermanente.org
  // con 40 casos (diferencia máxima 0,02 por 1.000). Casos en maqueta/tests/kaiser-casos.json;
  // se corren con «node maqueta/tests/verificar-calculadoras.js».
  //   logit = intercepto(incidencia) + c + temperatura + EG + EG² + (horas RPM + 0,05)^0,2 + EGB + ATB
  //   riesgo posterior = odds × razón de verosimilitud del examen clínico.
  const KAISER_MODELS = {
    "2024": {
      label: "Actualización 2024 (tamizaje universal de EGB)",
      intercepts: { 0.05: 55.6, 0.1: 56.3, 0.2: 57.0, 0.27: 57.3, 0.3: 57.4, 0.4: 57.7, 0.5: 57.9, 0.6: 58.1, 0.7: 58.2,
        0.8: 58.4, 0.9: 58.5, 1: 58.6, 2: 59.3, 4: 60.0, 5: 60.2 },
      constant: 27.25767, tempC: 1.53308, ga: -7.72135, ga2: 0.09841, rom: 0.86773,
      gbs: { Negativo: 0, Positivo: 1.0225, Desconocido: 1.13695 },
      abx: { "Amplio espectro > 4 h": -2.34023, "Amplio espectro 2–3,9 h": -2.13143, "Específico EGB > 2 h": -2.13143, "Sin ATB o < 2 h": 0 },
      lr: { "Buen aspecto": 0.36, "Equívoco": 3.65, "Enfermedad clínica": 14.5 }
    },
    "2017": {
      label: "Original 2017 (sin tamizaje universal de EGB)",
      intercepts: { 0.1: 38.952265, 0.2: 39.646367, 0.3: 40.0528, 0.4: 40.3415, 0.5: 40.5656, 0.6: 40.7489, 0.7: 40.903919,
        0.8: 41.0384, 0.9: 41.1571, 1: 41.263432, 2: 41.965852, 4: 42.676976 },
      constant: 0, tempF: 0.868, ga: -6.9325, ga2: 0.0877, rom: 1.2256,
      gbs: { Negativo: 0, Positivo: 0.5771, Desconocido: 0.0427 },
      abx: { "Amplio espectro > 4 h": -1.1861, "Amplio espectro 2–3,9 h": -1.0488, "Específico EGB > 2 h": -1.0488, "Sin ATB o < 2 h": 0 },
      lr: { "Buen aspecto": 0.41, "Equívoco": 5.0, "Enfermedad clínica": 21.2 }
    }
  };

  // La calculadora oficial solo acepta incidencias de su lista: se usa la más cercana.
  function kaiserIncidence(model, wanted) {
    const keys = Object.keys(model.intercepts).map(Number);
    const w = num(wanted) || 0.5;
    return keys.reduce((best, k) => (Math.abs(k - w) < Math.abs(best - w) ? k : best), keys[0]);
  }

  // Recomendación oficial según el riesgo posterior (por 1.000) y el examen.
  function kaiserRecommendation(posterior, riskBirth, exam) {
    if (exam === "Enfermedad clínica") {
      return { action: posterior < 1 ? "Considerar antibióticos empíricos" : "Antibióticos empíricos", vitals: "Controles en UCIN", severity: "danger" };
    }
    if (posterior >= 3) return { action: "Antibióticos empíricos", vitals: "Controles en UCIN", severity: "danger" };
    if (posterior >= 1) return { action: "Hemocultivo", vitals: "Signos vitales cada 4 h por 24 h", severity: "warn" };
    return { action: "Sin cultivo ni antibióticos", vitals: riskBirth >= 1 ? "Signos vitales cada 4 h por 24 h" : "Controles de rutina", severity: "ok" };
  }

  function calcKaiser(opts) {
    const ga = num(opts.gaWeeks);
    if (ga === null || ga < 35) return { applicable: false };
    const model = KAISER_MODELS[opts.version] || KAISER_MODELS["2024"];
    const temp = num(opts.maxTempC);
    const rom = num(opts.romHours);
    const missing = [];
    if (temp === null) missing.push("temperatura materna máxima");
    if (rom === null) missing.push("horas de bolsa rota");
    if (!(opts.gbs in model.gbs)) missing.push("estado de estreptococo grupo B");
    if (!(opts.maternalAbx in model.abx)) missing.push("antibióticos intraparto (categoría Kaiser)");
    if (missing.length) return { applicable: true, ready: false, missing };

    const incidence = kaiserIncidence(model, opts.incidence);
    const gaDec = ga + (num(opts.gaDays) || 0) / 7;
    const tempTerm = model.tempC ? model.tempC * temp : model.tempF * (temp * 9 / 5 + 32);
    const logit = model.intercepts[incidence] + model.constant + tempTerm + model.ga * gaDec + model.ga2 * gaDec * gaDec
      + model.rom * Math.pow(rom + 0.05, 0.2) + model.gbs[opts.gbs] + model.abx[opts.maternalAbx];
    const odds = Math.exp(logit);
    const per1000 = (o) => Number((1000 * o / (1 + o)).toFixed(2));
    const riskBirth = per1000(odds);
    const byExam = {};
    for (const exam of Object.keys(model.lr)) {
      const posterior = per1000(odds * model.lr[exam]);
      byExam[exam] = Object.assign({ posterior }, kaiserRecommendation(posterior, riskBirth, exam));
    }
    const exam = opts.examStatus || "";
    const sel = byExam[exam] || null;
    return {
      applicable: true, ready: true, version: opts.version in KAISER_MODELS ? opts.version : "2024", versionLabel: model.label,
      incidence, riskBirth, byExam, examStatus: exam,
      posterior: sel ? sel.posterior : null,
      recommendation: sel ? `${sel.action}. ${sel.vitals}.` : "Elegí el estado clínico del RN para ver la recomendación.",
      severity: sel ? sel.severity : "ok",
      inputs: { gaWeeks: ga, gaDays: num(opts.gaDays) || 0, maxTempC: temp, romHours: rom, gbs: opts.gbs, maternalAbx: opts.maternalAbx }
    };
  }

  // Compatibilidad con la firma anterior.
  function calcKaiser2024(gaWeeks, gaDays, maxTempC, romHours, gbs, maternalAbx, examStatus) {
    return calcKaiser({ version: "2024", incidence: institution.eosIncidence, gaWeeks, gaDays, maxTempC, romHours, gbs, maternalAbx, examStatus });
  }

  function diffDays(startIso, endIso) {
    if (!startIso) return 0;
    const a = Date.parse(startIso + "T00:00:00Z");
    const b = Date.parse((endIso || REF_DATE) + "T00:00:00Z");
    return Math.max(0, Math.round((b - a) / 86400000));
  }

  function getPatientStayDays(p) {
    return diffDays(p.admitDate || p.birthDate, p.dischargeDate || todayFor(p));
  }

  function deriveRespiratory(p) {
    const events = [...(p.hosp.respEvents || [])].sort((a, b) => a.day - b.day);
    const stay = Math.max(getPatientStayDays(p), events.length ? events[events.length - 1].day + 1 : 0);
    const complete = p.hosp.respCoverage === "completa";

    const totals = { o2: 0, cpap: 0, cn: 0, cnaf: 0, vni: 0, vmc: 0, vafo: 0, ino: 0 };
    let maxFio224 = null;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const nextDay = i + 1 < events.length ? events[i + 1].day : stay;
      const dur = Math.max(0, nextDay - ev.day);
      if (ev.day === 0 && ev.fio2) {
        maxFio224 = maxFio224 === null ? Number(ev.fio2) : Math.max(maxFio224, Number(ev.fio2));
      }
      if (ev.modality !== "AA") totals.o2 += dur;
      if (ev.modality === "CPAP") totals.cpap += dur;
      if (ev.modality === "CN") totals.cn += dur;
      if (ev.modality === "CNAF") totals.cnaf += dur;
      if (ev.modality === "NIPPV" || ev.modality === "BiPAP") totals.vni += dur;
      if (ev.modality === "VMC") totals.vmc += dur;
      if (ev.modality === "VAFO") totals.vafo += dur;
      // iNO: terapia asociada a VMC o VAFO; cuenta los días del tramo en que se indicó.
      if ((ev.modality === "VMC" || ev.modality === "VAFO") && ev.ino === "Sí") totals.ino += dur;
    }

    function modalityAtDay(targetDay) {
      let cur = null;
      for (const ev of events) {
        if (ev.day <= targetDay) cur = ev;
      }
      return cur;
    }

    const ga = num(p.gaWeeks);
    const inRiskDbp = ga !== null && ga < 32;
    const day36w = ga === null ? 0 : Math.max(0, (36 - ga) * 7 - (num(p.gaDays) || 0));

    let o2Day28 = "Desconocido (cronología incompleta)";
    let o2At36w = "No aplica";
    let vmiAt36w = "No aplica";
    let jensen = "No aplica";
    let bancalari = "No aplica";
    let hasDbp = null; // true / false / null (missing) / "na"

    if (ga === null) {
      hasDbp = null;
      o2Day28 = "Sin EG registrada";
      o2At36w = "Sin EG registrada";
      vmiAt36w = "Sin EG registrada";
      jensen = "No evaluable: falta la edad gestacional";
      bancalari = "No evaluable: falta la edad gestacional";
    } else if (!inRiskDbp) {
      hasDbp = "na";
      o2Day28 = complete ? (stay >= 28 && modalityAtDay(28)?.modality !== "AA" ? "Sí" : "No") : "Incompleta";
    } else if (!complete) {
      hasDbp = null;
      o2Day28 = "Sin confirmar (cronología incompleta)";
      o2At36w = "Sin confirmar";
      vmiAt36w = "Sin confirmar";
      jensen = "Pendiente de cierre de cronología";
      bancalari = "Pendiente de cierre de cronología";
    } else if (p.status === "fallecido" && stay < 28) {
      hasDbp = "na";
      o2Day28 = "Fallecido antes del día 28";
      o2At36w = "No aplica";
      vmiAt36w = "No aplica";
      jensen = "No evaluable (fallecido < 28 d)";
      bancalari = "No evaluable";
    } else {
      const m28 = stay >= 28 ? modalityAtDay(28) : null;
      const onO2_28 = !!(m28 && m28.modality !== "AA");
      o2Day28 = stay < 28 ? "Aún < 28 días" : (onO2_28 ? "Sí" : "No");

      const m36 = stay >= day36w ? modalityAtDay(day36w) : null;
      if (stay < day36w) {
        hasDbp = null;
        o2At36w = "Aún < 36 sem EGC";
        vmiAt36w = "Aún < 36 sem EGC";
        jensen = "Pendiente (EGC < 36 sem)";
        bancalari = "Pendiente (EGC < 36 sem)";
      } else {
        const onO2_36 = !!(m36 && m36.modality !== "AA");
        const onVmi_36 = !!(m36 && (m36.modality === "VMC" || m36.modality === "VAFO"));
        o2At36w = onO2_36 ? "Sí" : "No";
        vmiAt36w = onVmi_36 ? "Sí" : "No";

        if (!onO2_28 && !onO2_36) {
          hasDbp = false;
          jensen = "Sin DBP";
          bancalari = "Sin DBP";
        } else if (onVmi_36) {
          hasDbp = true;
          jensen = "Grado 3 (ventilación mecánica invasiva)";
          bancalari = "Severa";
        } else if (onO2_36 && (["CPAP", "NIPPV", "BiPAP", "CNAF"].includes(m36.modality) || Number(m36.flow || 0) > 2)) {
          hasDbp = true;
          jensen = "Grado 2 (cánula > 2 L/min o soporte no invasivo)";
          bancalari = Number(m36.fio2 || 21) >= 30 ? "Severa" : "Moderada";
        } else if (onO2_36) {
          hasDbp = true;
          jensen = "Grado 1 (cánula <= 2 L/min)";
          bancalari = "Moderada";
        } else {
          hasDbp = true;
          jensen = "Sin soporte a las 36 sem (O2 al día 28)";
          bancalari = "Leve";
        }
      }
    }

    return {
      complete,
      eventCount: events.length,
      totals,
      maxFio224,
      o2Day28,
      o2At36w,
      vmiAt36w,
      jensen,
      bancalari,
      hasDbp,
      ventDays: totals.vmc + totals.vafo
    };
  }

  // Alteraciones metabólicas (PED-16). «Hipoglucemia alguna vez» sale de los eventos; sin eventos,
  // de la respuesta anterior «No» si la había (D14); si no, queda sin dato.
  function deriveMetabolic(p) {
    const h = p.hosp || {};
    const ev = h.metabEvents || [];
    const hypo = ev.filter((e) => e.alteration === "Hipoglucemia");
    const hyper = ev.filter((e) => e.alteration === "Hiperglucemia");
    const byAlteration = {};
    ev.forEach((e) => { if (e.alteration) byAlteration[e.alteration] = (byAlteration[e.alteration] || 0) + 1; });
    // Tratamiento: «Sí» si algún evento lo registra; «No» solo si todos los eventos lo responden «No».
    const treated = (list, keys) => {
      if (!list.length) return "";
      if (list.some((e) => keys.some((k) => e[k] === "Sí"))) return "Sí";
      return list.every((e) => keys.every((k) => e[k] === "No")) ? "No" : "";
    };
    return {
      count: ev.length,
      byAlteration,
      hypoEver: hypo.length ? "Sí" : h.hypoglycemia === "No" ? "No" : "",
      hypoIvTreated: treated(hypo, ["bolus", "flowUp"]),
      hyperInsulin: treated(hyper, ["insulin"]),
      summary: ev.length ? Object.entries(byAlteration).map(([k, n]) => `${k}${n > 1 ? ` (${n})` : ""}`).join(", ") : ""
    };
  }

  // Evaluación cardiovascular (PED-11, D17, D19). Los ciclos son pares droga + n.º distintos: un
  // tratamiento sin número no se cuenta como ciclo. Los días con DVA no se calculan (D19).
  function deriveCardio(p) {
    const ev = (p.hosp && p.hosp.cardioEvents) || [];
    const ever = (key) => (ev.some((r) => r[key] === "Sí") ? "Sí" : ev.some((r) => r[key] === "No") ? "No" : "");
    const isDrug = (v) => !!v && v !== "Ninguno";
    const treated = ev.filter((r) => r.dap === "Sí" && isDrug(r.dapTx));
    const cycles = new Set(treated.filter((r) => r.dapCycle !== "" && r.dapCycle !== undefined && r.dapCycle !== null).map((r) => `${r.dapTx}#${r.dapCycle}`));
    const drugs = [...new Set(treated.map((r) => r.dapTx))];
    const invasive = ev.map((r) => r.dapInvasive).filter((v) => v && v !== "No");
    const dvaDrugs = [...new Set(ev.filter((r) => r.dva === "Sí" && r.dvaDrugs).map((r) => r.dvaDrugs))];
    return {
      count: ev.length,
      echoCount: ev.filter((r) => r.echo === "Sí").length,
      dap: ever("dap"),
      cycles: cycles.size,
      uncycled: treated.some((r) => r.dapCycle === "" || r.dapCycle === undefined || r.dapCycle === null),
      // El número de ciclos es dato solo si todos los eventos con ductus responden el tratamiento y
      // toda droga tiene su número; si no, queda sin dato (no 0).
      cyclesKnown: ev.filter((r) => r.dap === "Sí").every((r) => r.dapTx && (!isDrug(r.dapTx) || (r.dapCycle !== "" && r.dapCycle !== undefined && r.dapCycle !== null))),
      drugs,
      invasive: invasive.length ? [...new Set(invasive)].join(", ") : ev.some((r) => r.dapInvasive === "No") ? "No" : "",
      ventDysf: ever("ventDysf"),
      htp: ever("htp"),
      dva: ever("dva"),
      dvaDrugs
    };
  }

  // Neuroimagen (PED-14, D18). El peor hallazgo sale de una tabla de rango explícita; «Pendiente»
  // no es hallazgo. HIV, HIV grave y LPV se calculan sobre todos los estudios, no sobre el peor.
  const US_RANK = ["Sin hallazgos", "Otro hallazgo", "Leucomalacia periventricular", "HIV grado I", "HIV grado II", "HIV grado III", "HIV grado IV"];
  const MRI_RANK = ["Sin hallazgos", "Otra lesión", "LMPV focal", "LMPV quística", "Hemorragia parenquimatosa"];
  const ELECTRO_TYPES = ["EEG", "EEGa", "VideoEEG"];
  function deriveNeuroImaging(p) {
    // Los EEG comparten la cronología pero no son imágenes: van en deriveElectro.
    const list = ((p.hosp && p.hosp.neuroImaging) || []).filter((r) => !ELECTRO_TYPES.includes(r.type));
    const us = list.filter((r) => r.type === "Ecografía cerebral");
    const mri = list.filter((r) => r.type === "Resonancia magnética");
    const ct = list.filter((r) => r.type === "Tomografía de cráneo");
    const worst = (studies, key, rank) => studies.map((r) => r[key]).filter((v) => rank.includes(v))
      .reduce((w, v) => (w === "" || rank.indexOf(v) > rank.indexOf(w) ? v : w), "");
    const usDefinitive = us.filter((r) => US_RANK.includes(r.usFinding));
    const mriDefinitive = mri.filter((r) => MRI_RANK.includes(r.mriFinding));
    const grade = (v) => ["", "I", "II", "III", "IV"].indexOf((/HIV grado (I{1,3}|IV)$/.exec(v || "") || [])[1] || "");
    const maxGrade = Math.max(0, ...us.map((r) => grade(r.usFinding)));
    const anyLpv = us.some((r) => r.usFinding === "Leucomalacia periventricular") || mri.some((r) => /LMPV/.test(r.mriFinding || ""));
    return {
      count: list.length,
      usCount: us.length, mriCount: mri.length, ctCount: ct.length,
      worstUs: worst(us, "usFinding", US_RANK),
      worstMri: worst(mri, "mriFinding", MRI_RANK),
      // Sin estudios con resultado no hay dato: «No» solo con al menos uno informado.
      hiv: maxGrade ? "Sí" : usDefinitive.length ? "No" : "",
      hivSevere: maxGrade >= 3 ? "Sí" : usDefinitive.length ? "No" : "",
      hivGrade: maxGrade,
      lpv: anyLpv ? "Sí" : usDefinitive.length || mriDefinitive.length ? "No" : ""
    };
  }

  // Electrofisiología (docs/13 PED-27). Crisis eléctricas: «No» solo con al menos un estudio informado;
  // «Pendiente» o sin resultado no informan.
  function deriveElectro(p) {
    const list = ((p.hosp && p.hosp.neuroImaging) || []).filter((r) => ELECTRO_TYPES.includes(r.type))
      .sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));
    const informed = list.filter((r) => r.eegFinding && r.eegFinding !== "Pendiente");
    return {
      count: list.length,
      list,
      seizures: list.some((r) => r.eegFinding === "Con crisis eléctricas") ? "Sí" : informed.length ? "No" : ""
    };
  }

  // Anticonvulsivantes (docs/13 PED-28): los usados en orden y sin repetir, y los que quedan. Un «Otro»
  // que queda toma el nombre del «Otro» usado. «unlisted»: queda uno que no figura entre los usados.
  function deriveAnticonvulsants(p) {
    const n = (p.hosp && p.hosp.neuro) || {};
    const slots = n.seizures === "Sí" ? [1, 2, 3].filter((k) => n[`acd${k}`]).map((k) => [n[`acd${k}`], String(n[`acd${k}Other`] || "").trim()]) : [];
    const name = ([d, other]) => (d === "Otro" ? other || "otro (sin especificar)" : d.toLowerCase());
    const uniq = (xs) => [...new Set(xs)];
    const final = n.seizures === "Sí" && Array.isArray(n.acdFinal) ? n.acdFinal : [];
    const kept = final.filter((d) => d !== "Ninguno");
    return {
      used: uniq(slots.map(name)),
      answered: final.length > 0,
      none: final.includes("Ninguno"),
      kept: uniq(kept.flatMap((d) => { const same = slots.filter(([x]) => x === d); return same.length ? same.map(name) : [name([d, ""])]; })),
      unlisted: kept.filter((d) => !slots.some(([x]) => x === d))
    };
  }

  // Evolución neurológica (docs/13 PED-30): frases fijas, en el orden que pidió el médico y solo con lo
  // registrado. Lo no respondido dice «sin responder»; la rama que no aplica no se escribe.
  const joinY = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);
  function hypothermiaLine(p) {
    const n = (p.hosp && p.hosp.neuro) || {};
    if (n.therapeuticHypothermia !== "Sí") return "";
    const detail = String(n.rewarmingDetail || "").trim();
    const rw = n.rewarming ? n.rewarming.toLowerCase() + (detail ? ` (${detail})` : "") : "sin responder";
    if (/^Completa/.test(n.hypoDuration || "")) {
      const head = "Recibe hipotermia terapéutica durante 72 h según protocolo";
      return n.rewarming === "Sin complicaciones" ? `${head}, con recalentamiento sin complicaciones.` : `${head}; recalentamiento${n.rewarming ? "" : ":"} ${rw}.`;
    }
    if (/^Interrumpida/.test(n.hypoDuration || ""))
      return `Recibe hipotermia terapéutica, interrumpida antes de las 72 h (motivo: ${String(n.hypoStopReason || "").trim() || "sin responder"}); recalentamiento${n.rewarming ? "" : ":"} ${rw}.`;
    return `Recibe hipotermia terapéutica (duración: sin responder); recalentamiento${n.rewarming ? "" : ":"} ${rw}.`;
  }
  function seizuresLine(p) {
    if (((p.hosp && p.hosp.neuro) || {}).seizures !== "Sí") return "";
    const a = deriveAnticonvulsants(p);
    const head = a.used.length ? `Convulsiones tratadas con ${joinY(a.used)}` : "Convulsiones: Sí (anticonvulsivantes: sin responder)";
    const tail = !a.answered ? "fármaco que queda: sin responder" : a.none ? "queda sin anticonvulsivantes" : `queda con ${joinY(a.kept)}`;
    return `${head}; ${tail}.`;
  }
  function electroLine(p) {
    const e = deriveElectro(p);
    return e.count ? `Estudios electrofisiológicos: ${e.list.map((r) => `${r.type} (${r.date ? fmtDate(r.date) : "sin fecha"}): ${(r.eegFinding || "resultado sin responder").toLowerCase()}`).join("; ")}.` : "";
  }
  function ventricularLine(p) {
    const S = schemaRef();
    const n = (p.hosp && p.hosp.neuro) || {};
    if (S && !S.conditionMet(p, S.FIELD_BY_KEY["neuro.hydrocephalus"])) return "";
    const head = `Dilatación ventricular posthemorrágica: ${fieldText(p, "neuro.hydrocephalus")}`;
    if (n.hydrocephalus !== "Sí") return `${head}.`;
    const count = num(n.evacTapsCount);
    const taps = n.evacTaps === "Sí" ? (count === null ? "sí, cantidad sin responder" : String(count)) : (n.evacTaps || "sin responder").toLowerCase();
    const tx = Array.isArray(n.hydroSurgery) && n.hydroSurgery.length ? joinY(n.hydroSurgery.map((t) => t.toLowerCase())) : "sin responder";
    return `${head} (punciones evacuadoras: ${taps}; tratamiento: ${tx}).`;
  }

  function deriveNutrition(p) {
    const events = [...(p.hosp.nutrEvents || [])].sort((a, b) => a.day - b.day);
    const enteralStart = events.find((e) => e.route === "Enteral" && Number(e.ccKg || 0) > 0);
    const reach100 = events.find((e) => e.route === "Enteral" && Number(e.ccKg || 0) >= 100);
    const fort = events.find((e) => /fortif/i.test(e.event || "") || /fortif/i.test(e.milk || ""));
    const nptStart = events.find((e) => e.route === "Parenteral" && /inicio/i.test(e.event || ""));
    const nptStop = events.find((e) => e.route === "Parenteral" && /suspensi/i.test(e.event || ""));
    const probiotics = events.find((e) => e.event === "Inicio de probióticos");
    const stay = getPatientStayDays(p);
    let nptDays = 0;
    if (nptStart) {
      nptDays = nptStop ? Math.max(1, nptStop.day - nptStart.day) : Math.max(1, stay - nptStart.day);
    }
    return {
      complete: p.hosp.nutrCoverage === "completa",
      nptDays,
      enteralStartDay: enteralStart ? enteralStart.day : null,
      startedHumanMilk: enteralStart ? /materna|calostro/i.test(enteralStart.milk || enteralStart.detail || "") : null,
      day100cc: reach100 ? reach100.day : null,
      fortificationDay: fort ? fort.day : null,
      probioticsDay: probiotics ? probiotics.day : null
    };
  }

  function deriveCatheters(p) {
    const list = p.hosp.catheters || [];
    const byType = { CVU: 0, CAU: 0, PICC: 0, CVC: 0 };
    let totalDays = 0;
    const stay = getPatientStayDays(p);
    for (const c of list) {
      const end = c.removeDay !== "" && c.removeDay !== null && c.removeDay !== undefined ? Number(c.removeDay) : stay;
      const d = Math.max(0, end - Number(c.insertDay || 0));
      byType[c.type] = (byType[c.type] || 0) + d;
      totalDays += d;
    }
    return { count: list.length, totalDays, byType };
  }

  function deriveRopWorst(p) {
    const exams = p.hosp.ropExams || [];
    const ga = num(p.gaWeeks);
    const bw = num(p.birthWeight);
    const inRisk = (ga !== null && ga < 32) || (bw !== null && bw <= 1500)
      ? true
      : (ga === null || bw === null ? null : false);
    if (inRisk === null && !exams.length) {
      return { inRisk: null, worstStage: null, treated: false, summary: "No se puede definir el riesgo: faltan EG o peso al nacer" };
    }
    // Fuera de riesgo, pero con controles cargados igual (docs/14 PED-42): se informan.
    if (inRisk === false && !exams.length) return { inRisk: false, summary: "Fuera de riesgo (No aplica)" };
    if (!exams.length) return { inRisk: true, worstStage: null, treated: false, summary: "Sin controles registrados (deuda de registro)" };
    let worst = exams[0];
    let treated = false;
    for (const ex of exams) {
      if (Number(ex.stage) > Number(worst.stage)) worst = ex;
      if (/láser|laser|anti-vegf|cirug/i.test(ex.treatment || "")) treated = true;
    }
    return {
      inRisk: inRisk !== false,
      worstStage: Number(worst.stage),
      zone: worst.zone,
      plus: worst.plus,
      treated,
      summary: Number(worst.stage) === 0
        ? "Sin ROP (vascularización completa / estadio 0)"
        : `Estadio ${worst.stage} · Zona ${worst.zone} · Plus: ${worst.plus}${treated ? " · Tratada" : ""}`
    };
  }

  // ---- Acceso al esquema (schema.js se carga después del motor; se lee al momento de usarlo) ----
  function schemaRef() {
    return global.NEOSALUD_SCHEMA || null;
  }

  function optionLabel(f, v) {
    const pair = (f.options || []).map((o) => (Array.isArray(o) ? o : [o, o])).find(([val]) => String(val) === String(v));
    return pair ? pair[1] : String(v);
  }

  // Valor legible de una variable del esquema; vacío → «Sin responder».
  function fieldText(p, key, missing) {
    const S = schemaRef();
    const miss = missing === undefined ? "Sin responder" : missing;
    if (!S || !S.FIELD_BY_KEY[key]) return miss;
    const f = S.FIELD_BY_KEY[key];
    const v = S.readField(p, f);
    if (v === "") return miss;
    if (Array.isArray(v)) return v.join(", ");
    if (f.type === "number" && num(v) !== null) return num(v).toLocaleString("es-AR");
    const out = optionLabel(f, v);
    return f.type === "date" ? fmtDate(out) : out;
  }

  function fieldIs(p, key, value) {
    const S = schemaRef();
    if (!S || !S.FIELD_BY_KEY[key]) return false;
    return String(S.readField(p, S.FIELD_BY_KEY[key])) === String(value);
  }

  // Tabla de texto a dos columnas alineadas (el borrador se ve en tipografía monoespaciada).
  function twoColumnTable(pairs, colWidth) {
    const w = colWidth || 48;
    const cells = pairs.map(([label, value]) => ` ${label}: ${value}`);
    const lines = [];
    for (let i = 0; i < cells.length; i += 2) {
      const left = cells[i];
      const right = cells[i + 1];
      if (right === undefined) lines.push(left);
      else if (left.length >= w) { lines.push(left); lines.push(right); }
      else lines.push(left.padEnd(w) + right);
    }
    return lines.join("\n");
  }

  // Variables del esquema visibles (rama abierta) de un conjunto de secciones.
  // Las núcleo vacías se informan como «Sin responder»; las «A confirmar» solo si tienen dato.
  function schemaPairs(p, sections, excludeKeys) {
    const S = schemaRef();
    if (!S) return [];
    const skip = new Set(excludeKeys || []);
    const pairs = [];
    for (const sec of sections) {
      for (const f of sec.fields) {
        if (skip.has(f.key) || !S.conditionMet(p, f)) continue;
        const v = S.readField(p, f);
        if (v === "" && !f.core) continue;
        pairs.push([f.label, fieldText(p, f.key)]);
      }
    }
    return pairs;
  }

  // Quita líneas vacías repetidas que dejan las condiciones no aplicables.
  // Frase del nacimiento solo con lo registrado (lo faltante ya figura como «Sin responder» en la tabla).
  function birthNarrative(p) {
    const bits = [];
    if (fieldText(p, "deliveryType", "")) bits.push("nacido por " + fieldText(p, "deliveryType").toLowerCase());
    if (fieldText(p, "presentation", "")) bits.push("presentación " + fieldText(p, "presentation").toLowerCase());
    if (fieldText(p, "amnioticFluid", "")) bits.push("líquido amniótico " + fieldText(p, "amnioticFluid").toLowerCase());
    if (!bits.length) return "";
    const t = bits.join(", ");
    return t.charAt(0).toUpperCase() + t.slice(1) + ".";
  }

  function compactLines(lines) {
    return lines.filter((x, i) => x !== "" || (lines[i - 1] !== "" && lines[i - 1] !== undefined)).join("\n");
  }

  // Snapshot para detectar desfasaje: todas las variables del ingreso del esquema + diagnósticos.
  function admissionSnapshot(p) {
    const S = schemaRef();
    const snap = {};
    if (S) {
      for (const sec of S.ADMISSION_SECTIONS) {
        for (const f of sec.fields) snap[f.key] = String(S.readField(p, f));
      }
    }
    snap.diagnoses = (p.admission.diagnoses || []).join(",");
    snap.indicationProfile = p.admission.indicationProfile || "";
    snap.indicationAddons = (p.admission.indicationAddons || []).join(",");
    snap.indicationRespBlock = p.admission.indicationRespBlock || "";
    return snap;
  }

  function epicrisisSnapshot(p) {
    const r = deriveRespiratory(p);
    const n = deriveNutrition(p);
    const S = schemaRef();
    const snap = {
      respEvents: String(r.eventCount),
      respCoverage: p.hosp.respCoverage,
      jensen: r.jensen,
      nptDays: String(n.nptDays),
      nutrEvents: String((p.hosp.nutrEvents || []).length),
      iaasEpisodes: String((p.hosp.iaasEpisodes || []).length),
      catheters: String((p.hosp.catheters || []).length),
      ropExams: String((p.hosp.ropExams || []).length),
      metabEvents: JSON.stringify((p.hosp.metabEvents || []).map((r) => [r.date, r.alteration, r.bolus, r.flowUp, r.glucagon, r.insulin, r.labValue])),
      cardioEvents: JSON.stringify((p.hosp.cardioEvents || []).map((r) => [r.date, r.echo, r.dap, r.dapTx, r.dapCycle, r.dapInvasive, r.ventDysf, r.htp, r.dva, r.dvaDrugs])),
      neuroImaging: JSON.stringify((p.hosp.neuroImaging || []).map((r) => [r.date, r.type, r.usFinding, r.mriFinding, r.ctFinding, ...(ELECTRO_TYPES.includes(r.type) ? [r.eegFinding] : [])])),
      sysDiagnoses: systemDiagnoses(p).map((g) => `${g.system}: ${g.items.map(sysDxText).join("; ")}`).join(" | "),
      // Punto 3: avisa si se firmó o enmendó el ingreso, o si cambiaron los datos del párrafo, después de generar.
      admissionNarrative: (() => {
        const nar = admissionNarrative(p);
        const dr = p.admissionDraft || {};
        return nar.source === "ingreso" ? `copiado del ingreso firmado el ${fmtDate(dr.validatedAt)}` : nar.lines.join(" ");
      })()
    };
    if (S) {
      for (const sec of [...S.HOSP_SECTIONS, ...S.DISCHARGE_SECTIONS]) {
        for (const f of sec.fields) snap[f.key] = String(S.readField(p, f));
      }
    }
    return snap;
  }

  const FIELD_LABELS = {
    sysDiagnoses: "Diagnósticos por sistema",
    admissionNarrative: "Punto 3 (motivo de ingreso)",
    metabEvents: "Alteraciones metabólicas",
    neuroImaging: "Neuroimagen y electrofisiología",
    cardioEvents: "Evaluación cardiovascular",
    tempC: "Temperatura ingreso (°C)",
    birthWeight: "Peso al nacer (g)",
    gaWeeks: "Edad gestacional (sem)",
    gaDays: "Edad gestacional (días)",
    resuscitation: "Reanimación",
    maternalAge: "Edad materna",
    diagnoses: "Diagnósticos de ingreso",
    indicationProfile: "Modelo de indicaciones",
    indicationAddons: "Complementos de indicaciones",
    indicationRespBlock: "Bloque respiratorio de las indicaciones",
    respEvents: "Eventos respiratorios",
    respCoverage: "Cobertura respiratoria",
    nutrEvents: "Eventos nutricionales",
    iaasEpisodes: "Episodios infecciosos",
    catheters: "Catéteres",
    ropExams: "Controles de ROP",
    jensen: "Clasificación DBP Jensen",
    nptDays: "Días de NPT",
    condition: "Condición al egreso",
    weightG: "Peso al egreso (g)",
    homeO2: "Oxígeno domiciliario"
  };

  function computeDraftDiff(p, kind) {
    const draft = kind === "admission" ? p.admissionDraft : p.epicrisisDraft;
    if (!draft || !draft.snapshot) return [];
    const current = kind === "admission" ? admissionSnapshot(p) : epicrisisSnapshot(p);
    const diffs = [];
    for (const key of Object.keys(current)) {
      // Un dato que la foto del borrador no tenía (p. ej. una cronología nueva del corte 3) no es un
      // cambio: un documento firmado antes no queda desfasado por un cambio de formato.
      if (!(key in draft.snapshot)) continue;
      const prev = String(draft.snapshot[key] ?? "");
      const curr = String(current[key] ?? "");
      if (prev !== curr) {
        diffs.push({
          field: key,
          label: FIELD_LABELS[key] || (schemaRef() && schemaRef().FIELD_BY_KEY[key] ? schemaRef().FIELD_BY_KEY[key].label : key),
          prev: prev || "Sin responder",
          curr: curr || "Sin responder"
        });
      }
    }
    return diffs;
  }

  // Al regenerar, conserva las líneas «Etiqueta: valor» que el profesional ya completó
  // donde el nuevo borrador vuelve a traer el marcador «_____».
  function carryOverCompletedFields(prevText, nextText) {
    if (!prevText) return nextText;
    const completed = {};
    for (const line of prevText.split("\n")) {
      const m = line.match(/^([^:\n]+):\s*(.+)$/);
      if (m && !m[2].includes("_____")) completed[m[1].trim()] = line;
    }
    return nextText.split("\n").map((line) => {
      const m = line.match(/^([^:\n]+):\s*_____\s*$/);
      return m && completed[m[1].trim()] ? completed[m[1].trim()] : line;
    }).join("\n");
  }

  function sexLabel(s) {
    return s === "F" ? "Femenino" : s === "M" ? "Masculino" : s === "I" ? "Indeterminado" : "Sin responder";
  }

  // Las horas de bolsa rota se piden en todos los partos (bolsa íntegra hasta la cesárea = 0).
  function calcKaiserFor(p) {
    const a = p.admission;
    return calcKaiser({ version: institution.kaiserVersion, incidence: institution.eosIncidence, gaWeeks: p.gaWeeks, gaDays: p.gaDays,
      maxTempC: a.maternalMaxTemp, romHours: a.rpoHours, gbs: a.gbs, maternalAbx: a.maternalAbx, examStatus: a.examStatus });
  }

  // Resumen con las etiquetas de la calculadora oficial, para copiarlo y verificar el resultado.
  const KAISER_EN = {
    gbs: { Negativo: "Negative", Positivo: "Positive", Desconocido: "Unknown" },
    abx: { "Amplio espectro > 4 h": "Broad spectrum antibiotics > 4 hrs prior to birth",
      "Amplio espectro 2–3,9 h": "Broad spectrum antibiotics 2-3.9 hrs prior to birth",
      "Específico EGB > 2 h": "GBS specific antibiotics > 2 hrs prior to birth",
      "Sin ATB o < 2 h": "No antibiotics or any antibiotics < 2 hrs prior to birth" }
  };
  function kaiserOfficialSummary(p) {
    const a = p.admission;
    const model = KAISER_MODELS[institution.kaiserVersion] || KAISER_MODELS["2024"];
    return [
      `Calculator version: ${institution.kaiserVersion === "2017" ? "Original (2017)" : "Updated (2024) - Universal GBS Screening"}`,
      `Incidence: ${kaiserIncidence(model, institution.eosIncidence)}/1000 live births`,
      `Gestational age: ${valOrMissing(p.gaWeeks)} weeks ${valOrMissing(p.gaDays === "" ? 0 : p.gaDays)} days`,
      `Highest maternal antepartum temperature: ${a.maternalMaxTemp === "" || a.maternalMaxTemp === undefined ? "Sin responder" : String(a.maternalMaxTemp)} Celsius`,
      `ROM (hours): ${a.rpoHours === "" || a.rpoHours === undefined ? "Sin responder" : String(a.rpoHours)}`,
      `Maternal GBS status: ${KAISER_EN.gbs[a.gbs] || "Sin responder"}`,
      `Type of intrapartum antibiotics: ${KAISER_EN.abx[a.maternalAbx] || "Sin responder"}`
    ].join("\n");
  }

  function valOrMissing(v, suffix) {
    if (v === null || v === undefined || v === "") return "Sin responder";
    const shown = typeof v === "number" ? v.toLocaleString("es-AR") : v;
    return suffix ? `${shown} ${suffix}` : String(shown);
  }

  function dxEntry(code) {
    return global.NEOSALUD_DATA.CIE10_CATALOG.find((x) => x.code === code) || null;
  }

  // Nombre del nivel de cuidados («UTI 1»); el id si no está en la lista.
  function levelName(id) {
    if (!id) return "";
    const s = (global.NEOSALUD_DATA.SECTORS || []).find((x) => x.id === id);
    return s ? s.name : id;
  }

  // Un diagnóstico puede venir del catálogo (CIE-10 + SNOMED CT) o cargarse solo con SNOMED CT
  // («SCT:<código>», CIE-10 opcional). SNOMED CT es obligatorio; CIE-10, opcional (médico, 01/12/2026).
  function dxInfo(p, code) {
    const a = (p && p.admission) || {};
    if (String(code).startsWith("SCT:")) {
      const c = (a.dxCustom || {})[code] || {};
      return { code, cie: "", label: c.term || "Concepto SNOMED CT", snomed: code.slice(4), custom: true };
    }
    const d = dxEntry(code);
    if (!d) return { code, cie: code, label: code, snomed: (a.dxSnomed || {})[code] || "" };
    return { code, cie: d.code, label: d.label, snomed: d.snomed || (a.dxSnomed || {})[code] || "", snomedTerm: d.snomedTerm || "" };
  }

  function dxMissingSnomed(p) {
    return ((p.admission || {}).diagnoses || []).filter((c) => !dxInfo(p, c).snomed);
  }

  // Diagnósticos por sistema (MEC-A), en el orden de las pestañas y sin repetidos: se omite lo que
  // ya figura por código en «skipCodes» y los textos iguales dentro del mismo sistema.
  function systemDiagnoses(p, skipCodes) {
    const TLS = global.NEOSALUD_TIMELINES;
    const systems = TLS && TLS.DX_SYSTEMS ? TLS.DX_SYSTEMS.map((d) => d[1]) : [];
    const fold = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
    const skip = new Set((skipCodes || []).filter(Boolean));
    const recs = [...((p.hosp && p.hosp.sysDiagnoses) || [])].sort((a, b) => (Number(a.day) || 0) - (Number(b.day) || 0));
    return systems.map((system) => {
      const seen = new Set();
      const items = recs.filter((r) => r.system === system && r.dx).filter((r) => {
        const k = r.cie || `txt:${fold(r.dx)}`;
        if (skip.has(r.cie) || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      return { system, items };
    }).filter((g) => g.items.length);
  }

  const sysDxText = (r) => `${r.dx}${r.cie ? ` (CIE-10 ${r.cie})` : " (texto libre)"}`;

  // El código va después del nombre y entre paréntesis (docs/17 PED-62).
  function lookupDx(code, p) {
    const d = dxInfo(p, code);
    return d.cie ? `${d.label} (CIE-10 ${d.cie})` : `${d.label} (SNOMED CT ${d.snomed})`;
  }

  // «Síndrome de dificultad respiratoria… · SNOMED CT 46775006 · CIE-10 P22.0»
  function dxLine(p, code) {
    const d = dxInfo(p, code);
    return `${d.label} · SNOMED CT ${d.snomed || "sin asignar"} · CIE-10 ${d.cie || "no consignado"}`;
  }

  // Patologías obstétricas marcadas, con el detalle de cada bloque abierto.
  function obstetricText(p) {
    const list = Array.isArray(p.admission.obPath) ? p.admission.obPath : [];
    if (!list.length) return "Sin responder";
    const val = (k) => fieldText(p, k, "");
    const parts = list.map((item) => {
      const det = [];
      if (item === "SHIE" && val("hypertension")) det.push(val("hypertension"));
      if (item.startsWith("Diabetes")) {
        if (val("diabetesType")) det.push(val("diabetesType"));
        if (val("diabetesTx")) det.push(`tratamiento: ${val("diabetesTx").toLowerCase()}`);
        if (val("hba1c")) det.push(`HbA1c ${val("hba1c")} %`);
      }
      if (item === "Embarazo múltiple") {
        if (val("multiple")) det.push(val("multiple").toLowerCase());
        if (val("chorionicity")) det.push(val("chorionicity").toLowerCase());
        if (val("multipleCount")) det.push(`${val("multipleCount")} RN`);
        if (val("birthOrder")) det.push(`orden de nacimiento ${val("birthOrder")}`);
        if (val("weightDiscordance")) det.push(`discordancia de peso: ${val("weightDiscordance").toLowerCase()}`);
      }
      if (item === "Otros" && val("otherObPath")) det.push(val("otherObPath"));
      return det.length ? `${item} (${det.join(", ")})` : item;
    });
    const chorio = list.includes("RPO") || list.includes("Infección ovular")
      ? ` Corioamnionitis clínica: ${fieldText(p, "chorioClinical").toLowerCase()}; histológica: ${fieldText(p, "chorioHisto").toLowerCase()}.`
      : "";
    return parts.join("; ") + "." + chorio;
  }

  function serologyText(p) {
    const items = [
      ["VDRL", "vdrl"], ["HIV", "hivSerology"], ["Chagas", "chagas"], ["Toxoplasmosis", "toxo"],
      ["HBsAg", "hbsag"], ["HCV", "hcv"], ["CMV", "cmv"], ["EGB", "gbs"]
    ].map(([label, key]) => {
      let t = `${label}: ${fieldText(p, key)}`;
      if (key === "vdrl" && fieldIs(p, "vdrl", "Reactiva")) t += ` (tratamiento: ${fieldText(p, "syphilisTx")})`;
      return t;
    });
    const other = fieldText(p, "otherSerology", "");
    return items.join(" · ") + (other ? ` · Otras: ${other}` : "");
  }

  const dec = (v) => String(v).replace(".", ",");

  function growthLine(label, g) {
    return g.ready ? `${label} Z ${String(g.zScore).replace(".", ",")} (P${String(g.percentile).replace(".", ",")})` : `${label} ${g.reason}`;
  }

  // Sección 6 (docs/13 PED-24, D26): los encabezados de bloque (línea que termina en «:» y no
  // tiene datos a completar) se numeran 6.1, 6.2…; cada indicación lleva un guion, sin número, para
  // que no se confunda con la numeración del ingreso y no quede salteada si se borra una línea.
  function isIndicationHeading(line) {
    return /:$/.test(line) && !line.includes("_____");
  }
  function numberIndications(lines) {
    let n = 0;
    return lines.map((t) => (isIndicationHeading(t)
      ? `6.${++n} ${t.replace(/^6\.\d+\s+/, "")}`
      : `- ${t.replace(/^[-•]\s*/, "")}`));
  }

  // Texto de ingreso. Sin cobertura ni procedencia (dato estadístico, no clínico).
  // ¿Tiene soporte respiratorio? Lo dice la línea respiratoria (modalidad actual distinta de aire
  // ambiente) o, si todavía no hay línea, la recepción (CPAP, intubación u oxígeno).
  function hasRespiratorySupport(p) {
    const events = [...((p.hosp && p.hosp.respEvents) || [])].sort((x, y) => x.day - y.day);
    if (events.length) return events[events.length - 1].modality !== "AA";
    const a = p.admission || {};
    return a.drCpap === "Sí" || a.intubation === "Sí" || (num(a.maxO2Delivery) !== null && num(a.maxO2Delivery) > 21);
  }

  // Hay modelos que valen solo para algunos niveles (Ictericia, docs/15 PED-50). Sin nivel asignado se ofrecen.
  const modelAllowed = (t, sector) => !(t.onlyLevels || []).length || !sector || t.onlyLevels.includes(sector);

  // Modelo base: el elegido o, si no se eligió, el del nivel actual (es una plantilla, no un dato clínico).
  function resolveIndications(p, templates) {
    const tpls = (templates || []).filter((t) => t.active !== false);
    const a = p.admission || {};
    const bases = tpls.filter((t) => t.kind === "base" && modelAllowed(t, p.sector));
    const chosen = bases.find((t) => t.id === a.indicationProfile);
    const byLevel = bases.find((t) => (t.levels || []).includes(p.sector));
    // Un modelo sin nivel (Ictericia, docs/14 PED-39) lleva su nombre como encabezado si no trae uno.
    const picked = chosen || byLevel || null;
    const base = picked && !(picked.levels || []).length ? withHeading(picked) : picked;
    const resp = hasRespiratorySupport(p);
    const modality = currentRespModality(p);
    // «Respiratorio» ya no pide soporte registrado (docs/13 PED-23): la indicación puede escribirse
    // antes de cargar la recepción o la línea respiratoria. Va primero entre los complementos, como
    // 6.5 después de los cuatro bloques del modelo.
    const addons = tpls.filter((t) => t.kind === "addon" && (a.indicationAddons || []).includes(t.id))
      .map((t) => (t.requires === "respSupport" ? respAddon(t, tpls, modality, a.indicationRespBlock) : withHeading(t)))
      .sort((x, y) => Number(y.requires === "respSupport") - Number(x.requires === "respSupport"));
    return { base, fromLevel: !chosen && !!byLevel, addons, respSupport: resp, modality };
  }

  // Modalidad respiratoria actual: la del último evento de la línea respiratoria o, si todavía no
  // hay línea, la de la recepción (intubación → VMC; CPAP en sala de partos → CPAP). Sin dato: null.
  function currentRespModality(p) {
    const events = [...((p.hosp && p.hosp.respEvents) || [])].sort((x, y) => x.day - y.day);
    if (events.length) return events[events.length - 1].modality || null;
    const a = p.admission || {};
    if (a.intubation === "Sí") return "VMC";
    if (a.drCpap === "Sí") return "CPAP";
    return null;
  }

  const MODALITY_NAMES = {
    AA: "aire ambiente", O2: "oxígeno libre", CN: "cánula nasal de bajo flujo", CNAF: "cánula nasal de alto flujo",
    CPAP: "CPAP", NIPPV: "NIPPV", BiPAP: "BiPAP", VMC: "ventilación mecánica convencional", VAFO: "alta frecuencia", ECMO: "ECMO"
  };
  function modalityLabel(m) {
    return MODALITY_NAMES[m] || String(m);
  }

  // «Respiratorio» suma un bloque: el elegido a mano en el selector (D25) o, si no se eligió, el de
  // la modalidad actual. Sin ninguno (oxígeno libre, modalidad sin registrar), un encabezado y una
  // línea a completar, en vez de suponer una modalidad. Elegir el bloque no toca la cronología.
  function respAddon(t, tpls, modality, chosenId) {
    const blocks = tpls.filter((b) => b.kind === "resp-block");
    const chosen = chosenId ? blocks.find((b) => b.id === chosenId) : null;
    const block = chosen || blocks.find((b) => (b.modalities || []).includes(modality));
    const own = String(t.text || "").trim();
    const text = block
      ? [own, block.text].filter(Boolean).join("\n")
      : [own, "Soporte respiratorio:", `Modalidad a indicar (${modality ? modalityLabel(modality) : "sin soporte registrado"}): _____`].filter(Boolean).join("\n");
    return Object.assign({}, t, { text, block: block ? block.id : null, chosenBlock: !!chosen });
  }

  // Un complemento sin encabezado propio (p. ej. Ictericia) lleva su nombre como encabezado, para que
  // sus líneas no queden debajo del bloque anterior.
  function withHeading(t) {
    const lines = String(t.text || "").split("\n").map((x) => x.trim()).filter(Boolean);
    if (!lines.length || isIndicationHeading(lines[0])) return t;
    return Object.assign({}, t, { text: [`${t.name.replace(/^Modelo /, "")}:`, ...lines].join("\n") });
  }

  // ---------------------------------------------------------------------------
  // Exportación: una fila por paciente con TODAS las variables del esquema más las derivadas.
  // Reglas de valores: vacío = sin responder; "NA" = no aplica (rama cerrada o fuera de riesgo);
  // "SD" = sin dato en una cronología no cerrada. Nunca 0 ni "No" por defecto.
  // ---------------------------------------------------------------------------
  const LEVEL_IDS = ["UCI", "UTI1", "UTI2", "CE"];
  const LEVEL_LABELS = { UCI: "UCI", UTI1: "UTI 1", UTI2: "UTI 2", CE: "Cuidados especiales" };

  // Días en cada nivel según el recorrido (cada período termina donde empieza el siguiente).
  function deriveLevelDays(p) {
    const hist = [...(p.levelHistory || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const out = { UCI: 0, UTI1: 0, UTI2: 0, CE: 0 };
    if (!hist.length) return { known: false, days: out, changes: 0, escalations: 0 };
    const end = p.dischargeDate || todayFor(p);
    const rank = (id) => LEVEL_IDS.indexOf(id);
    let escalations = 0;
    hist.forEach((h, i) => {
      const until = i + 1 < hist.length ? hist[i + 1].date : end;
      if (out[h.level] !== undefined) out[h.level] += diffDays(h.date, until);
      if (i > 0 && rank(h.level) < rank(hist[i - 1].level)) escalations++;
    });
    return { known: true, days: out, changes: hist.length - 1, escalations };
  }

  // Días de antibióticos: suma de los días de tratamiento de los episodios de IAAS.
  function deriveAntibioticDays(p) {
    const eps = (p.hosp && p.hosp.iaasEpisodes) || [];
    const closed = p.hosp && p.hosp.iaasCoverage === "completa";
    if (!eps.length) return closed ? 0 : "";
    if (eps.some((e) => (e.abx1 || e.abx2) && (e.days === "" || e.days === undefined || e.days === null))) return "";
    return eps.reduce((a, e) => a + (Number(e.days) || 0), 0);
  }

  function exportFields() {
    const S = schemaRef();
    if (!S) return [];
    return [["ingreso", S.ADMISSION_SECTIONS], ["hosp", S.HOSP_SECTIONS], ["egreso", S.DISCHARGE_SECTIONS]]
      .flatMap(([mod, secs]) => secs.flatMap((sec) => sec.fields.map((f) => ({ f, sec, mod }))));
  }

  // «offRoutine»: la sección se ofrece igual fuera de su contexto; existe si alguien la respondió.
  function sectionApplies(p, applies, sec) {
    if (!applies) return true;
    if (sec && sec.offRoutine && schemaRef() && sec.fields.some((f) => schemaRef().readField(p, f) !== "")) return true;
    const ga = num(p.gaWeeks);
    const bw = num(p.birthWeight);
    const active = p.status === "hospitalizado" || p.status === "ingreso_incompleto";
    if (applies === "lt36") return ga !== null && ga < 36 && (!active || ga + getPatientStayDays(p) / 7 >= 36);
    if (applies === "preterm") return (ga !== null && ga < 32) || (bw !== null && bw < 1500);
    return true;
  }

  // Columnas derivadas: [clave, etiqueta, cómo se calcula, función].
  const DERIVED_COLUMNS = [
    ["eg_semanas_dias", "Edad gestacional (sem+días)", "EG al nacer", (p) => fmtGa(p.gaWeeks, p.gaDays, "")],
    ["peso_nacer_g", "Peso al nacer (g)", "Dato de la ficha", (p) => (num(p.birthWeight) === null ? "" : num(p.birthWeight))],
    ["fenton_clasificacion", "Fenton 2025 (PEG / AEG / GEG)", "EG, sexo y peso al nacer", (p) => calcFenton2025(p.gaWeeks, p.gaDays, p.sex, p.birthWeight).classification.split(" ")[0] || ""],
    ["trastorno_hipertensivo_embarazo", "Trastornos hipertensivos del embarazo", "SHIE o HTA crónica en patologías obstétricas", (p) => { const h = hypertensiveDisorders(p); return h.value + (h.items.length ? ` (${h.items.join("; ")})` : ""); }],
    ["nivel_actual", "Nivel de cuidados actual o al egreso", "Último período del recorrido", (p) => levelName(p.sector) || ""],
    ...LEVEL_IDS.map((id) => [`dias_${id.toLowerCase()}`, `Días en ${LEVEL_LABELS[id]}`, "Suma de los períodos del recorrido por niveles", (p) => { const d = deriveLevelDays(p); return d.known ? d.days[id] : ""; }]),
    ["cambios_nivel", "Cambios de nivel", "Pases registrados en el recorrido", (p) => { const d = deriveLevelDays(p); return d.known ? d.changes : ""; }],
    ["escaladas_nivel", "Escaladas de nivel", "Pases a un nivel de mayor complejidad", (p) => { const d = deriveLevelDays(p); return d.known ? d.escalations : ""; }],
    ["aislamiento_actual", "En aislamiento", "Indicación vigente", (p) => (p.isolation && p.isolation.active ? "Sí" : "No")],
    ["aislamiento_tipos", "Precauciones de aislamiento", "Contacto, gotas, respiratorio, protector", (p) => (p.isolation && p.isolation.active ? (p.isolation.types || []).join(" + ") : "NA")],
    ["aislamiento_desde", "Aislamiento desde", "Fecha de indicación", (p) => (p.isolation && p.isolation.active ? fmtDate(p.isolation.since) : "NA")],
    ...[["vm", "ventilación mecánica (VMC + VAFO)", (r) => r.totals.vmc + r.totals.vafo], ["vmc", "VMC", (r) => r.totals.vmc], ["vafo", "VAFO", (r) => r.totals.vafo], ["vni", "VNI (NIPPV / BiPAP)", (r) => r.totals.vni], ["ino", "óxido nítrico inhalado (iNO)", (r) => r.totals.ino], ["cpap", "CPAP", (r) => r.totals.cpap], ["cnaf", "cánula de alto flujo", (r) => r.totals.cnaf], ["cn", "cánula nasal", (r) => r.totals.cn], ["o2", "oxígeno (cualquier soporte)", (r) => r.totals.o2]]
      .map(([k, lab, fn]) => [`dias_${k}`, `Días de ${lab}`, "Línea de tiempo respiratoria (cronología cerrada)", (p) => { const r = deriveRespiratory(p); return r.complete ? fn(r) : r.eventCount ? "SD" : ""; }]),
    ["o2_dia_28", "O2 al día 28", "Línea de tiempo respiratoria", (p) => deriveRespiratory(p).o2Day28],
    ["o2_36_semanas", "O2 a las 36 sem de EG corregida", "Línea de tiempo respiratoria", (p) => deriveRespiratory(p).o2At36w],
    ["dbp", "Displasia broncopulmonar", "Jensen 2019 (EG < 32 sem)", (p) => { const r = deriveRespiratory(p); return /^Grado|Sin soporte/.test(r.jensen) ? "Sí" : r.jensen === "Sin DBP" ? "No" : r.jensen; }],
    ["dbp_jensen", "DBP · grado de Jensen", "O2 y soporte a las 36 sem", (p) => deriveRespiratory(p).jensen],
    ["dbp_bancalari", "DBP · Bancalari (NICHD 2001)", "O2 y FiO2 a las 36 sem", (p) => deriveRespiratory(p).bancalari],
    ...[["CVU", "catéter venoso umbilical"], ["CAU", "catéter arterial umbilical"], ["PICC", "vía central percutánea (PICC)"], ["CVC", "otros accesos venosos centrales"]]
      .map(([t, lab]) => [`dias_${t.toLowerCase()}`, `Días de ${lab}`, "Colocación y retiro de cada catéter", (p) => { const c = deriveCatheters(p); return c.count ? c.byType[t] || 0 : ""; }]),
    ["dias_cateter_total", "Días-catéter totales", "Suma de todos los catéteres", (p) => { const c = deriveCatheters(p); return c.count ? c.totalDays : ""; }],
    ["iaas_episodios", "Episodios de IAAS", "Línea de IAAS", (p) => { const e = (p.hosp && p.hosp.iaasEpisodes) || []; return e.length ? e.length : p.hosp && p.hosp.iaasCoverage === "completa" ? 0 : ""; }],
    ["sepsis_tardia", "Sepsis tardía", "Episodio de IAAS con cuadro «Sepsis»", (p) => { const e = (p.hosp && p.hosp.iaasEpisodes) || []; return e.some((x) => x.syndrome === "Sepsis") ? "Sí" : p.hosp && p.hosp.iaasCoverage === "completa" ? "No" : ""; }],
    ["dias_antibioticos", "Días de antibióticos", "Suma de días de tratamiento de los episodios", deriveAntibioticDays],
    ["rop_peor_estadio", "ROP · peor estadio", "Controles oftalmológicos (en riesgo: < 32 sem o ≤ 1.500 g)", (p) => { const r = deriveRopWorst(p); return r.inRisk === false && r.worstStage === undefined ? "NA" : r.worstStage || (r.inRisk ? "SD" : ""); }],
    ["rop_tratada", "ROP · tratada", "Algún control con tratamiento", (p) => { const r = deriveRopWorst(p); return r.inRisk === false && r.worstStage === undefined ? "NA" : r.worstStage ? (r.treated ? "Sí" : "No") : ""; }],
    ["dias_npt", "Días de nutrición parenteral", "Línea de tiempo nutricional", (p) => { const n = deriveNutrition(p); return n.complete || n.nptDays ? n.nptDays : ""; }],
    ["dia_inicio_enteral", "Día de inicio enteral", "Línea de tiempo nutricional", (p) => { const n = deriveNutrition(p); return n.enteralStartDay === null ? "" : n.enteralStartDay; }],
    ["dia_100cc_kg", "Día de 100 cc/kg/día enteral", "Línea de tiempo nutricional", (p) => { const n = deriveNutrition(p); return n.day100cc === null ? "" : n.day100cc; }],
    ["dia_inicio_probioticos", "Día de inicio de probióticos", "Línea de tiempo nutricional", (p) => { const n = deriveNutrition(p); return n.probioticsDay === null ? "" : n.probioticsDay; }],
    ["hipoglucemia", "Hipoglucemia (alguna vez)", "Eventos metabólicos; sin eventos, la respuesta anterior «No» (D14)", (p) => deriveMetabolic(p).hypoEver],
    ["hipoglucemia_tratamiento_ev", "Hipoglucemia con tratamiento EV", "Algún evento de hipoglucemia con bolo EV de dextrosa o aumento del flujo de glucosa", (p) => deriveMetabolic(p).hypoIvTreated],
    ["hiperglucemia_insulina", "Hiperglucemia con insulina", "Algún evento de hiperglucemia que requirió insulina", (p) => deriveMetabolic(p).hyperInsulin],
    ["alteraciones_metabolicas", "Alteraciones metabólicas (recuento)", "Eventos por alteración, «Alteración: n»", (p) => Object.entries(deriveMetabolic(p).byAlteration).map(([k, n]) => `${k}: ${n}`).join("; ")],
    ["ecocardiogramas", "Ecocardiogramas (n)", "Eventos de la evaluación cardiovascular con ecocardiograma", (p) => { const c = deriveCardio(p); return c.count ? c.echoCount : ""; }],
    ["dap", "DAP (alguna vez)", "Algún evento con ductus «Sí»; «No» solo si algún evento lo responde y ninguno dice «Sí»", (p) => deriveCardio(p).dap],
    ["dap_ciclos", "Ciclos de tratamiento del DAP", "Pares droga + n.º de ciclo distintos; un tratamiento sin n.º no se cuenta", (p) => { const c = deriveCardio(p); return c.dap === "Sí" && c.cyclesKnown ? c.cycles : ""; }],
    ["dap_drogas", "Drogas usadas para el DAP", "Drogas distintas registradas en los eventos con ductus", (p) => deriveCardio(p).drugs.join("; ")],
    ["dap_cierre_invasivo", "Cierre invasivo del DAP", "Ligadura quirúrgica o cierre percutáneo registrado en algún evento", (p) => deriveCardio(p).invasive],
    ["funcion_ventricular_alterada", "Alteración de la función ventricular", "Algún evento con función ventricular alterada", (p) => deriveCardio(p).ventDysf],
    ["htp", "Hipertensión pulmonar (alguna vez)", "Algún evento con HTP", (p) => deriveCardio(p).htp],
    ["dva", "Drogas vasoactivas (alguna vez)", "Algún evento que requirió DVA (los días no se calculan, D19)", (p) => deriveCardio(p).dva],
    ["ecografias_cerebrales", "Ecografías cerebrales (n)", "Estudios de neuroimagen de tipo ecografía", (p) => { const n = deriveNeuroImaging(p); return n.count ? n.usCount : ""; }],
    ["rmn_cerebrales", "Resonancias magnéticas (n)", "Estudios de neuroimagen de tipo RMN", (p) => { const n = deriveNeuroImaging(p); return n.count ? n.mriCount : ""; }],
    ["tac_craneo", "Tomografías de cráneo (n)", "Estudios de neuroimagen de tipo TAC (el hallazgo es texto libre y no se exporta)", (p) => { const n = deriveNeuroImaging(p); return n.count ? n.ctCount : ""; }],
    ["peor_ecografia", "Peor hallazgo ecográfico", "Mayor rango entre las ecografías: HIV IV > III > II > I > LPV > otro > sin hallazgos; «Pendiente» no cuenta", (p) => deriveNeuroImaging(p).worstUs],
    ["peor_rmn", "Peor hallazgo en RMN", "Hemorragia parenquimatosa > LMPV quística > LMPV focal > otra lesión > sin hallazgos; «Pendiente» no cuenta", (p) => deriveNeuroImaging(p).worstMri],
    ["hiv", "HIV (alguna ecografía)", "Alguna ecografía con HIV; «No» solo con al menos una ecografía informada", (p) => deriveNeuroImaging(p).hiv],
    ["hiv_grave", "HIV grado III–IV", "Alguna ecografía con HIV grado III o IV", (p) => deriveNeuroImaging(p).hivSevere],
    ["lpv", "Leucomalacia periventricular", "Alguna ecografía con LPV o RMN con LMPV", (p) => deriveNeuroImaging(p).lpv],
    ["estudios_electrofisiologicos", "Estudios electrofisiológicos (n)", "EEG, EEGa y VideoEEG de la cronología neurológica", (p) => deriveElectro(p).count || ""],
    ["crisis_electricas", "Crisis eléctricas (algún estudio)", "Algún EEG, EEGa o VideoEEG con crisis eléctricas; «No» solo con al menos un estudio informado («Pendiente» no cuenta)", (p) => deriveElectro(p).seizures],
    // Sin observaciones: son texto libre y podrían identificar en la exportación anonimizada.
    ["diagnosticos_por_sistema", "Diagnósticos por sistema (internación)", "Diagnósticos agregados en las pestañas de hospitalización",
      (p) => systemDiagnoses(p).map((g) => g.items.map((r) => `${g.system}: ${sysDxText(r)}`).join("; ")).join("; ")],
    ["estadia_dias", "Días de internación", "Ingreso a egreso (o a la fecha de corte)", (p) => getPatientStayDays(p)],
    ["estado", "Estado", "Internado, egresado o fallecido", (p) => p.status || ""]
  ];

  // Identificatorios que no salen en la exportación pseudonimizada.
  const IDENTIFYING = ["hc", "caseNumber", "rnDni", "motherName", "motherDni", "fatherName", "birthTime", "idBand",
    // Texto libre de la hipotermia: podría identificar.
    "neuro.hypoStopReason", "neuro.rewarmingDetail",
    // Texto libre de las pesquisas.
    "screenFeiNote", "screenOeaNote", "screenAbrNote"];

  function buildExportTable(patients, opts) {
    const anon = !!(opts && opts.anon);
    const S = schemaRef();
    const fields = exportFields().filter(({ f }) => !(anon && IDENTIFYING.includes(f.key)));
    const head = anon ? [["codigo_anon", "Código pseudonimizado"]] : [["id", "ID NeoSalud"], ["nombre", "Nombre"]];
    const headers = head.concat(fields.map(({ f }) => [f.key, f.label]), DERIVED_COLUMNS.map(([k, lab]) => [k, lab]));
    const cell = (v) => (Array.isArray(v) ? v.join("; ") : v === undefined || v === null ? "" : v);
    const rows = patients.map((p, idx) => {
      const lead = anon ? [`ANON-${String(idx + 1).padStart(4, "0")}`] : [p.id, p.fullName || ""];
      const prim = fields.map(({ f, sec }) => {
        if (!sectionApplies(p, sec.applies, sec) || (S && !S.conditionMet(p, f))) return "NA";
        const v = cell(S ? S.readField(p, f) : "");
        if (f.type !== "date" || !v) return v;
        return anon ? `${String(v).slice(5, 7)}/${String(v).slice(0, 4)}` : fmtDate(v);
      });
      return lead.concat(prim, DERIVED_COLUMNS.map((d) => cell(d[3](p))));
    });
    return { headers, rows, derived: DERIVED_COLUMNS.map(([key, label, rule]) => ({ key, label, rule })) };
  }

  function toCsv(table) {
    const q = (v) => {
      const s = String(v);
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return "﻿" + [table.headers.map((h) => h[0])].concat(table.rows).map((r) => r.map(q).join(";")).join("\n");
  }

  function generateAdmissionDraft(p, templates) {
    const a = p.admission;
    const size = calcBirthSize(p);
    const crib = calcCrib2(p.gaWeeks, p.birthWeight, p.sex, a.tempC, a.gasBe);
    const neo = calcNeocosur(p);
    const htn = hypertensiveDisorders(p);
    const kaiser = calcKaiserFor(p);
    const ga = num(p.gaWeeks);

    let transitionText = "";
    if (!a.apgar1 && !a.apgar5 && !a.resuscitation) {
      transitionText = "No se consignaron las condiciones de la transición ni las maniobras de reanimación.";
    } else {
      const apgarTxt = `Apgar ${valOrMissing(a.apgar1)} / ${valOrMissing(a.apgar5)}${a.apgar10 !== "" && a.apgar10 !== undefined ? ` / ${a.apgar10}` : ""}.`;
      if (a.resuscitation === "Sí") {
        const steps = [];
        if (a.vppi === "Sí") steps.push("VPPI");
        if (a.drCpap === "Sí") steps.push("CPAP");
        if (a.intubation === "Sí") steps.push("TET");
        if (a.chestCompressions === "Sí") steps.push("masaje cardíaco");
        if (a.adrenaline === "Sí") steps.push(`adrenalina (${valOrMissing(a.adrenalineDoses, "dosis")})`);
        if (a.drSurfactant === "Sí") steps.push("surfactante");
        transitionText = `${apgarTxt} Requirió reanimación neonatal (${steps.length ? steps.join(", ") : "detalle no consignado"}; FiO2 máxima: ${valOrMissing(a.maxO2Delivery, "%")}).`;
      } else if (a.resuscitation === "No") {
        transitionText = `${apgarTxt} No requirió reanimación.`;
      } else {
        transitionText = `${apgarTxt} Reanimación: Sin responder.`;
      }
    }
    if (a.bloodGas === "Sí") {
      const sample = a.gasSample === "Punción" ? `punción ${String(a.gasPuncture || "sin responder").toLowerCase()}` : a.gasSample === "Cordón" ? "cordón" : "";
      transitionText += ` Gases${sample ? ` (${sample})` : ""}: pH ${valOrMissing(a.gasPh)}, HCO3 ${valOrMissing(a.gasHco3)}, EB ${valOrMissing(a.gasBe)}.`;
    }

    const f = size.refs.fenton;
    const ig = size.refs.intergrowth;
    const sizeTxt = [
      `Fenton 2025: ${f.classification || "no calculable"} · ${growthLine("peso", f.weight)} · ${growthLine("talla", f.length)} · ${growthLine("PC", f.hc)}.`,
      `Intergrowth-21st: ${ig.classification || "no calculable"} · ${growthLine("peso", ig.weight)} · ${growthLine("talla", ig.length)} · ${growthLine("PC", ig.hc)}.`
    ];

    const parity = a.parity === "Multipara" ? `multípara, ${valOrMissing(a.parityDetail)}` : fieldText(p, "parity").toLowerCase();
    const maternal = [
      `Edad materna: ${valOrMissing(a.maternalAge, "años")} · Fórmula obstétrica: ${parity}.`,
      `Controles prenatales: ${fieldText(p, "prenatalCare")} · Corticoides antenatales: ${fieldText(p, "antenatalSteroids")} · Sulfato de magnesio: ${fieldText(p, "mgso4")}.`,
      `Patologías obstétricas: ${obstetricText(p)}`,
      htn.value ? `Trastornos hipertensivos del embarazo: ${htn.value}${htn.items.length ? ` (${htn.items.join("; ")})` : ""}.` : "",
      `Serologías y tamizajes: ${serologyText(p)}.`,
      `Medicación materna: ${fieldText(p, "maternalMeds")}.`
    ];

    const birth = [
      [birthNarrative(p), `Bolsa rota: ${valOrMissing(a.rpoHours, "h")} · Temperatura materna máxima: ${valOrMissing(a.maternalMaxTemp, "°C")} · Antibióticos intraparto: ${fieldText(p, "maternalAbx")}.`].filter(Boolean).join(" "),
      transitionText
    ];

    // Sin códigos (docs/15 PED-54): quedan en la ficha y en la exportación.
    const dxLines = (a.diagnoses || []).length
      ? a.diagnoses.map((c, idx) => `${idx + 1}. ${idx === 0 ? "[Principal] " : ""}${dxInfo(p, c).label}`).join("\n")
      : "1. Sin diagnósticos consignados.";

    // Indicaciones: modelo base + complementos elegidos + sugerencias automáticas.
    const plan = resolveIndications(p, templates);
    const ind = plan.base
      ? [plan.base, ...plan.addons].flatMap((t) => String(t.text || "").split("\n").map((x) => x.trim()).filter(Boolean))
      : [
        `Ingreso a nivel de cuidados ${levelName(p.sector) || "(sin asignar)"} en incubadora / servocuna con control térmico.`,
        "Monitorización multiparamétrica continua (FC, FR, SatO2).",
        ga === null
          ? "Soporte y controles según evaluación clínica (edad gestacional sin registrar)."
          : ga < 32
            ? "Soporte respiratorio no invasivo/invasivo según protocolo de prematurez y control gasométrico."
            : "Control clínico evolutivo de signos vitales y glucemia según protocolo."
      ];
    const sug = [];
    if (kaiser.ready && kaiser.posterior !== null && kaiser.posterior >= 1) sug.push(`Kaiser (riesgo posterior ${dec(kaiser.posterior)}/1000): ${kaiser.recommendation}`);
    if (fieldIs(p, "chagas", "Reactiva")) sug.push("Madre con serología reactiva para Chagas: solicitar micrométodo (parasitológico directo) al RN.");
    if (fieldIs(p, "vdrl", "Reactiva")) sug.push("Madre con VDRL reactiva: VDRL del RN y evaluación de sífilis congénita.");
    if (fieldIs(p, "hivSerology", "Reactiva")) sug.push("Madre con HIV reactivo: iniciar profilaxis antirretroviral del RN según protocolo.");
    if (fieldIs(p, "hbsag", "Reactiva")) sug.push("Madre con HBsAg reactivo: gammaglobulina anti-hepatitis B y vacuna en las primeras 12 h.");
    if (fieldIs(p, "hcv", "Reactiva")) sug.push("Madre con HCV reactivo: seguimiento del RN (ARN-VHC a los 2–6 meses o anti-VHC a los 18 meses).");
    if (fieldIs(p, "cmv", "IgG + / IgM +")) sug.push("CMV materno IgG+/IgM+: PCR para CMV en orina o saliva del RN en las primeras 3 semanas.");
    if (fieldIs(p, "toxo", "IgM reactiva (sospecha de infección aguda)")) sug.push("Toxoplasmosis materna aguda sospechada: evaluación del RN (serología y fondo de ojo).");

    const scores = [];
    if (crib.applicable) scores.push(crib.ready ? `Score CRIB II: ${crib.score} puntos (${crib.level}).` : `Score CRIB II: no calculable, falta ${crib.missing.join(", ")}.`);
    for (const n of [neo.mort, neo.hic]) {
      if (!n.applicable) continue;
      scores.push(n.result
        ? `${n.title}: ${n.result} (calculado en neocosur.org).`
        : `${n.title}: pendiente de cálculo en neocosur.org${n.missing.length ? `; falta ${n.missing.join(", ").toLowerCase()}` : ""}.`);
    }
    if (kaiser.applicable) {
      scores.push(kaiser.ready
        ? `Calculadora Kaiser (${kaiser.version}): riesgo al nacer ${dec(kaiser.riskBirth)}/1000${kaiser.posterior !== null ? ` · posterior al examen (${kaiser.examStatus.toLowerCase()}) ${dec(kaiser.posterior)}/1000` : ""}.`
        : `Calculadora Kaiser: no calculable, falta ${kaiser.missing.join(", ")}.`);
    }

    return compactLines([
      "INGRESO · UNIDAD DE NEONATOLOGÍA",
      "================================================================",
      `Paciente: ${p.fullName}          ID: ${p.id}          HC: ${valOrMissing(p.hc)}`,
      `Sexo: ${sexLabel(p.sex)}   DNI RN: ${a.dniStatus === "Con DNI" ? valOrMissing(a.rnDni) : fieldText(p, "dniStatus")}   Madre: ${valOrMissing(p.motherName)} (DNI ${valOrMissing(p.motherDni)})`,
      `Nacimiento: ${valOrMissing(fmtDate(p.birthDate))} ${valOrMissing(p.birthTime)}   Ingreso: ${valOrMissing(fmtDate(p.admitDate))}`,
      "",
      "1. ANTECEDENTES MATERNOS",
      ...maternal,
      "",
      "2. PARTO Y RECEPCIÓN",
      ...birth,
      "",
      "3. ANAMNESIS",
      `Recién nacido de sexo ${sexLabel(p.sex).toLowerCase()}, edad gestacional ${ga === null ? "sin responder" : fmtGa(p.gaWeeks, p.gaDays) + " semanas"}, peso al nacer ${fmtWeight(p.birthWeight)}, talla ${valOrMissing(p.birthLength, "cm")}, PC ${valOrMissing(p.birthHc, "cm")}.`,
      ...sizeTxt,
      ...scores,
      "",
      "4. EXAMEN FÍSICO DE INGRESO",
      `Temperatura: ${valOrMissing(a.tempC, "°C")} · Peso: ${fmtWeight(p.birthWeight)} · Talla: ${valOrMissing(p.birthLength, "cm")} · PC: ${valOrMissing(p.birthHc, "cm")}`,
      "Estado general y piel: _____",
      "Respiratorio: _____",
      "Cardiovascular: _____",
      "Abdomen: _____",
      "Neurológico: _____",
      "Genitales: _____",
      "",
      "5. DIAGNÓSTICOS DE INGRESO",
      dxLines,
      "",
      `6. INDICACIONES DE INGRESO${plan.base ? ` · ${[plan.base.name, ...plan.addons.map((t) => t.name)].join(" + ")}` : ""}`,
      ...numberIndications(ind),
      ...(sug.length ? ["", "Sugerencias automáticas (revisar):", ...sug.map((t) => `- ${t}`)] : []),
      "",
      "----------------------------------------------------------------",
      "Borrador generado por la aplicación. Requiere revisión y validación médica antes de archivarse en la ficha."
    ]);
  }

  // Hoja de indicaciones en Word (docs/12 PED-21, D23): la sección «6. INDICACIONES» del documento de
  // ingreso, copiada tal cual (dato único). No interpreta, no reordena ni calcula. El Excel y el PDF
  // usan la hoja del servicio (xlsx.js). Sin documento o sin esa sección, no se arma: devuelve null.
  // doc = { text, signed, signedBy, signedAt } (signedAt ya formateado para leer).
  function indicationsSection(text) {
    const lines = String(text || "").split("\n");
    const start = lines.findIndex((l) => /^6\.\s*INDICACIONES/.test(l));
    if (start < 0) return null;
    let end = lines.findIndex((l, i) => i > start && /^-{10,}\s*$/.test(l));
    if (end < 0) end = lines.length;
    const body = lines.slice(start, end);
    while (body.length && !body[body.length - 1].trim()) body.pop();
    return body;
  }
  // Diagnósticos del documento de ingreso, sin número, «[Principal]» ni códigos. Salen del texto y no de
  // la ficha: si el ingreso está firmado, la hoja dice lo mismo que se firmó.
  function admissionDiagnoses(text) {
    const lines = String(text || "").split("\n");
    const start = lines.findIndex((l) => /^5\.\s*DIAGNÓSTICOS DE INGRESO/.test(l));
    if (start < 0) return [];
    const out = [];
    for (const l of lines.slice(start + 1)) {
      if (/^6\.\s*INDICACIONES/.test(l)) break;
      const t = l.replace(/^\s*\d+\.\s*/, "").replace(/^\[Principal\]\s*/, "").replace(/ · SNOMED CT .*$/, "").trim();
      if (t && !/^Sin diagnósticos consignados/.test(t)) out.push(t);
    }
    return out;
  }
  function indicationsSheetText(head, doc) {
    if (!doc || !doc.text) return null;
    const section = indicationsSection(doc.text);
    if (!section) return null;
    const origin = doc.signed
      ? `Tomado del ingreso firmado${doc.signedAt ? ` el ${doc.signedAt}` : ""}${doc.signedBy ? ` por ${doc.signedBy}` : ""}.`
      : "Tomado del borrador del ingreso, sin validar.";
    return [
      "HOJA DE INDICACIONES DE INGRESO · UNIDAD DE NEONATOLOGÍA",
      ...(doc.signed ? [] : ["BORRADOR · SIN VALIDAR"]),
      "================================================================",
      ...head,
      origin,
      "",
      ...section,
      "",
      "----------------------------------------------------------------",
      "Indicó (firma y sello): ____________________",
      "Recibió enfermería (firma y hora): ____________________",
      "Farmacia (firma y hora): ____________________",
    ].join("\n");
  }
  function indicationsSheet(p) {
    const draft = p.admissionDraft || {};
    const head = [
      `Paciente: ${p.fullName} | ID: ${p.id} | HC: ${valOrMissing(p.hc)} | Sexo: ${sexLabel(p.sex)}`,
      `EG: ${fmtGa(p.gaWeeks, p.gaDays)}${num(p.gaWeeks) !== null ? " sem" : ""} | Peso al nacer: ${fmtWeight(p.birthWeight)} | Ingreso: ${valOrMissing(fmtDate(p.admitDate))}`,
    ];
    return indicationsSheetText(head, {
      text: draft.text,
      signed: !!draft.validated,
      signedBy: draft.validatedBy,
      signedAt: draft.validatedAt ? fmtDate(draft.validatedAt) : "",
    });
  }

  // Punto 3 de la epicrisis (PED-17): con ingreso firmado, su texto de las secciones 1 a 5 tal cual
  // (sin «6. INDICACIONES»; solo se renumeran los títulos como 3.1…3.5). Sin ingreso firmado, o si su
  // texto ya no tiene esos títulos, un párrafo con frases fijas armado con los datos (no IA, ADR-001):
  // lo no registrado dice «sin responder».
  function admissionNarrative(p) {
    const draft = p.admissionDraft || {};
    if (draft.validated && draft.text) {
      const lines = String(draft.text).split("\n");
      // Solo se renumeran los cinco títulos exactos del ingreso; cualquier otra línea numerada (los
      // diagnósticos «2. P22.0 …» o lo que el médico haya escrito) queda tal cual.
      const TITLES = ["ANTECEDENTES MATERNOS", "PARTO Y RECEPCIÓN", "ANAMNESIS", "EXAMEN FÍSICO DE INGRESO", "DIAGNÓSTICOS DE INGRESO"];
      const titleAt = (l) => TITLES.findIndex((t, i) => l === `${i + 1}. ${t}` || l.startsWith(`${i + 1}. ${t} `));
      const start = lines.findIndex((l) => titleAt(l) === 0);
      const end = lines.findIndex((l) => /^6\.\s*INDICACIONES/.test(l));
      if (start >= 0 && end > start) {
        const body = lines.slice(start, end).map((l) => (titleAt(l) >= 0 ? l.replace(/^([1-5])\.\s+/, "3.$1 ") : l));
        while (body.length && !body[body.length - 1].trim()) body.pop();
        return { source: "ingreso", lines: [`Tomado del ingreso firmado${draft.validatedAt ? ` el ${fmtDate(draft.validatedAt)}` : ""}${draft.validatedBy ? ` por ${draft.validatedBy}` : ""}.`, "", ...body] };
      }
    }
    const a = p.admission || {};
    const lower = (v) => String(v).charAt(0).toLowerCase() + String(v).slice(1);
    const ga = num(p.gaWeeks);
    const sex = p.sex ? `de sexo ${sexLabel(p.sex).toLowerCase()}` : "de sexo sin responder";
    const birth = a.deliveryType ? `nace por ${lower(a.deliveryType)}` : "nace por parto de tipo sin responder";
    const gaTxt = ga === null ? "con edad gestacional sin responder" : `a las ${fmtGa(p.gaWeeks, p.gaDays)} semanas`;
    const bw = num(p.birthWeight) === null ? "peso al nacer sin responder" : `peso de ${fmtWeight(p.birthWeight)}`;
    const out = [`Paciente ${sex} que ${birth} ${gaTxt}, con ${bw}.`];
    if (a.resuscitation === "Sí") {
      const done = [["vppi", "VPP"], ["drCpap", "CPAP"], ["intubation", "intubación endotraqueal"], ["chestCompressions", "masaje cardíaco"],
        ["adrenaline", `adrenalina${num(a.adrenalineDoses) !== null ? ` (${a.adrenalineDoses} dosis)` : ""}`],
        ["drSurfactant", "surfactante"]].filter(([k]) => a[k] === "Sí").map(([, t]) => t);
      out.push(`Requiere reanimación en sala de partos${done.length ? ` con ${done.join(", ")}` : " (maniobras sin responder)"}.`);
    } else if (a.resuscitation === "No") out.push("No requiere reanimación en sala de partos.");
    else out.push("Reanimación en sala de partos: sin responder.");
    const ap1 = num(a.apgar1), ap5 = num(a.apgar5);
    out.push(ap1 === null && ap5 === null ? "Apgar: sin responder." : `Apgar ${ap1 === null ? "sin responder" : ap1}/${ap5 === null ? "sin responder" : ap5}.`);
    const admDx = a.diagnoses || [];
    out.push(admDx.length
      ? `Ingresa a la unidad por ${lookupDx(admDx[0], p)}${admDx.length > 1 ? `; otros diagnósticos de ingreso: ${admDx.slice(1).map((c) => lookupDx(c, p)).join("; ")}` : ""}.`
      : "Motivo de ingreso: sin responder.");
    return { source: "datos", lines: [out.join(" ")] };
  }

  // PED-19: el paciente tal como estaba a la fecha de corte. Se descartan los registros con fecha
  // posterior (los migrados sin fecha se conservan) y la estadía se cuenta hasta el corte. No toca el
  // paciente real: es una copia para armar el documento.
  function patientAtCut(p, cutDate) {
    const hosp = {};
    const after = (d) => !!d && String(d).slice(0, 10) > cutDate;
    for (const [k, v] of Object.entries(p.hosp || {})) {
      if (!Array.isArray(v)) { hosp[k] = v; continue; }
      hosp[k] = v.filter((e) => !(e && typeof e === "object" && (after(e.date) || after(e.insertDate))))
        // Un catéter retirado después del corte seguía colocado a esa fecha.
        .map((e) => (e && typeof e === "object" && after(e.removeDate) ? Object.assign({}, e, { removeDate: "", removeDay: "" }) : e));
    }
    return Object.assign({}, p, { hosp, dischargeDate: cutDate, discharge: {} });
  }

  // Suplementos con día de inicio (docs/13 PED-25): solo los registrados; sin ninguno, lo dice.
  const SUPPLEMENTS = [["ironDay", "hierro"], ["vitDDay", "vitamina D"], ["zincDay", "zinc"], ["vitAcdDay", "vitaminas A-C-D"], ["phosphateDay", "fosfato"], ["calciumDay", "calcio"]];
  function supplementsLine(h) {
    const got = SUPPLEMENTS.filter(([k]) => num((h || {})[k]) !== null).map(([k, lab]) => `${lab} (DDV ${num(h[k])})`);
    return got.length ? `Suplementos: ${got.join(", ")}.` : "Suplementos: sin inicio registrado.";
  }

  // Resumen de internación sin alta (PED-19): el mismo armado de la epicrisis al corte, sin egreso.
  function generateInternmentSummary(p, cutDate) {
    return generateEpicrisisDraft(p, { cutDate });
  }

  // ---------------------------------------------------------------------------
  // Epicrisis concisa (docs/16 PED-57): solo lo positivo registrado. No sale lo que está sin responder
  // ni lo contestado «No»; un apartado sin nada no se escribe y los demás se numeran corridos. Los
  // resultados de estudios, pesquisas, vacunas y serologías salen aunque sean normales: son datos.
  // Lo que falta se ve en la pantalla (pestañas y aviso de la epicrisis), no en el documento.
  // ---------------------------------------------------------------------------
  const NEGATIVE = /^(no|ningun[oa]|sin patología|no aplica\b.*|no consignado|desconocid[oa]|no se solicitaron otras)$/i;
  // Valor para el documento: vacío si no hay dato o si es un «No».
  function positiveText(p, key) {
    const t = String(fieldText(p, key, "")).trim();
    return NEGATIVE.test(t) ? "" : t;
  }

  // Quita de una línea del ingreso firmado lo que la aplicación marcó como sin dato («Edad materna: Sin
  // responder ·», «Abdomen: _____»). Devuelve null si no queda nada. Solo toca las marcas de la
  // aplicación: «sin responder a estímulos», escrito por el médico, queda tal cual.
  function dropUnanswered(line) {
    if (/^(Score CRIB II: no calculable|Calculadora Kaiser: no calculable|Neocosur · .*: pendiente de cálculo|1\. Sin diagnósticos consignados)/.test(line)) return null;
    const M = "(?:Sin responder|_____)";
    let t = line
      .replace(/^No se consignaron las condiciones de la transición ni las maniobras de reanimación\.\s*/, "")
      .replace(/^(Fenton 2025|Intergrowth-21st): no calculable/, "$1: Sin responder")
      .replace(/\b(peso|talla|PC) sin dato/g, "$1 Sin responder")
      .replace(/(Fórmula obstétrica:|Corioamnionitis clínica:|histológica:|de sexo|edad gestacional|\(punción|\(tipo) sin responder/g, "$1 Sin responder")
      .replace(" (detalle no consignado;", " (")
      // Apgar con un valor faltante: se dice de qué minuto es cada uno, para que 5/—/8 no se lea 5/8.
      .replace(/Apgar (Sin responder|\d+) \/ (Sin responder|\d+)(?: \/ (\d+))?\./, (all, a1, a5, a10) => {
        if (/^\d+$/.test(a1) && /^\d+$/.test(a5)) return all;
        const got = [["1 min", a1], ["5 min", a5], ["10 min", a10]].filter(([, v]) => /^\d+$/.test(v || ""));
        return got.length ? `Apgar: ${got.map(([m, v]) => `${v} (${m})`).join(", ")}.` : "";
      });
    if (!new RegExp(M).test(t)) return t.trim() ? t : null;
    const clause = `[^·;,.():/]*:?\\s*${M}`;
    for (let prev = ""; prev !== t;) {
      prev = t;
      t = t
        .replace(new RegExp(`\\s*[·;,/]\\s*${clause}(?=\\s*(?:[·;,.)]|$))`, "g"), "")
        .replace(new RegExp(`\\s*\\(\\s*${clause}\\s*\\)`, "g"), "")
        .replace(new RegExp(`(^|[.:(]\\s*)${clause}\\s*[·;,/]\\s*`), "$1")
        .replace(new RegExp(`(^|\\.\\s+)[^·;,./]*${M}(?:\\.|$)`), "$1");
    }
    t = t.replace(/\(\s+/g, "(").replace(/\s{2,}/g, " ").replace(/\s+\./g, ".").trim();
    if (!t || /^[^:]+:$/.test(t)) return null;
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  // Motivo de ingreso. Con ingreso firmado, su texto (PED-17) sin lo que quedó sin dato; sin firmar, las
  // frases fijas con lo registrado. «§» es el número del apartado, que se conoce al armar el documento.
  function conciseAdmission(p) {
    const nar = admissionNarrative(p);
    if (nar.source === "ingreso") {
      const [head, , ...body] = nar.lines;
      const kept = body.map((l) => (l.trim() ? dropUnanswered(l) : "")).filter((l) => l !== null);
      // Un subtítulo sin contenido no se escribe.
      const isTitle = (l) => /^3\.\d [A-ZÁÉÍÓÚÑ ]{6,}/.test(l || "");
      const out = kept.filter((l, i) => !isTitle(l) || kept.slice(i + 1).find((x) => x.trim()) && !isTitle(kept.slice(i + 1).find((x) => x.trim())));
      const cut = body.some((l) => l.trim() && !kept.includes(l));
      return { source: "ingreso", lines: [`${head}${cut ? " Se omite lo que no tenía dato." : ""}`, "", ...out.map((l) => l.replace(/^3\.(\d )/, "§.$1"))] };
    }
    const a = p.admission || {};
    const delivery = a.deliveryType ? ` por ${/^Vaginal/.test(a.deliveryType) ? "parto " : ""}${a.deliveryType.charAt(0).toLowerCase()}${a.deliveryType.slice(1)}` : "";
    const ga = num(p.gaWeeks) === null ? "" : ` a las ${fmtGa(p.gaWeeks, p.gaDays)} semanas`;
    const bw = num(p.birthWeight) === null ? "" : `, con peso de ${fmtWeight(p.birthWeight)}`;
    const out = [];
    if (delivery || ga || bw) out.push(`Paciente${p.sex ? ` de sexo ${sexLabel(p.sex).toLowerCase()}` : ""} que nace${delivery}${ga}${bw}.`);
    if (a.resuscitation === "Sí") {
      const done = [["vppi", "VPP"], ["drCpap", "CPAP"], ["intubation", "intubación endotraqueal"], ["chestCompressions", "masaje cardíaco"],
        ["adrenaline", `adrenalina${num(a.adrenalineDoses) !== null ? ` (${a.adrenalineDoses} dosis)` : ""}`],
        ["drSurfactant", "surfactante"]].filter(([k]) => a[k] === "Sí").map(([, t]) => t);
      out.push(`Requiere reanimación en sala de partos${done.length ? ` con ${joinY(done)}` : ""}.`);
    }
    const apgar = [["1 min", num(a.apgar1)], ["5 min", num(a.apgar5)], ["10 min", num(a.apgar10)]].filter(([, v]) => v !== null);
    if (apgar.length) out.push(apgar.length > 1 && apgar[1][0] === "5 min" ? `Apgar ${apgar.map(([, v]) => v).join("/")}.` : `Apgar: ${apgar.map(([m, v]) => `${v} (${m})`).join(", ")}.`);
    const dx = a.diagnoses || [];
    if (dx.length) out.push(`Ingresa a la unidad por ${lookupDx(dx[0], p)}${dx.length > 1 ? `; otros diagnósticos de ingreso: ${dx.slice(1).map((c) => lookupDx(c, p)).join("; ")}` : ""}.`);
    return { source: "datos", lines: out.length ? [out.join(" ")] : [] };
  }

  // Antecedentes perinatales. El ingreso firmado ya los trae: con él, acá va solo lo que ese texto no
  // lleva y lo que cambió en la ficha después de la firma (una serología que llegó más tarde).
  const NOT_IN_ADMISSION = ["substanceUse", "veganDiet", "cordClamping"];
  function concisePerinatal(p, copied) {
    const S = schemaRef();
    if (!S) return [];
    const snap = (copied && p.admissionDraft && p.admissionDraft.snapshot) || null;
    const pairs = S.ADMISSION_SECTIONS.filter((sec) => ["embarazo", "serologias", "parto"].includes(sec.id)).flatMap((sec) => sec.fields)
      .filter((f) => S.conditionMet(p, f) && positiveText(p, f.key))
      .filter((f) => !snap || NOT_IN_ADMISSION.includes(f.key) || snap[f.key] !== String(S.readField(p, f)))
      .map((f) => [f.label, positiveText(p, f.key)]);
    if (!pairs.length) return [];
    return [...(snap ? ["Además de lo que figura en el ingreso firmado:"] : []), twoColumnTable(pairs)];
  }

  // Medicación e indicaciones al alta: las mismas líneas en la epicrisis y en la hoja para la familia.
  function dischargeInstructions(p) {
    const d = p.discharge || {};
    const block = (label, text) => {
      const lines = String(text || "").split("\n").map((l) => l.trim()).filter(Boolean);
      return lines.length > 1 ? [`${label}:`, ...lines.map((l) => (/^[-•]\s/.test(l) ? l : `- ${l}`))] : lines.length ? [`${label}: ${lines[0]}`] : [];
    };
    return [...block("Medicación", d.requiresMeds === "No" ? "no requiere." : d.medications), ...block("Indicaciones", d.indications)];
  }

  // Las frases de neurología (PED-30) sin las partes que dicen «sin responder».
  const quiet = (t) => t
    .replace(/ \((?:duración|motivo): sin responder\)/g, "")
    .replace(": Sí (anticonvulsivantes: sin responder)", "")
    .replace(/; (?:fármaco que queda|recalentamiento|tratamiento): sin responder/g, "")
    .replace(/ \(sin fecha\)/g, "").replace(/: resultado sin responder/g, "").replace(", cantidad sin responder", "")
    .replace(/\(punciones evacuadoras: (?:sin responder|no|desconocido|no aplica|no consignado)(?:; )?/, "(").replace(" ()", "");

  function conciseEpicrisis(p) {
    const h = p.hosp || {};
    const d = p.discharge || {};
    const yes = (k) => fieldIs(p, k, "Sí");
    const val = (k) => positiveText(p, k);
    const got = (v) => v !== "" && v !== null && v !== undefined;
    const detail = (xs, sep) => { const on = xs.filter(Boolean); return on.length ? ` (${on.join(sep || "; ")})` : ""; };
    const row = (xs) => xs.filter(Boolean).join(" | ");
    const sentence = (xs) => { const on = xs.filter(Boolean); return on.length ? `${on.join(". ")}.` : ""; };
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const sections = [];
    const add = (title, lines) => { const on = lines.filter(Boolean); if (on.length) sections.push([title, lines]); };
    const deceased = d.condition === "Fallecido";

    add("DATOS DEL PACIENTE Y DE LA HOSPITALIZACIÓN", [
      row([`Paciente: ${p.fullName}`, `ID: ${p.id}`, p.hc && `HC: ${p.hc}`, p.sex && `Sexo: ${sexLabel(p.sex)}`]),
      row([num(p.gaWeeks) !== null && `EG: ${fmtGa(p.gaWeeks, p.gaDays)} sem`, num(p.birthWeight) !== null && `Peso al nacer: ${fmtWeight(p.birthWeight)}`,
        (p.admitDate || p.birthDate) && `Estadía: ${plural(getPatientStayDays(p), "día", "días")}`]),
      row([p.admitDate && `Ingreso: ${fmtDate(p.admitDate)}`, d.date && `Egreso: ${fmtDate(d.date)}`, val("origin") && `Procedencia: ${val("origin")}`])
    ]);

    const adm = conciseAdmission(p);
    add("ANTECEDENTES PERINATALES", concisePerinatal(p, adm.source === "ingreso"));
    add("MOTIVO DE INGRESO Y EVOLUCIÓN INICIAL", adm.lines);

    // Respiratorio. Sin soporte (solo aire ambiente) no hay nada positivo para contar.
    const r = deriveRespiratory(p);
    const events = [...(h.respEvents || [])].sort((a, b) => a.day - b.day);
    const supported = events.some((e) => e.modality !== "AA");
    const days = [["O2", "o2"], ["cánula de bajo flujo", "cn"], ["cánula de alto flujo", "cnaf"], ["CPAP", "cpap"], ["VNI", "vni"], ["VMC", "vmc"], ["VAFO", "vafo"], ["iNO", "ino"]]
      .filter(([, k]) => r.totals[k] > 0).map(([lab, k]) => `${lab} ${r.totals[k]} d`);
    const jensen = val("dbpJensenConsigned");
    const grade = (t) => (/Grado \d/.exec(t || "") || [""])[0];
    add("EVOLUCIÓN RESPIRATORIA", [
      sentence([
        yes("sdr") && "Síndrome de dificultad respiratoria (membrana hialina)",
        (yes("surfactant") || num(h.surfactantDoses) > 0) && `Surfactante${detail([num(h.surfactantDoses) > 0 && `${h.surfactantDoses} dosis`, num(h.surfactantHours) !== null && `primera a ${dec(h.surfactantHours)} h de vida`, val("surfactantRoute")], ", ")}`,
        yes("pneumothorax") && `Neumotórax${yes("pneumoDrain") ? " con drenaje pleural" : ""}`
      ]),
      supported && days.length ? `Días acumulados: ${days.join(" · ")}${r.complete ? "" : " (cronología incompleta)"}.` : "",
      supported ? row([r.maxFio224 && `FiO2 máx primeras 24 h: ${r.maxFio224}%`, r.o2Day28 === "Sí" && "O2 al día 28: Sí", r.o2At36w === "Sí" && "O2 a las 36 sem: Sí"]) : "",
      supported ? `Secuencia de soporte: ${events.map((e) =>
        `día ${e.day}${e.precision === "Fecha y hora" && e.time ? ` (${e.time} h)` : ""}: ${[e.event && e.event.toLowerCase(), e.modality].filter(Boolean).join(" → ")}${e.fio2 ? `, FiO2 ${e.fio2}%` : ""}${e.flow ? `, ${dec(e.flow)} L/min` : ""}${e.ino === "Sí" ? `, con iNO${e.inoPpm ? ` ${e.inoPpm} ppm` : ""}` : ""}`).join("; ")}.` : "",
      r.hasDbp === true ? `Displasia broncopulmonar: Jensen ${r.jensen} | Bancalari ${r.bancalari}.` : "",
      // La consignada sale si suma algo: un grado que la cronología no da, o una que no coincide con ella.
      jensen && grade(jensen) !== (r.hasDbp === true ? grade(r.jensen) : "") ? `DBP consignada por el servicio: ${grade(jensen) ? "Jensen " : ""}${jensen}.` : ""
    ]);

    // Cardiovascular. Si el ecocardiograma no mostró nada positivo, se dice qué se descartó en él.
    const cv = deriveCardio(p);
    const cardioFacts = [["DAP", cv.dap], ["alteración de la función ventricular", cv.ventDysf], ["HTP", cv.htp]];
    const ruledOut = cardioFacts.some(([, v]) => v === "Sí") ? [] : cardioFacts.filter(([, v]) => v === "No").map(([lab]) => lab);
    const invasive = cv.invasive && !NEGATIVE.test(cv.invasive) ? cv.invasive.toLowerCase() : "";
    add("EVOLUCIÓN CARDIOVASCULAR", [sentence([
      yes("cardio.chd") && `Cardiopatía congénita${detail([(h.cardio || {}).chdDetail])}`,
      cv.echoCount > 0 && `Ecocardiogramas: ${cv.echoCount}${ruledOut.length ? ` (sin ${ruledOut.join(", sin ")})` : ""}`,
      cv.dap === "Sí" && `Ductus arterioso permeable${detail([
        cv.drugs.length && `tratamiento: ${cv.drugs.join(", ").toLowerCase()}${cv.cyclesKnown && cv.cycles ? `, ${plural(cv.cycles, "ciclo", "ciclos")}` : ""}`,
        invasive && `cierre invasivo: ${invasive}`])}`,
      cv.ventDysf === "Sí" && "Alteración de la función ventricular",
      cv.htp === "Sí" && "Hipertensión pulmonar",
      cv.dva === "Sí" && `Drogas vasoactivas${detail([cv.dvaDrugs.join(", ").toLowerCase()])}`
    ])]);

    // Infeccioso. Con serología materna reactiva, la conducta con el bebé sale siempre que esté respondida.
    const germ = h.earlySepsisGerm === "Otro (detallar)" ? h.earlySepsisGermOther || "otro germen" : h.earlySepsisGerm;
    const vertical = [["chagas", "Reactiva", "Chagas congénito", "chagasRn"], ["vdrl", "Reactiva", "Sífilis congénita", "syphilisRn"], ["hivSerology", "Reactiva", "Profilaxis HIV", "hivProphylaxis"],
      ["hbsag", "Reactiva", "Profilaxis hepatitis B", "hbvProphylaxis"], ["cmv", "IgG + / IgM +", "CMV congénito", "cmvRn"], ["hcv", "Reactiva", "Hepatitis C", "hcvRn"]]
      .filter(([k, v, , rn]) => fieldIs(p, k, v) && fieldText(p, rn, "")).map(([, , lab, rn]) => `${lab}: ${fieldText(p, rn)}`);
    const iaas = (h.iaasEpisodes || []).map((e) => `día ${e.day}: ${[e.syndrome || "infección", e.germ, [e.abx1, e.abx2, e.abx3].filter(Boolean).join(" + "), got(e.days) && `${e.days} d`].filter(Boolean).join(" · ")}`);
    add("EVOLUCIÓN INFECCIOSA", [
      yes("earlySepsis") ? `Sepsis precoz${detail([val("earlySepsisCulture"), germ], ", ")}.` : "",
      iaas.length ? `Infecciones asociadas a cuidados: ${iaas.join("; ")}.` : yes("iaas") ? "Infección asociada a cuidados." : "",
      yes("colonization") ? `Colonización sin infección${detail([h.colonizationDetail])}.` : "",
      vertical.length ? `Transmisión vertical: ${vertical.join(" · ")}.` : ""
    ]);

    const n = deriveNutrition(p);
    add("EVOLUCIÓN NUTRICIONAL Y GASTROINTESTINAL", [
      row([n.nptDays > 0 ? `Nutrición parenteral: ${plural(n.nptDays, "día", "días")}` : yes("npt") && "Nutrición parenteral: Sí",
        n.enteralStartDay !== null && `Inicio enteral: DDV ${n.enteralStartDay}`, n.day100cc !== null && `100 cc/kg/d: DDV ${n.day100cc}`,
        num(h.enteralFullDay) !== null && `Enteral completa: DDV ${h.enteralFullDay}`,
        n.fortificationDay !== null && `Fortificación: DDV ${n.fortificationDay}`, n.probioticsDay !== null && `Probióticos: DDV ${n.probioticsDay}`]),
      SUPPLEMENTS.some(([k]) => num(h[k]) !== null) ? supplementsLine(h) : "",
      num(h.minWeight) !== null ? `Peso mínimo: ${fmtWeight(h.minWeight)}${num(h.minWeightDay) !== null ? ` (DDV ${h.minWeightDay})` : ""}.` : "",
      sentence([
        yes("nec") && `Enterocolitis necrotizante${val("necStage") ? `, Bell ${val("necStage")}` : ""}${yes("necSurgery") ? `, con cirugía${detail([h.necSurgeryType, h.necSurgeryDate && fmtDate(h.necSurgeryDate)], ", ")}` : ""}`,
        yes("sip") && "Perforación intestinal espontánea",
        yes("b12Study") && `Vitamina B12 del RN${val("b12Value") ? `: ${val("b12Value")} pg/mL` : " estudiada"}${yes("b12Treatment") ? ", recibió tratamiento" : ""}`
      ])
    ]);

    const ni = deriveNeuroImaging(p);
    const worst = (v) => (/^(sin hallazgos|normal)$/i.test(v || "") ? ` (${v.toLowerCase()})` : v ? ` (peor hallazgo: ${v})` : "");
    const images = [ni.usCount && `${plural(ni.usCount, "ecografía cerebral", "ecografías cerebrales")}${worst(ni.worstUs)}`,
      ni.mriCount && `${ni.mriCount} RMN${worst(ni.worstMri)}`, ni.ctCount && `${ni.ctCount} TAC de cráneo`].filter(Boolean);
    const rop = deriveRopWorst(p);
    add("EVOLUCIÓN NEUROLÓGICA Y OFTALMOLÓGICA", [
      yes("neuro.apnea") ? "Apneas." : "",
      quiet(hypothermiaLine(p)), quiet(electroLine(p)), quiet(seizuresLine(p)),
      images.length ? `Neuroimagen: ${images.join("; ")}.` : "",
      yes("neuro.hydrocephalus") ? quiet(ventricularLine(p)) : "",
      (h.ropExams || []).length ? `ROP: ${rop.summary}.` : yes("ropScreening") ? "Evaluación de ROP realizada." : ""
    ]);

    // Hematología no estaba en la epicrisis: en una internación por ictericia es lo principal.
    const bili = [yes("phototherapy") && `fototerapia${val("phototherapyType") ? ` ${val("phototherapyType").toLowerCase()}` : ""}`,
      yes("exchangeTransfusion") && "exanguinotransfusión", yes("ivig") && "gammaglobulina EV"].filter(Boolean);
    add("EVOLUCIÓN HEMATOLÓGICA", [
      yes("hyperbili") ? `Hiperbilirrubinemia${bili.length ? ` tratada con ${joinY(bili)}` : ""}.` : "",
      row([val("rnBloodGroup") && `Grupo y factor del RN: ${val("rnBloodGroup")}`, val("motherBloodGroup") && `Grupo y factor de la madre: ${val("motherBloodGroup")}`, val("coombs") && `Coombs directo: ${val("coombs")}`]),
      (h.transfusions || []).length ? `Transfusiones: ${h.transfusions.length}.` : yes("transfusionNeeded") ? "Requirió transfusión." : "",
      yes("thrombocytopenia") ? "Trombocitopenia significativa." : ""
    ]);

    const c = deriveCatheters(p);
    const metab = deriveMetabolic(p);
    const access = [["access.cvu", "catéter venoso umbilical"], ["access.cau", "catéter arterial umbilical"], ["access.picc", "PICC"], ["access.cvc", "otro catéter venoso central"]].filter(([k]) => yes(k)).map(([, lab]) => lab);
    add("ACCESOS VASCULARES Y OTRAS TERAPIAS", [
      c.count ? `Catéteres centrales: ${c.count} (${plural(c.totalDays, "día-catéter", "días-catéter")}).` : access.length ? `Accesos vasculares: ${joinY(access)}.` : "",
      (h.surgeries || []).length ? `Procedimientos quirúrgicos: ${h.surgeries.map((x) => `día ${x.day}: ${x.procedure || "cirugía"}${detail([x.outcome])}`).join("; ")}.` : yes("surgeryDuring") ? "Cirugía durante la internación." : "",
      yes("otherProcedures") ? `Otros procedimientos: ${h.otherProceduresDetail ? String(h.otherProceduresDetail).trim().replace(/\.$/, "") : "Sí"}.` : "",
      metab.count && metab.summary ? `Alteraciones metabólicas: ${metab.summary}${metab.hypoIvTreated === "Sí" ? "; hipoglucemia con tratamiento EV" : ""}${metab.hyperInsulin === "Sí" ? "; hiperglucemia con insulina" : ""}.` : ""
    ]);

    if (deceased) {
      add("FALLECIMIENTO", [
        row(["Condición: Fallecido", d.date && `Fecha: ${fmtDate(d.date)}`, p.birthDate && d.date && `Días de vida: ${diffDays(p.birthDate, d.date)}`, val("deathPlace") && `Lugar: ${val("deathPlace")}`]),
        row([d.deathCause && `Causa básica: ${d.deathCause}`, d.deathImmediate && `Causa inmediata: ${d.deathImmediate}`, yes("autopsy") && "Autopsia: Sí"])
      ]);
    } else {
      const screens = [["endocrino-metabólica", "screenFei"], ["ampliada", "screenFeiExt"], ["EOA", "screenOea"], ["AABR", "screenAbr"], ["oximetría", "screenOximetry"], ["reflejo rojo", "screenRedReflex"]]
        .filter(([, k]) => val(k)).map(([lab, k]) => `${lab} ${val(k)}`);
      const vaccines = [["BCG", val("vacBcg") || d.vaccines], ["Hepatitis B", val("vacHbv")]].filter(([, v]) => v).map(([lab, v]) => `${lab} ${v}`);
      add("CONDICIÓN AL EGRESO", [
        row([d.condition && `Condición: ${fieldText(p, "condition")}${d.destination ? ` (${d.destination})` : ""}${d.condition === "Derivado a otra institución" && d.transferReason ? ` · Motivo: ${d.transferReason}` : ""}`, val("healthStatus") && `Estado: ${val("healthStatus")}`]),
        row([num(d.weightG) !== null && `Peso: ${fmtWeight(d.weightG)}`, num(d.lengthCm) !== null && `Talla: ${dec(d.lengthCm)} cm`, num(d.hcCm) !== null && `PC: ${dec(d.hcCm)} cm`]),
        row([val("feeding") && `Alimentación: ${val("feeding")}`, yes("homeO2") && `Oxígeno domiciliario: Sí${num(d.homeO2Flow) !== null ? ` (${dec(d.homeO2Flow)} L/min)` : ""}`]),
        screens.length ? `Pesquisas: ${screens.join(" · ")}.` : "",
        ...[["Pesquisa endocrino-metabólica", "screenFei"], ["EOA", "screenOea"], ["AABR", "screenAbr"]].filter(([, k]) => d[`${k}Date`] || d[`${k}Note`])
          .map(([lab, k]) => `${lab}${d[`${k}Date`] ? ` del ${fmtDate(d[`${k}Date`])}` : ""}${d[`${k}Note`] ? `: ${d[`${k}Note`]}` : ""}.`),
        vaccines.length ? `Vacunas: ${vaccines.join(" · ")}.` : ""
      ]);
    }

    const admDx = (p.admission || {}).diagnoses || [];
    const codes = d.diagnoses && d.diagnoses.length ? d.diagnoses : admDx;
    const bySystem = systemDiagnoses(p, codes.map((code) => dxInfo(p, code).cie));
    add("DIAGNÓSTICOS DE EGRESO", [
      ...codes.map((code, i) => `${i + 1}. ${lookupDx(code, p)}`),
      ...(bySystem.length ? ["Durante la internación, por sistema:", ...bySystem.map((g) => `- ${g.system}: ${g.items.map(sysDxText).join("; ")}.`)] : [])
    ]);
    add(deceased ? "INDICACIONES" : "TRATAMIENTO E INDICACIONES AL ALTA", deceased ? [d.indications || ""] : dischargeInstructions(p));

    return compactLines([
      "EPICRISIS NEONATAL · UNIDAD DE NEONATOLOGÍA",
      "================================================================",
      ...sections.flatMap(([title, lines], i) => [`${i + 1}. ${title}`,
        ...lines.filter((l, k) => l || (title === "MOTIVO DE INGRESO Y EVOLUCIÓN INICIAL" && k)).map((l) => l.replace(/^§/, String(i + 1))), ""]),
      "----------------------------------------------------------------",
      "Se informa solo lo positivo registrado en la ficha. Que un dato no figure no significa que se haya descartado.",
      "Borrador generado por la aplicación. Requiere revisión y validación médica antes de archivarse en la ficha."
    ]);
  }

  // Hoja «Indicaciones al alta» para entregar (docs/16 PED-58). Con la epicrisis firmada copia su
  // apartado de indicaciones, tal cual; sin firmar, sale de los campos del egreso y va marcada como
  // borrador. Sin nada escrito, o si falleció, no se arma: devuelve null.
  function dischargeSheet(p) {
    const d = p.discharge || {};
    const dr = p.epicrisisDraft || {};
    if (d.condition === "Fallecido") return null;
    let body = [];
    if (dr.validated) {
      const lines = String(dr.text || "").split("\n");
      const at = lines.findIndex((l) => /^\d+\.\s+TRATAMIENTO E INDICACIONES AL ALTA/.test(l));
      const end = lines.findIndex((l, i) => i > at && /^-{10,}\s*$/.test(l));
      if (at >= 0) body = lines.slice(at + 1, end < 0 ? undefined : end).filter((l) => l.trim());
    } else body = dischargeInstructions(p);
    if (!body.length) return null;
    const row = (xs) => xs.filter(Boolean).join(" | ");
    return compactLines([
      "INDICACIONES AL ALTA",
      ...(dr.validated ? [] : ["BORRADOR · SIN VALIDAR"]),
      "================================================================",
      row([`Paciente: ${p.fullName}`, p.hc && `HC: ${p.hc}`, p.birthDate && `Nacimiento: ${fmtDate(p.birthDate)}`]),
      row([d.date && `Fecha de egreso: ${fmtDate(d.date)}`, num(d.weightG) !== null && `Peso al egreso: ${fmtWeight(d.weightG)}`, positiveText(p, "feeding") && `Alimentación: ${positiveText(p, "feeding")}`]),
      "",
      ...body,
      "",
      "----------------------------------------------------------------",
      ...(dr.validated ? [`Tomado de la epicrisis firmada el ${fmtDate(dr.validatedAt)} por ${dr.validatedBy}.`] : []),
      "Firma y sello del médico: ______________________________"
    ]);
  }

  // Epicrisis: la concisa. El armado completo, con «sin responder», queda para el resumen de internación
  // (docs/16 P27) y para comparar con el producto hasta que tome la concisa (opts.complete, ver
  // odd/tasks/maqueta-epicrisis-concisa.md).
  function generateEpicrisisDraft(p0, opts) {
    const cutDate = opts && opts.cutDate;
    if (!cutDate && !(opts && opts.complete)) return conciseEpicrisis(p0);
    const p = cutDate ? patientAtCut(p0, cutDate) : p0;
    const r = deriveRespiratory(p);
    const n = deriveNutrition(p);
    const c = deriveCatheters(p);
    const metab = deriveMetabolic(p);
    const ni = deriveNeuroImaging(p);
    const cv = deriveCardio(p);
    const cardioTxt = cv.count
      ? [`Ecocardiogramas: ${cv.echoCount}`,
        `DAP: ${cv.dap || "sin responder"}${cv.dap === "Sí" ? ` (tratamiento: ${cv.drugs.length ? cv.drugs.join(", ").toLowerCase() : "sin tratamiento farmacológico registrado"}${cv.cyclesKnown ? `; ${cv.cycles} ${cv.cycles === 1 ? "ciclo" : "ciclos"}` : cv.uncycled ? "; tratamiento farmacológico sin n.º de ciclo" : "; tratamiento sin responder en algún evento"}; cierre invasivo: ${cv.invasive || "sin responder"})` : ""}`,
        `Alteración de la función ventricular: ${cv.ventDysf || "sin responder"}`,
        `HTP: ${cv.htp || "sin responder"}`,
        `DVA: ${cv.dva || "sin responder"}${cv.dvaDrugs.length ? ` (${cv.dvaDrugs.join(", ")})` : ""}`].join(" | ")
      : ((p.hosp || {}).cardio || {}).echo ? `Sin evaluaciones (registro anterior: ecocardiograma realizado ${p.hosp.cardio.echo})` : "Sin evaluaciones registradas";
    const neuro0 = (p.hosp && p.hosp.neuro) || {};
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const neuroTxt = ni.count
      ? [ni.usCount ? `${plural(ni.usCount, "ecografía cerebral", "ecografías cerebrales")} (peor hallazgo: ${ni.worstUs || "sin informar"})` : "",
        ni.mriCount ? `${plural(ni.mriCount, "RMN", "RMN")} (peor hallazgo: ${ni.worstMri || "sin informar"})` : "",
        ni.ctCount ? plural(ni.ctCount, "TAC de cráneo", "TAC de cráneo") : ""].filter(Boolean).join("; ")
      : neuro0.usDone || neuro0.mriDone ? `sin estudios (registro anterior: ecografía cerebral realizada ${neuro0.usDone || "sin responder"}; RMN realizada ${neuro0.mriDone || "sin responder"})` : "sin estudios registrados";
    const rop = deriveRopWorst(p);
    const stay = getPatientStayDays(p);
    const d = p.discharge;
    const h = p.hosp;
    const S = schemaRef();
    const deceased = d.condition === "Fallecido";

    const iaasTxt = (h.iaasEpisodes || []).length
      ? h.iaasEpisodes.map((e) => `Día ${e.day}: ${e.syndrome} (${e.germ}; ${e.abx1}${e.abx2 ? " + " + e.abx2 : ""}, ${e.days} d)`).join("; ")
      : (h.iaasCoverage === "completa" ? "Sin episodios de IAAS (cronología completa)." : "Sin episodios cargados (cronología incompleta).");

    const surgTxt = (h.surgeries || []).length
      ? h.surgeries.map((x) => `Día ${x.day}: ${x.procedure} (${x.outcome})`).join("; ")
      : "Sin cirugías registradas.";

    const respLines = r.eventCount
      ? [
          `Días acumulados: O2 ${r.totals.o2} d · Cánula bajo flujo ${r.totals.cn} d · Cánula alto flujo ${r.totals.cnaf} d · CPAP ${r.totals.cpap} d · VNI ${r.totals.vni} d · VMC ${r.totals.vmc} d · VAFO ${r.totals.vafo} d · iNO ${r.totals.ino} d.`,
          `FiO2 máx primeras 24 h: ${r.maxFio224 ? r.maxFio224 + "%" : "Sin dato"} | O2 día 28: ${r.o2Day28} | O2 a las 36 sem: ${r.o2At36w}.`,
          // Secuencia de soporte cambio por cambio, como la redacta la referencia.
          `Secuencia de soporte: ${[...(h.respEvents || [])].sort((a, b) => a.day - b.day).map((e) =>
            `día ${e.day}${e.precision === "Fecha y hora" && e.time ? ` (${e.time} h)` : ""}: ${e.event ? e.event.toLowerCase() + " → " : ""}${e.modality || "modalidad sin consignar"}${e.fio2 ? `, FiO2 ${e.fio2}%` : ""}${e.flow ? `, ${e.flow} L/min` : ""}${e.ino === "Sí" ? `, con iNO${e.inoPpm ? ` ${e.inoPpm} ppm` : ""}` : ""}`).join("; ")}.`
        ]
      : [r.complete ? "Sin soporte respiratorio (cronología completa al corte)." : "Sin eventos respiratorios registrados (cronología incompleta)."];

    const nutrLine = (h.nutrEvents || []).length
      ? `Días de NPT: ${n.nptDays} d | Inicio enteral: ${n.enteralStartDay !== null ? "DDV " + n.enteralStartDay : "Sin dato"} | 100 cc/kg/d: ${n.day100cc !== null ? "DDV " + n.day100cc : "Sin dato"} | Fortificación: ${n.fortificationDay !== null ? "DDV " + n.fortificationDay : "Sin dato"}${n.probioticsDay !== null ? ` | Probióticos: DDV ${n.probioticsDay}` : ""}.`
      : "Sin eventos nutricionales registrados.";

    const vertical = [];
    if (fieldIs(p, "chagas", "Reactiva")) vertical.push(`Chagas congénito: ${fieldText(p, "chagasRn")}`);
    if (fieldIs(p, "vdrl", "Reactiva")) vertical.push(`Sífilis congénita: ${fieldText(p, "syphilisRn")}`);
    if (fieldIs(p, "hivSerology", "Reactiva")) vertical.push(`Profilaxis HIV: ${fieldText(p, "hivProphylaxis")}`);
    if (fieldIs(p, "hbsag", "Reactiva")) vertical.push(`Profilaxis hepatitis B: ${fieldText(p, "hbvProphylaxis")}`);

    const perinatal = S ? twoColumnTable(schemaPairs(p, S.ADMISSION_SECTIONS.filter((sec) => ["embarazo", "serologias", "parto"].includes(sec.id)))) : "";
    const admDx = p.admission.diagnoses || [];
    const dxCodes = d.diagnoses && d.diagnoses.length ? d.diagnoses : admDx;
    const dxOut = dxCodes.map((code, i) => `${i + 1}. ${lookupDx(code, p)}`).join("\n");
    // Punto 11 (spec 12, PED-17): suma los diagnósticos agregados en cada pestaña, sin repetir los de arriba.
    const sysGroups = systemDiagnoses(p, dxCodes.map((code) => dxInfo(p, code).cie));
    const sysOut = sysGroups.length
      ? ["", "", "Diagnósticos durante la internación, por sistema:", ...sysGroups.map((g) => `- ${g.system}: ${g.items.map(sysDxText).join("; ")}.`)].join("\n")
      : "";

    const outcome = deceased
      ? [
          "10. FALLECIMIENTO",
          `Fecha: ${valOrMissing(fmtDate(d.date))} · Días de vida: ${p.birthDate && d.date ? diffDays(p.birthDate, d.date) : "Sin responder"} · Lugar: ${fieldText(p, "deathPlace")}.`,
          `Causa básica: ${fieldText(p, "deathCause")}${d.deathImmediate ? ` · Causa inmediata: ${d.deathImmediate}` : ""}${d.autopsy ? ` · Autopsia: ${fieldText(p, "autopsy")}` : ""}.`
        ]
      : [
          "10. CONDICIÓN AL EGRESO",
          `Condición: ${fieldText(p, "condition")}${d.destination ? ` (${d.destination})` : ""}${d.condition === "Derivado a otra institución" && d.transferReason ? ` · Motivo: ${d.transferReason}` : ""} | Peso: ${valOrMissing(d.weightG, "g")} | Talla: ${valOrMissing(d.lengthCm, "cm")} | PC: ${valOrMissing(d.hcCm, "cm")}.`,
          `Alimentación: ${fieldText(p, "feeding")} | Oxígeno domiciliario: ${fieldText(p, "homeO2")}.`,
          `Pesquisas: endocrino-metabólica ${fieldText(p, "screenFei")}${d.screenFeiExt ? ` · ampliada ${fieldText(p, "screenFeiExt")}` : ""} · EOA ${fieldText(p, "screenOea")}${d.screenAbr ? ` · AABR ${fieldText(p, "screenAbr")}` : ""} · Oximetría ${fieldText(p, "screenOximetry")} · Reflejo rojo ${fieldText(p, "screenRedReflex")}.`,
          ...[["Pesquisa endocrino-metabólica", "screenFei"], ["EOA", "screenOea"], ["AABR", "screenAbr"]].filter(([, k]) => d[`${k}Date`] || d[`${k}Note`])
            .map(([lab, k]) => `${lab}${d[`${k}Date`] ? ` del ${fmtDate(d[`${k}Date`])}` : ""}${d[`${k}Note`] ? `: ${d[`${k}Note`]}` : ""}.`),
          `Vacunas: BCG ${fieldText(p, "vacBcg", valOrMissing(d.vaccines))} · Hepatitis B ${fieldText(p, "vacHbv")}.`
        ];

    // Resumen sin alta: diagnósticos de ingreso más los agregados por sistema; sin egreso ni indicaciones.
    const sumSys = cutDate ? systemDiagnoses(p, admDx.map((code) => dxInfo(p, code).cie)) : [];
    const summaryDx = cutDate ? [
      "10. DIAGNÓSTICOS AL CORTE",
      admDx.length ? `De ingreso: ${admDx.map((code) => lookupDx(code, p)).join("; ")}.` : "De ingreso: sin diagnósticos consignados.",
      ...(sumSys.length ? ["Durante la internación, por sistema:", ...sumSys.map((g) => `- ${g.system}: ${g.items.map(sysDxText).join("; ")}.`)] : ["Durante la internación: sin diagnósticos agregados."])
    ] : [];
    const legend = cutDate ? `Paciente internado al ${fmtDate(cutDate)}. Este resumen no constituye epicrisis ni alta.` : "";
    // Las preguntas sí/no no tienen fecha: con un corte anterior a hoy se avisa que muestran lo último cargado.
    const pastCut = cutDate && cutDate < todayFor(p0)
      ? "Los registros con fecha se cuentan hasta el corte; las respuestas sin fecha (por ejemplo, NEC, anticonvulsivantes o dilatación ventricular) muestran lo último cargado."
      : "";

    return compactLines([
      cutDate ? "RESUMEN DE INTERNACIÓN · UNIDAD DE NEONATOLOGÍA" : "EPICRISIS NEONATAL · UNIDAD DE NEONATOLOGÍA",
      ...(cutDate ? [legend] : []),
      ...(pastCut ? [pastCut] : []),
      "================================================================",
      "1. DATOS DEL PACIENTE Y DE LA HOSPITALIZACIÓN",
      `Paciente: ${p.fullName} | ID: ${p.id} | HC: ${valOrMissing(p.hc)} | Sexo: ${sexLabel(p.sex)}`,
      `EG: ${fmtGa(p.gaWeeks, p.gaDays)}${num(p.gaWeeks) !== null ? " sem" : ""} | Peso al nacer: ${fmtWeight(p.birthWeight)} | ${cutDate ? "Días de internación al corte" : "Estadía"}: ${p.admitDate || p.birthDate ? `${stay} días` : "Sin responder (falta fecha de ingreso)"}`,
      cutDate
        ? `Ingreso: ${valOrMissing(fmtDate(p.admitDate))} | Fecha de corte: ${fmtDate(cutDate)} | Procedencia: ${fieldText(p, "origin")}`
        : `Ingreso: ${valOrMissing(fmtDate(p.admitDate))} | Egreso: ${valOrMissing(fmtDate(d.date))} | Procedencia: ${fieldText(p, "origin")}`,
      "",
      "2. ANTECEDENTES PERINATALES",
      perinatal || " Sin antecedentes registrados.",
      "",
      "3. MOTIVO DE INGRESO Y EVOLUCIÓN INICIAL",
      ...admissionNarrative(p).lines,
      "",
      "4. EVOLUCIÓN RESPIRATORIA",
      `Cobertura de cronología: ${r.complete ? "Completa hasta el corte" : "Incompleta"}.`,
      `SDR: ${fieldText(p, "sdr")}${h.sdr === "Sí" ? ` (surfactante: ${valOrMissing(h.surfactantDoses, "dosis")}, ${fieldText(p, "surfactantRoute")})` : ""}. Neumotórax: ${fieldText(p, "pneumothorax")}.`,
      ...respLines,
      `DBP Jensen: ${r.jensen} | DBP Bancalari: ${r.bancalari}.`,
      "",
      "5. EVOLUCIÓN CARDIOVASCULAR",
      `Cardiopatía congénita: ${fieldText(p, "cardio.chd")}${(p.hosp.cardio || {}).chd === "Sí" && (p.hosp.cardio || {}).chdDetail ? ` (${p.hosp.cardio.chdDetail})` : ""}. ${cardioTxt}.`,
      "",
      "6. EVOLUCIÓN INFECCIOSA",
      `Sepsis precoz: ${fieldText(p, "earlySepsis")}${h.earlySepsis === "Sí" ? ` (${fieldText(p, "earlySepsisCulture")}${h.earlySepsisGerm ? ", " + h.earlySepsisGerm : ""})` : ""}.`,
      `Infecciones asociadas a cuidados: ${iaasTxt}`,
      vertical.length ? `Transmisión vertical: ${vertical.join(" · ")}.` : "",
      "",
      "7. EVOLUCIÓN NUTRICIONAL Y GASTROINTESTINAL",
      nutrLine,
      supplementsLine(h),
      `Peso mínimo: ${valOrMissing(h.minWeight, "g")}${h.minWeightDay !== "" && h.minWeightDay !== undefined ? ` (DDV ${h.minWeightDay})` : ""}. NEC: ${fieldText(p, "nec")}${h.nec === "Sí" ? ` (Bell ${fieldText(p, "necStage")}; cirugía: ${fieldText(p, "necSurgery")})` : ""}. Perforación intestinal espontánea: ${fieldText(p, "sip")}.`,
      "",
      "8. EVOLUCIÓN NEUROLÓGICA Y OFTALMOLÓGICA",
      `${[["Apneas", "neuro.apnea"], ["Hipotermia terapéutica", "neuro.therapeuticHypothermia"], ["Convulsiones", "neuro.seizures"]]
        // Con «Sí», hipotermia y convulsiones tienen su propia frase.
        .filter(([, k]) => k === "neuro.apnea" || !fieldIs(p, k, "Sí")).map(([lab, k]) => `${lab}: ${fieldText(p, k)}`).join(" | ")}.`,
      ...[hypothermiaLine(p), electroLine(p), seizuresLine(p), `Neuroimagen: ${neuroTxt}.`, ventricularLine(p)].filter(Boolean),
      `ROP: ${rop.summary}.`,
      "",
      "9. ACCESOS VASCULARES Y OTRAS TERAPIAS",
      `Catéteres centrales: ${c.count ? `${c.count} episodios (${c.totalDays} días-catéter)` : "sin registros"}. Transfusiones: ${(h.transfusions || []).length || "sin registros"}.`,
      `Procedimientos quirúrgicos: ${surgTxt}`,
      `Alteraciones metabólicas: ${metab.count ? `${metab.summary}${metab.hypoEver === "Sí" ? `; hipoglucemia con tratamiento EV: ${metab.hypoIvTreated || "sin responder"}` : ""}${metab.byAlteration.Hiperglucemia ? `; hiperglucemia con insulina: ${metab.hyperInsulin || "sin responder"}` : ""}` : (p.hosp || {}).hypoglycemia ? `sin eventos (registro anterior: hipoglucemia ${p.hosp.hypoglycemia})` : "sin registros"}.`,
      "",
      ...(cutDate ? summaryDx : [
        ...outcome,
        "",
        "11. DIAGNÓSTICOS DE EGRESO",
        (dxOut || "1. Sin diagnósticos consignados.") + sysOut,
        "",
        deceased ? "12. INDICACIONES" : "12. TRATAMIENTO E INDICACIONES AL ALTA",
        deceased ? `${valOrMissing(d.indications)}` : `Medicación: ${valOrMissing(d.medications)}`,
        deceased ? "" : `Indicaciones: ${valOrMissing(d.indications)}`
      ]),
      "",
      "----------------------------------------------------------------",
      cutDate ? `Resumen generado por la aplicación al ${fmtDate(cutDate)}, sin validación médica. ${legend}` : "Borrador generado por la aplicación. Requiere revisión y validación médica antes de archivarse en la ficha."
    ]);
  }

  function computeStatistics(patients, filters) {
    const f = filters || {};
    const filtered = filterCohort(patients, f);
    return statisticsFor(filtered);
  }

  // Cohorte según los filtros de Estadísticas. Período = fecha de ingreso a la unidad (inclusive).
  function filterCohort(patients, filters) {
    const f = filters || {};
    return patients.filter((p) => {
      if (f.from && (!p.admitDate || p.admitDate < f.from)) return false;
      if (f.to && (!p.admitDate || p.admitDate > f.to)) return false;
      if (f.outcome && f.outcome !== "all") {
        const active = p.status === "hospitalizado" || p.status === "ingreso_incompleto";
        if (f.outcome === "internados" && !active) return false;
        if (f.outcome === "egresados" && p.status !== "egresado") return false;
        if (f.outcome === "fallecidos" && p.status !== "fallecido") return false;
        if (f.outcome === "desenlace" && active) return false;
      }
      if (f.sex && f.sex !== "all" && p.sex !== f.sex) return false;
      if (f.origin && f.origin !== "all" && (p.admission && p.admission.origin) !== f.origin) return false;
      if (f.sector && f.sector !== "all" && p.sector !== f.sector) return false;
      if (f.isolation === "si" && !(p.isolation && p.isolation.active)) return false;
      if (f.isolation === "no" && p.isolation && p.isolation.active) return false;
      if (f.gaGroup && f.gaGroup !== "all") {
        const ga = num(p.gaWeeks);
        if (ga === null) return false;
        if (f.gaGroup === "<28" && !(ga < 28)) return false;
        if (f.gaGroup === "28-31" && !(ga >= 28 && ga <= 31)) return false;
        if (f.gaGroup === "32-36" && !(ga >= 32 && ga <= 36)) return false;
        if (f.gaGroup === ">=37" && !(ga >= 37)) return false;
      }
      if (f.weightGroup && f.weightGroup !== "all") {
        const w = num(p.birthWeight);
        if (w === null) return false;
        if (f.weightGroup === "<1000" && !(w < 1000)) return false;
        if (f.weightGroup === "<1500" && !(w < 1500)) return false;
        if (f.weightGroup === "1500-2499" && !(w >= 1500 && w < 2500)) return false;
        if (f.weightGroup === ">=2500" && !(w >= 2500)) return false;
      }
      return true;
    });
  }

  function statisticsFor(filtered) {
    function tally(evalFn) {
      let yes = 0, no = 0, missing = 0, na = 0;
      for (const p of filtered) {
        const res = evalFn(p);
        if (res === true) yes++;
        else if (res === false) no++;
        else if (res === "na") na++;
        else missing++;
      }
      const denom = yes + no;
      const rate = denom > 0 ? Number(((yes / denom) * 100).toFixed(1)) : null;
      return { yes, no, missing, na, denom, rate };
    }

    const dbp = tally((p) => deriveRespiratory(p).hasDbp);
    const ropAny = tally((p) => {
      const r = deriveRopWorst(p);
      if (r.inRisk === null) return null;
      if (!r.inRisk) return "na";
      if (r.worstStage === null) return null;
      return r.worstStage >= 1;
    });
    const ropSevere = tally((p) => {
      const r = deriveRopWorst(p);
      if (r.inRisk === null) return null;
      if (!r.inRisk) return "na";
      if (r.worstStage === null) return null;
      return r.worstStage >= 3 || r.treated;
    });
    // Ecografía cerebral: si hay resultado, cuenta; si no, el RN ≥ 34 sem queda fuera de riesgo
    // y el resto (o sin EG) es deuda de registro.
    // Sobre todas las ecografías de la cronología (D18), no sobre el peor hallazgo.
    function cranialUsOutcome(p, key) {
      const v = deriveNeuroImaging(p)[key];
      if (v) return v === "Sí";
      const ga = num(p.gaWeeks);
      if (ga !== null && ga >= 34) return "na";
      return null;
    }
    const hivAny = tally((p) => cranialUsOutcome(p, "hiv"));
    const hivSevere = tally((p) => cranialUsOutcome(p, "hivSevere"));
    // NEC: solo una respuesta explícita es dato; vacío es deuda de registro.
    const nec = tally((p) => (p.hosp.nec === "Sí" ? true : p.hosp.nec === "No" ? false : null));
    // DAP: entre los que tuvieron al menos un ecocardiograma en la cronología.
    const dap = tally((p) => {
      const cv = deriveCardio(p);
      if (cv.echoCount) return cv.dap === "Sí" ? true : cv.dap === "No" ? false : null;
      const ga = num(p.gaWeeks);
      if (ga !== null && ga >= 35) return "na";
      return null;
    });
    const earlySepsis = tally((p) => (p.hosp.earlySepsis === "Sí" ? true : p.hosp.earlySepsis === "No" ? false : null));
    const lateSepsis = tally((p) => {
      const eps = (p.hosp.iaasEpisodes || []).filter((e) => !/precoz/i.test(e.syndrome || ""));
      if (eps.some((e) => /sepsis|bacteriemia/i.test(e.syndrome || ""))) return true;
      if (p.hosp.iaasCoverage === "completa") return false;
      return null;
    });
    const iaas = tally((p) => {
      if (p.hosp.iaasCoverage !== "completa" && !(p.hosp.iaasEpisodes || []).length) return null;
      return (p.hosp.iaasEpisodes || []).some((e) => !/precoz/i.test(e.syndrome || ""));
    });

    const knownOutcome = filtered.filter((p) => p.status === "egresado" || p.status === "fallecido");
    const deceased = filtered.filter((p) => p.status === "fallecido").length;
    const stillHosp = filtered.filter((p) => p.status === "hospitalizado" || p.status === "ingreso_incompleto").length;
    const mortalityRate = knownOutcome.length ? Number(((deceased / knownOutcome.length) * 100).toFixed(1)) : null;

    let totalCatheterDays = 0;
    let clabsiEvents = 0;
    let totalVentDays = 0;
    let navEvents = 0;
    for (const p of filtered) {
      totalCatheterDays += deriveCatheters(p).totalDays;
      totalVentDays += deriveRespiratory(p).ventDays;
      for (const ep of p.hosp.iaasEpisodes || []) {
        if (ep.catheterRelated === "Sí") clabsiEvents++;
        if (/neumonía|nav/i.test(ep.syndrome || "")) navEvents++;
      }
    }

    const dischargedAlive = filtered.filter((p) => p.status === "egresado");
    const lmeAtDischarge = dischargedAlive.filter((p) => /exclusiva/i.test(p.discharge.feeding || "")).length;
    const avgStay = dischargedAlive.length
      ? Number((dischargedAlive.reduce((acc, p) => acc + getPatientStayDays(p), 0) / dischargedAlive.length).toFixed(1))
      : null;

    return {
      total: filtered.length,
      knownOutcomeCount: knownOutcome.length,
      deceased,
      stillHosp,
      mortalityRate,
      dbp,
      ropAny,
      ropSevere,
      hivAny,
      hivSevere,
      nec,
      dap,
      iaas,
      earlySepsis,
      lateSepsis,
      totalCatheterDays,
      clabsiEvents,
      clabsiRate1000: totalCatheterDays ? Number(((clabsiEvents / totalCatheterDays) * 1000).toFixed(1)) : null,
      totalVentDays,
      navEvents,
      navRate1000: totalVentDays ? Number(((navEvents / totalVentDays) * 1000).toFixed(1)) : null,
      dischargedAliveCount: dischargedAlive.length,
      lmeAtDischarge,
      avgStay
    };
  }

  global.NEOSALUD_ENGINE = {
    systemDiagnoses,
    deriveLevelDays,
    deriveAntibioticDays,
    buildExportTable,
    toCsv,
    hasRespiratorySupport,
    resolveIndications,
    currentRespModality,
    isIndicationHeading,
    REF_DATE,
    todayFor,
    correctedGa,
    fmtCorrectedGa,
    latestToday,
    localIsoToday,
    setInstitution,
    num,
    fmtDate,
    fmtGa,
    fmtWeight,
    sexLabel,
    calcFenton2025,
    calcGrowth,
    growthMoments,
    calcBirthSize,
    GROWTH_REF,
    SCORE_RULES,
    pretermScoresApply,
    crib2Applies,
    calcCrib2,
    calcNeocosur,
    NEOCOSUR,
    hypertensiveDisorders,
    KAISER_MODELS,
    calcKaiser,
    calcKaiser2024,
    calcKaiserFor,
    kaiserOfficialSummary,
    institution,
    getPatientStayDays,
    deriveRespiratory,
    deriveNutrition,
    deriveMetabolic,
    deriveNeuroImaging,
    deriveElectro,
    deriveAnticonvulsants,
    deriveCardio,
    deriveCatheters,
    deriveRopWorst,
    admissionSnapshot,
    epicrisisSnapshot,
    computeDraftDiff,
    fieldText,
    carryOverCompletedFields,
    generateAdmissionDraft,
    generateEpicrisisDraft,
    admissionNarrative,
    generateInternmentSummary,
    dischargeSheet,
    dropUnanswered,
    supplementsLine,
    sectionApplies,
    indicationsSheet,
    indicationsSection,
    admissionDiagnoses,
    modelAllowed,
    patientAtCut,
    computeStatistics,
    filterCohort,
    statisticsFor,
    lookupDx,
    dxInfo,
    dxMissingSnomed
  };
})(window);
