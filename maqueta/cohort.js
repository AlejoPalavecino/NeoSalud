// Cohorte de demostración (datos 100 % ficticios).
//
// 1) patchSeed: adapta los 8 casos guía de data.js al vocabulario actual del esquema
//    (Argentina) y completa sus datos de identificación, serologías y parto.
// 2) generate: crea 22 pacientes más a partir de perfiles clínicos fijos, para que la
//    unidad tenga una ocupación y unas tasas creíbles. Lo aleatorio (nombres, DNI,
//    pequeñas variaciones) sale de un generador con semilla fija: siempre da lo mismo.
(function (global) {
  const REF_DATE = "2026-11-22";

  // Generador pseudoaleatorio determinístico (mulberry32)
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function addDays(iso, n) {
    const d = new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000);
    return d.toISOString().slice(0, 10);
  }

  const GIRLS = ["Martina", "Isabella", "Catalina", "Delfina", "Emilia", "Julieta", "Lucía", "Mía", "Renata", "Victoria", "Guadalupe", "Agustina"];
  const BOYS = ["Benjamín", "Joaquín", "Santino", "Bastián", "Felipe", "Lorenzo", "Tomás", "Valentino", "Ignacio", "Juan Cruz", "Francisco", "Facundo"];
  const MOTHERS = ["Carla", "Romina", "Daiana", "Micaela", "Florencia", "Yamila", "Natalia", "Sabrina", "Antonella", "Gisela", "Belén", "Rocío", "Melina", "Lorena"];
  const SURNAMES = ["González", "Rodríguez", "Gómez", "Fernández", "López", "Díaz", "Martínez", "Pérez", "Romero", "Sosa", "Álvarez", "Torres", "Ruiz", "Ramírez", "Flores", "Acosta", "Benítez", "Medina", "Herrera", "Suárez", "Aguirre", "Giménez"];
  const OBRAS = ["IOMA", "OSECAC", "OSPRERA", "Unión Personal", "OSDE", "Swiss Medical"];
  const DOCTORS = ["Dra. Elena Torres", "Dr. Lucas Benítez", "Dra. Carolina Méndez"];
  const REFERRALS = ["Hospital Zonal de Ezeiza", "Maternidad Oeste", "Hospital Municipal de Cañuelas"];

  // Peso medio aproximado por EG (g), solo para que los pesos de la demo sean verosímiles.
  const MEAN_WEIGHT = { 24: 650, 25: 750, 26: 865, 27: 1000, 28: 1145, 29: 1310, 30: 1490, 31: 1685, 32: 1890, 33: 2110, 34: 2340, 35: 2580, 36: 2820, 37: 3050, 38: 3260, 39: 3440, 40: 3580, 41: 3680 };

  // ---------------------------------------------------------------------------
  // Casos guía existentes: vocabulario nuevo + datos argentinos
  // ---------------------------------------------------------------------------
  const SEED_PATCH = {
    "NEO-2026-000001": { // Alma · 24+2, egresada con DBP
      a: { dniStatus: "Con DNI", rnDni: "58.214.630", coverage: "Sin cobertura (sistema público)", sumar: "Sí", prenatalCare: "Insuficiente (menos de 5)",
        multiple: "No", hypertension: "No", deliveryType: "Cesárea de urgencia", presentation: "Podálica / pelviana", amnioticFluid: "Claro",
        vdrl: "No reactiva", hivSerology: "No reactiva", chagas: "No reactiva", toxo: "IgG reactiva (inmune)", hbsag: "No reactiva", asphyxia: "No" },
      h: { minWeight: 560, minWeightDay: 6, sip: "No", ironDay: 28, vitDDay: 14 }
    },
    "NEO-2026-000002": { // Mateo · 38+4, sepsis precoz
      a: { dniStatus: "En trámite", coverage: "Obra social", coverageName: "OSECAC", prenatalCare: "Controlado (5 o más controles)", multiple: "No",
        hypertension: "No", deliveryType: "Vaginal espontáneo", presentation: "Cefálica", amnioticFluid: "Fétido / purulento",
        vdrl: "No reactiva", hivSerology: "No reactiva", chagas: "No reactiva", toxo: "IgG no reactiva (susceptible)", hbsag: "No reactiva", asphyxia: "No" },
      h: { earlySepsisCulture: "Hemocultivo positivo", earlySepsisGerm: "Estreptococo grupo B (S. agalactiae)", sip: "No" }
    },
    "NEO-2026-000003": { // Sofía · 29+1
      a: { dniStatus: "En trámite", coverage: "Obra social", coverageName: "IOMA", prenatalCare: "Controlado (5 o más controles)", multiple: "No",
        hypertension: "Preeclampsia", deliveryType: "Cesárea de urgencia", presentation: "Cefálica", amnioticFluid: "Claro",
        vdrl: "No reactiva", hivSerology: "No reactiva", chagas: "No reactiva", hbsag: "No reactiva", asphyxia: "No" },
      h: { minWeight: 1090, minWeightDay: 5, sip: "No" }
    },
    "NEO-2026-000004": { // Lucas · 35+6, ingreso incompleto: se deja casi todo sin responder a propósito
      a: { dniStatus: "En trámite" }
    },
    "NEO-2026-000005": { // Valentina · 27+x, egresada
      a: { dniStatus: "Con DNI", rnDni: "58.390.112", coverage: "Prepaga", coverageName: "Swiss Medical", prenatalCare: "Controlado (5 o más controles)",
        multiple: "Gemelar", chorionicity: "Bicorial biamniótico", birthOrder: 1, hypertension: "No", deliveryType: "Cesárea de urgencia",
        presentation: "Cefálica", amnioticFluid: "Claro", vdrl: "No reactiva", hivSerology: "No reactiva", chagas: "No reactiva",
        toxo: "IgG no reactiva (susceptible)", hbsag: "No reactiva", asphyxia: "No" },
      h: { minWeight: 880, minWeightDay: 5, sip: "No", ironDay: 30, vitDDay: 15 }
    },
    "NEO-2026-000006": { // Thiago · 31+x
      a: { dniStatus: "En trámite", coverage: "Sin cobertura (sistema público)", sumar: "Sí", prenatalCare: "Controlado (5 o más controles)",
        multiple: "No", hypertension: "HTA gestacional", deliveryType: "Cesárea programada", presentation: "Cefálica", amnioticFluid: "Claro",
        vdrl: "No reactiva", hivSerology: "No reactiva", chagas: "No reactiva", toxo: "IgG reactiva (inmune)", hbsag: "No reactiva", asphyxia: "No" },
      h: { minWeight: 1480, minWeightDay: 4, sip: "No" }
    },
    "NEO-2026-000007": { // Emma · 39+x, egresada
      a: { dniStatus: "Con DNI", rnDni: "58.611.457", coverage: "Obra social", coverageName: "OSDE", prenatalCare: "Controlado (5 o más controles)",
        multiple: "No", hypertension: "No", deliveryType: "Vaginal espontáneo", presentation: "Cefálica", amnioticFluid: "Claro",
        vdrl: "No reactiva", hivSerology: "No reactiva", chagas: "No reactiva", toxo: "IgG no reactiva (susceptible)", hbsag: "No reactiva", asphyxia: "No" },
      h: { sip: "No" }
    },
    "NEO-2026-000008": { // Bautista · 25+x, fallecido
      a: { dniStatus: "En trámite", coverage: "Sin cobertura (sistema público)", sumar: "Sí", prenatalCare: "Sin controles", multiple: "No",
        hypertension: "No", deliveryType: "Vaginal espontáneo", presentation: "Cefálica", amnioticFluid: "Claro",
        vdrl: "No reactiva", hivSerology: "No reactiva", chagas: "No reactiva", hbsag: "No reactiva", asphyxia: "No" },
      h: { sip: "No" },
      d: { deathCause: "P36.4 · Sepsis del recién nacido debida a Escherichia coli", deathPlace: "Unidad de neonatología", autopsy: "No" }
    }
  };

  const CONDITION_MAP = {
    "Sano": "Alta a domicilio", "Sano / Estable": "Alta a domicilio", "Enfermo (crónico estable)": "Alta a domicilio",
    "Trasladado": "Derivado a otra institución"
  };

  function mapScreen(field, v) {
    if (!v || v === "Pendiente" || v === "No aplica") return field === "screenFei" && v === "Pendiente" ? "Tomada · sin resultado aún" : "";
    if (field === "screenFei") return /alter/i.test(v) ? "Tomada · resultado alterado (en seguimiento)" : "Tomada · resultado normal";
    if (field === "screenOea") return /pasa/i.test(v) && !/no pasa/i.test(v) ? "Pasa ambos oídos" : /no pasa/i.test(v) ? "No pasa · derivar a ORL" : "No realizada";
    return /normal/i.test(v) ? "Normal" : v;
  }

  function patchSeed(p) {
    const patch = SEED_PATCH[p.id] || {};
    Object.assign(p.admission, patch.a || {});
    Object.assign(p.hosp, patch.h || {});
    // Procedencia «Derivado (X)» → rama derivado + institución de origen
    const der = /^Derivado \((.+)\)$/.exec(p.admission.origin || "");
    if (der) {
      p.admission.origin = "Derivado de otra institución";
      p.admission.referralFrom = der[1];
      p.admission.transport = "Traslado neonatal en incubadora";
    }
    const d = p.discharge;
    if (CONDITION_MAP[d.condition]) d.condition = CONDITION_MAP[d.condition];
    for (const f of ["screenFei", "screenOea", "screenOximetry", "screenRedReflex"]) d[f] = mapScreen(f, d[f]);
    if (d.vaccines && /BCG/i.test(d.vaccines)) { d.vacBcg = "Aplicada"; d.vacHbv = /hepatitis/i.test(d.vaccines) ? "Aplicada" : ""; }
    delete d.vaccines;
    if (d.condition === "Fallecido") {
      for (const k of ["destination", "weightG", "lengthCm", "hcCm", "feeding", "homeO2", "medications", "screenFei", "screenOea", "screenOximetry", "screenRedReflex", "vacBcg", "vacHbv"]) d[k] = "";
      Object.assign(d, patch.d || {});
    }
    return p;
  }

  // ---------------------------------------------------------------------------
  // Perfiles de los 22 pacientes nuevos
  //   st: estado · sec: nivel de cuidados actual · lv: recorrido por niveles [día, nivel, motivo]
  //   iso: aislamiento [tipo, motivo, día de inicio] · ago: días desde el ingreso (internados)
  //   adm/los: fecha de ingreso y días de estadía (egresados)
  // ---------------------------------------------------------------------------
  const PROFILES = [
    // Demo para recorrer el flujo completo (PED-07): 12 cunas, 11 internados (6 casos guía + 5 de acá).
    // ----- Internados (5) -----
    { ga: [26, 5], sex: "F", st: "hospitalizado", sec: "UTI1", ago: 32,
      lv: [[0, "UCI", "Ingreso"], [10, "UTI1", "Extubada, en CPAP estable"], [15, "UCI", "Sepsis tardía con inestabilidad hemodinámica"], [24, "UTI1", "Sepsis resuelta, sin inotrópicos"]], resp: [[0, "VMC", 50], [6, "CPAP", 30], [22, "CNAF", 28]], respCov: "completa",
      dx: ["P07.0", "P07.2", "P22.0", "P36.8"], us: "HIV grado III", echo: { dap: "Sí", dapMed: "Paracetamol" }, cath: [["CVU", 0, 6], ["PICC", 6, 24]],
      iaas: { day: 15, syndrome: "Sepsis tardía asociada a catéter", germ: "Staphylococcus epidermidis (SCN)", abx1: "Vancomicina", abx2: "Amikacina", days: 10, catheterRelated: "Sí" },
      rop: [[30, 1, "II", "No", "Control"]], transf: 2, resus: "full" },
    { ga: [31, 3], sex: "F", st: "hospitalizado", sec: "UTI2", iso: ["Contacto", "Klebsiella pneumoniae KPC en hemocultivo", 9], ago: 16, respCov: "completa",
      resp: [[0, "CPAP", 30], [5, "AA", 21], [9, "CNAF", 30], [13, "AA", 21]], cath: [["PICC", 2, ""]],
      lv: [[0, "UTI1", "Ingreso"], [9, "UCI", "Sepsis tardía por KPC con inestabilidad hemodinámica"], [13, "UTI2", "Estable, sin inotrópicos ni soporte respiratorio"]],
      iaas: { day: 9, syndrome: "Sepsis", germ: "Klebsiella pneumoniae", abx1: "Meropenem", abx2: "Amikacina", days: 14, catheterRelated: "Sí" },
      dx: ["P07.1", "P07.3", "P36.4"], us: "Normal", echo: { dap: "No" }, rop: [[14, 0, "II", "No", "Control"]], transf: 1 },
    { ga: [37, 2], sex: "F", st: "hospitalizado", sec: "UTI2", iso: ["Contacto", "Sífilis congénita con lesiones cutáneas, en tratamiento", 0], ago: 4, resp: [], respCov: "completa", dx: ["P59.9"], syphilis: true,
      sysDx: [["dxInfec", 0, "Sífilis congénita, sin otra especificación", "Lesiones cutáneas; VDRL del RN reactiva"]] },
    { ga: [35, 2], sex: "M", st: "hospitalizado", sec: "CE", ago: 2, resp: [], respCov: "completa", dx: ["P07.3", "P59.9"], icter: true, phototherapy: "Sí" },
    // Asfixia con hipertensión pulmonar: VMC con iNO 20 ppm (el 4.° valor de resp son las ppm de iNO).
    { ga: [40, 1], sex: "F", st: "ingreso_incompleto", sec: "UCI", ago: 1, resp: [[0, "VMC", 40, 20]], respCov: "incompleta",
      dx: ["P21.0", "P91.6"], asphyxia: true, resus: "advanced", hypothermia: true,
      // Diagnósticos por sistema (MEC-A): uno del catálogo, uno repetido con el ingreso y uno en texto libre.
      sysDx: [["dxResp", 0, "Persistencia de la circulación fetal / hipertensión pulmonar", "Ecocardiograma con HTP; inicia iNO"],
        ["dxNeuro", 0, "Encefalopatía hipóxico-isquémica del recién nacido", "Sarnat II"],
        ["dxNeuro", 1, "Convulsiones neonatales", "Controladas con fenobarbital"]] },
    // ----- Egresados (17) -----
    { ga: [25, 3], sex: "M", st: "egresado", adm: "2026-07-15", los: 110, resp: [[0, "VMC", 55], [9, "NIPPV", 35], [14, "CPAP", 30], [60, "CNAF", 25], [80, "AA", 21]], respCov: "completa",
      dx: ["P07.0", "P07.2", "P22.0", "P27.1", "Q25.0"], us: "HIV grado II", echo: { dap: "Sí", dapMed: "Ibuprofeno" }, cath: [["CVU", 0, 7], ["PICC", 7, 38]],
      rop: [[35, 2, "II", "No", "Control"], [56, 3, "II", "Sí", "Láser"], [84, 0, "III", "No", "Alta oftalmológica"]], transf: 3, feeding: "Alimentación mixta", resus: "full" },
    { ga: [28, 2], sex: "M", st: "egresado", adm: "2026-08-20", los: 62, resp: [[0, "CPAP", 40], [8, "CNAF", 30], [17, "AA", 21]], respCov: "completa", feeding: "Alimentación mixta",
      dx: ["P07.1", "P07.3", "P22.0", "P77"], us: "Normal", echo: { dap: "No" }, cath: [["CVU", 0, 8]], nec: "II (confirmada)", rop: [[20, 0, "II", "No", "Control"]], resus: "vppi" },
    { ga: [29, 4], sex: "F", st: "egresado", adm: "2026-09-01", los: 55, feeding: "Lactancia materna exclusiva", resp: [[0, "CPAP", 35], [4, "CNAF", 28], [10, "AA", 21]], respCov: "completa",
      dx: ["P07.1", "P07.3", "P22.0"], us: "Normal", echo: { dap: "No" }, cath: [["CVU", 0, 5]], rop: [[24, 0, "II", "No", "Control"]], twin: true },
    { ga: [30, 6], sex: "M", st: "egresado", adm: "2026-10-01", los: 38, resp: [[0, "CPAP", 30], [3, "AA", 21]], respCov: "completa",
      dx: ["P07.1", "P07.3", "P22.0"], us: "Normal", echo: { dap: "No" }, rop: [[28, 0, "II", "No", "Control"]], feeding: "Lactancia materna exclusiva" },
    { ga: [33, 1], sex: "M", st: "egresado", adm: "2026-10-10", los: 18, feeding: "Alimentación mixta", resp: [[0, "CPAP", 30], [2, "AA", 21]], respCov: "completa",
      dx: ["P07.3", "P22.1"], us: "Normal", echo: { dap: "No" } },
    { ga: [34, 0], sex: "F", st: "egresado", adm: "2026-10-25", los: 12, feeding: "Lactancia materna exclusiva", resp: [], respCov: "completa",
      dx: ["P07.3", "P59.9"], us: "Normal", chagas: true },
    { ga: [35, 6], sex: "F", st: "egresado", adm: "2026-11-01", los: 8, feeding: "Alimentación mixta", resp: [], respCov: "completa", dx: ["P07.3", "P70.4", "P08.1"], diabetes: true, lga: true },
    { ga: [36, 5], sex: "M", st: "egresado", adm: "2026-11-05", los: 9, resp: [], respCov: "completa", dx: ["P05.1", "P07.3"], peg: true },
    { ga: [38, 6], sex: "M", st: "egresado", adm: "2026-11-08", los: 9, resp: [[0, "CPAP", 30], [1, "AA", 21]], respCov: "completa",
      dx: ["P39.9", "P36.9"], earlySepsis: true },
    { ga: [41, 0], sex: "M", st: "egresado", adm: "2026-11-12", los: 6, resp: [[0, "CPAP", 40], [3, "AA", 21]], respCov: "completa",
      dx: ["P24.0"], meconium: true },
    { ga: [27, 1], sex: "F", st: "egresado", adm: "2026-06-02", los: 78, resp: [[0, "VMC", 50], [3, "CPAP", 30], [12, "CNAF", 28], [24, "AA", 21]],
      respCov: "completa", dx: ["P07.0", "P07.2", "P22.0", "P27.1", "H35.1"], us: "Normal", echo: { dap: "No" }, cath: [["CVU", 0, 7], ["PICC", 7, 30]],
      rop: [[35, 1, "II", "No", "Control"], [49, 2, "II", "No", "Control"], [70, 0, "III", "No", "Alta oftalmológica"]], transf: 2, feeding: "Alimentación mixta", resus: "full" },
    { ga: [30, 0], sex: "M", st: "egresado", adm: "2026-07-10", los: 45, resp: [[0, "CPAP", 35], [6, "AA", 21]], respCov: "completa",
      dx: ["P07.1", "P07.3", "P22.0", "Q25.0"], us: "HIV grado I", echo: { dap: "Sí", dapMed: "Ibuprofeno" }, cath: [["CVU", 0, 6]],
      rop: [[28, 0, "II", "No", "Control"]], feeding: "Lactancia materna exclusiva" },
    { ga: [31, 0], sex: "F", st: "egresado", adm: "2026-08-14", los: 40, resp: [[0, "CPAP", 30], [2, "AA", 21]], respCov: "completa",
      dx: ["P07.1", "P07.3", "P22.0"], rop: [[28, 0, "II", "No", "Control"]], us: "Normal", echo: { dap: "No" }, feeding: "Lactancia materna exclusiva" },
    { ga: [34, 4], sex: "M", st: "egresado", adm: "2026-09-03", los: 15, resp: [], respCov: "completa", dx: ["P07.3", "P59.9"], us: "Normal", feeding: "Alimentación mixta" },
    { ga: [36, 1], sex: "F", st: "egresado", adm: "2026-09-20", los: 9, resp: [], respCov: "completa", dx: ["P07.3", "P59.9"], feeding: "Lactancia materna exclusiva" },
    { ga: [38, 0], sex: "M", st: "egresado", adm: "2026-10-05", los: 6, resp: [[0, "CPAP", 30], [1, "AA", 21]], respCov: "completa", dx: ["P22.1"], feeding: "Lactancia materna exclusiva" },
    { ga: [39, 3], sex: "F", st: "egresado", adm: "2026-10-20", los: 5, resp: [], respCov: "completa", dx: ["P70.4", "P08.1"], diabetes: true, lga: true, feeding: "Fórmula" }
  ];

  function generate(createBlankPatient, startIndex) {
    const rnd = makeRng(20261122);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const between = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
    const dec = (lo, hi) => Math.round((lo + rnd() * (hi - lo)) * 10) / 10;
    const dni = (lo, hi) => {
      const n = String(between(lo, hi));
      return n.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    };
    const out = [];

    PROFILES.forEach((pr, i) => {
      const [gw, gd] = pr.ga;
      const preterm = gw < 37;
      const surname = pick(SURNAMES);
      const mother = `${pick(MOTHERS)} ${surname}`;
      const discharged = pr.st === "egresado";
      const admitDate = discharged ? pr.adm : addDays(REF_DATE, -pr.ago);
      const dischargeDate = discharged ? addDays(pr.adm, pr.los) : "";
      const factor = pr.peg ? 0.74 : pr.lga ? 1.24 : 0.88 + rnd() * 0.24;
      const birthWeight = Math.round(((MEAN_WEIGHT[gw] || 3300) * (pr.sex === "F" ? 0.965 : 1) * factor) / 5) * 5;

      const p = createBlankPatient({
        id: `NEO-2026-${String(startIndex + i).padStart(6, "0")}`,
        fullName: `${pr.sex === "F" ? pick(GIRLS) : pick(BOYS)} ${surname}`,
        hc: `HC-${between(90000, 99999)}`,
        motherName: mother,
        sex: pr.sex,
        birthDate: admitDate,
        admitDate,
        sector: pr.sec || "CE",
        gaWeeks: gw,
        gaDays: gd,
        birthWeight
      });
      p.motherDni = dni(28000000, 46000000);
      p.birthTime = `${String(between(0, 23)).padStart(2, "0")}:${String(between(0, 59)).padStart(2, "0")}`;
      p.birthLength = dec(gw < 28 ? 30 : gw < 32 ? 36 : gw < 37 ? 42 : 47, gw < 28 ? 34 : gw < 32 ? 41 : gw < 37 ? 47 : 52);
      p.birthHc = dec(gw < 28 ? 21 : gw < 32 ? 25 : gw < 37 ? 29 : 33, gw < 28 ? 24 : gw < 32 ? 29 : gw < 37 ? 33 : 36);
      p.status = pr.st === "egresado" ? "egresado" : pr.st;
      p.dischargeDate = dischargeDate;

      // ----- Ingreso -----
      const a = p.admission;
      const coverageRoll = rnd();
      Object.assign(a, {
        dniStatus: discharged ? "Con DNI" : "En trámite",
        rnDni: discharged ? dni(58000000, 59000000) : "",
        coverage: coverageRoll < 0.55 ? "Sin cobertura (sistema público)" : coverageRoll < 0.88 ? "Obra social" : "Prepaga",
        origin: i % 7 === 3 ? "Derivado de otra institución" : "Intramuros",
        tempC: dec(preterm ? 35.8 : 36.3, 37.0),
        baseExcess: gw <= 32 ? dec(-9, -2) : "",
        maternalAge: between(18, 39),
        parity: rnd() < 0.45 ? "Primípara" : "Multipara",
        prenatalCare: pr.syphilis ? "Sin controles" : rnd() < 0.82 ? "Controlado (5 o más controles)" : "Insuficiente (menos de 5)",
        multiple: pr.twin ? "Gemelar" : "No",
        antenatalSteroids: gw >= 35 ? "No aplica" : rnd() < 0.75 ? "Completo (2 dosis betametasona)" : "Incompleto (1 dosis)",
        mgso4: gw < 32 ? "Sí" : "No",
        hypertension: pr.peg ? "Preeclampsia" : "No",
        diabetes: pr.diabetes ? "Sí" : "No",
        vdrl: pr.syphilis ? "Reactiva" : "No reactiva",
        hivSerology: "No reactiva",
        chagas: pr.chagas ? "Reactiva" : "No reactiva",
        toxo: pr.missingToxo ? "" : rnd() < 0.6 ? "IgG no reactiva (susceptible)" : "IgG reactiva (inmune)",
        hbsag: "No reactiva",
        gbs: preterm ? "Desconocido" : rnd() < 0.8 ? "Negativo" : "Positivo",
        deliveryType: gw < 32 ? "Cesárea de urgencia" : rnd() < 0.6 ? "Vaginal espontáneo" : "Cesárea programada",
        presentation: rnd() < 0.88 ? "Cefálica" : "Podálica / pelviana",
        amnioticFluid: pr.meconium ? "Meconial" : pr.earlySepsis ? "Fétido / purulento" : "Claro",
        rpo: pr.earlySepsis ? "Sí" : rnd() < 0.2 ? "Sí" : "No",
        maternalMaxTemp: pr.earlySepsis ? 38.6 : dec(36.4, 37.4),
        apgar1: pr.asphyxia ? 2 : between(gw < 28 ? 3 : 6, gw < 28 ? 6 : 9),
        apgar5: pr.asphyxia ? 4 : between(gw < 28 ? 6 : 8, gw < 28 ? 8 : 10),
        resuscitation: pr.resus ? "Sí" : "No",
        asphyxia: pr.asphyxia ? "Sí" : "No",
        diagnoses: pr.dx
      });
      if (a.parity === "Multipara") a.parityDetail = `G${between(2, 4)} P${between(1, 2)} C${between(0, 1)} A0`;
      if (a.coverage === "Obra social") a.coverageName = pick(OBRAS.slice(0, 4));
      if (a.coverage === "Prepaga") a.coverageName = pick(OBRAS.slice(4));
      if (a.coverage === "Sin cobertura (sistema público)") a.sumar = "Sí";
      if (a.origin === "Derivado de otra institución") { a.referralFrom = pick(REFERRALS); a.transport = "Traslado neonatal en incubadora"; }
      if (pr.twin) { a.chorionicity = "Bicorial biamniótico"; a.birthOrder = 2; }
      if (pr.diabetes) { a.diabetesType = "Gestacional"; a.diabetesTx = rnd() < 0.5 ? "Insulina" : "Dieta"; }
      if (pr.syphilis) a.syphilisTx = "Sin tratamiento";
      if (pr.icter) { a.indicationProfile = "tpl-icter"; }
      if (a.rpo === "Sí") { a.rpoHours = pr.earlySepsis ? 30 : between(19, 40); a.chorio = pr.earlySepsis ? "Sí" : "No"; }
      else a.rpoHours = (i * 5) % 13; // sin usar el generador aleatorio: no altera el resto de la cohorte
      a.maternalAbx = a.gbs === "Positivo" ? "Ampicilina >= 4 h" : a.rpo === "Sí" ? "Sin antibióticos / < 2 h" : "No requerido";
      if (gw >= 35) a.examStatus = pr.earlySepsis || pr.asphyxia ? "Enfermedad clínica" : "Buen aspecto";
      if (pr.resus) {
        a.vppi = "Sí";
        a.intubation = pr.resus === "vppi" ? "No" : "Sí";
        a.chestCompressions = pr.resus === "advanced" ? "Sí" : "No";
        a.maxO2Delivery = pr.resus === "vppi" ? 40 : 60;
        a.adrenaline = pr.resus === "advanced" ? "Sí" : "No";
        if (pr.resus === "advanced") a.adrenalineDoses = 1;
      }
      if (pr.asphyxia) a.therapeuticHypothermia = "Sí";

      // ----- Hospitalización -----
      const h = p.hosp;
      const hadSupport = pr.resp.some(([, m]) => m !== "AA");
      h.respCoverage = pr.respCov;
      // Diagnósticos por sistema de la demo (MEC-A); valen también para un ingreso incompleto.
      if (pr.sysDx) {
        const TLS = global.NEOSALUD_TIMELINES;
        h.sysDiagnoses = pr.sysDx.map(([kind, day, dx, notes], k) => {
          const r = { id: `${kind}-demo-${k}`, date: TLS.isoOf(p, day), dx, notes };
          TLS.TIMELINES[kind].normalize(r, p);
          return r;
        });
      }
      h.respEvents = pr.resp.map(([day, modality, fio2, inoPpm], k) => ({
        id: `g${i}r${k}`, day, date: addDays(admitDate, day), time: `${String(between(6, 22)).padStart(2, "0")}:00`,
        event: k === 0 ? "Soporte inicial" : modality === "AA" ? "Destete a aire ambiente" : "Cambio de soporte",
        modality, fio2, peep: ["CPAP", "NIPPV", "VMC"].includes(modality) ? between(5, 7) : "", flow: modality === "CN" ? 1 : modality === "CNAF" ? 6 : "",
        ...(["VMC", "VAFO"].includes(modality) ? { ino: inoPpm ? "Sí" : "No", inoPpm: inoPpm || "" } : {})
      }));
      if (pr.st !== "ingreso_incompleto") {
        h.sdr = gw < 34 && hadSupport ? "Sí" : "No";
        if (h.sdr === "Sí" && gw < 30) { h.surfactantDoses = between(1, 2); h.surfactantRoute = gw < 27 ? "Por tubo en ventilación mecánica" : "LISA / MIST"; h.surfactantHours = between(1, 6); }
        h.pneumothorax = "No";
        h.nec = pr.nec ? "Sí" : "No";
        if (pr.nec) { h.necStage = pr.nec; h.necSurgery = "No"; }
        h.sip = "No";
        h.earlySepsis = pr.earlySepsis ? "Sí" : "No";
        if (pr.earlySepsis) h.earlySepsisCulture = "Sepsis clínica (hemocultivo negativo)";
        if (gw < 34) { h.minWeight = Math.round(birthWeight * 0.9 / 5) * 5; h.minWeightDay = between(3, 6); }
        h.cardio = { echo: pr.echo ? "Sí" : "", chd: pr.echo ? "No" : "", dap: pr.echo ? pr.echo.dap : "", dapMed: pr.echo && pr.echo.dapMed ? pr.echo.dapMed : "", dapInvasive: pr.echo && pr.echo.dap === "Sí" ? "No" : "" };
        h.neuro = { apnea: gw < 32 ? "Sí" : "No", seizures: pr.asphyxia ? "Sí" : "No", cranialUs: pr.us === undefined ? "" : pr.us, mri: "", hydrocephalus: pr.us ? "No" : "", hydroSurgery: "" };
        if (pr.hypothermia) h.neuro.therapeuticHypothermia = "Sí";
        if (pr.phototherapy) h.phototherapy = pr.phototherapy;
        if (pr.chagas) h.chagasRn = "Micrométodo negativo · serología a los 10 meses";
        if (pr.syphilis) h.syphilisRn = "Penicilina 10 días";
      }
      h.nutrCoverage = discharged || pr.ago > 10 ? "completa" : "incompleta";
      h.iaasCoverage = discharged || pr.ago > 3 ? "completa" : "incompleta";
      h.nutrEvents = [];
      if (gw < 34) {
        h.nutrEvents.push({ id: `g${i}n0`, day: 0, date: admitDate, route: "Parenteral", event: "Inicio NPT + AA", detail: "AA 3 g/kg/d" });
        h.nutrEvents.push({ id: `g${i}n1`, day: 1, date: addDays(admitDate, 1), route: "Enteral", event: "Inicio estímulo enteral", milk: "Leche materna", ccKg: 15, detail: "Calostro" });
        const full = gw < 28 ? 16 : gw < 32 ? 11 : 6;
        if ((discharged ? pr.los : pr.ago) > full) {
          h.nutrEvents.push({ id: `g${i}n2`, day: full, date: addDays(admitDate, full), route: "Enteral", event: "Alcanza 100 cc/kg/d", milk: "Leche materna", ccKg: 100, detail: "" });
          h.nutrEvents.push({ id: `g${i}n3`, day: full + 1, date: addDays(admitDate, full + 1), route: "Parenteral", event: "Suspensión NPT", detail: "" });
        }
        if (gw < 32 && (discharged ? pr.los : pr.ago) > full + 4) {
          h.nutrEvents.push({ id: `g${i}n4`, day: full + 4, date: addDays(admitDate, full + 4), route: "Enteral", event: "Fortificación leche materna", milk: "Leche materna fortificada", ccKg: 150, detail: "" });
          h.ironDay = full + 14;
          h.vitDDay = full + 2;
        }
      } else {
        h.nutrEvents.push({ id: `g${i}n0`, day: 0, date: admitDate, route: "Enteral", event: "Inicio alimentación enteral", milk: pr.feeding === "Fórmula" ? "Fórmula de inicio" : "Leche materna", ccKg: 60, detail: "" });
      }
      h.catheters = (pr.cath || []).map(([type, insertDay, removeDay], k) => ({
        id: `g${i}c${k}`, type, insertDay, removeDay, site: type === "CVU" ? "Umbilical venoso" : "Miembro superior", reason: removeDay === "" ? "" : "Fin de uso", complication: pr.iaas && type === "PICC" ? "Bacteriemia asociada" : "Ninguna"
      }));
      h.iaasEpisodes = pr.iaas ? [Object.assign({ id: `g${i}i0`, date: addDays(admitDate, pr.iaas.day), cultureConfirmed: "Sí", focus: "Hemocultivo periférico + catéter" }, pr.iaas)] : [];
      h.ropExams = (pr.rop || []).map(([day, stage, zone, plus, treatment], k) => ({ id: `g${i}rop${k}`, day, stage, zone, plus, treatment }));
      h.transfusions = Array.from({ length: pr.transf || 0 }, (_, k) => ({ id: `g${i}t${k}`, day: 5 + k * 12, component: "Glóbulos rojos desplasmatizados", indication: "Anemia del prematuro", mlKg: 15, reaction: "No" }));

      // ----- Egreso -----
      if (discharged) {
        const d = p.discharge;
        Object.assign(d, {
          date: dischargeDate, condition: "Alta a domicilio",
          weightG: Math.max(birthWeight + pr.los * 18, 2000), lengthCm: dec(44, 50), hcCm: dec(31, 35),
          feeding: pr.feeding || "Lactancia materna exclusiva", homeO2: "No",
          screenFei: "Tomada · resultado normal", screenFeiExt: "No", screenOea: "Pasa ambos oídos", screenOximetry: "Normal", screenRedReflex: "Normal",
          vacBcg: "Aplicada", vacHbv: "Aplicada",
          medications: gw < 34 ? "Hierro 2 mg/kg/día · Vitamina D 400 UI/día" : "Sin medicación",
          indications: gw < 32 ? "Control en consultorio de seguimiento de alto riesgo a los 7 días; control oftalmológico y auditivo según programa." : "Control pediátrico a las 48–72 h; pautas de alarma.",
          diagnoses: pr.dx
        });
      }

      // ----- Documentos firmados (el texto se genera al hidratar la demo) -----
      const doctor = DOCTORS[i % DOCTORS.length];
      if (pr.st !== "ingreso_incompleto") {
        Object.assign(p.admissionDraft, { validated: true, validatedBy: doctor, validatedAt: `${admitDate} ${String(between(1, 9)).padStart(2, "0")}:${String(between(0, 59)).padStart(2, "0")}` });
      }
      if (discharged) {
        Object.assign(p.epicrisisDraft, { validated: true, validatedBy: doctor, validatedAt: `${dischargeDate} 12:30` });
      }
      // ----- Nivel de cuidados y aislamiento -----
      if (pr.lv) {
        p.levelHistory = pr.lv.map(([day, level, reason], k) => Object.assign(
          { date: addDays(admitDate, day), level, reason },
          k ? { from: pr.lv[k - 1][1] } : {}
        ));
      } else {
        p.levelHistory = []; // se deriva de la EG y el nivel actual al preparar el estado
      }
      if (pr.iso) {
        p.isolation = { active: true, types: [].concat(pr.iso[0]), reason: pr.iso[1], since: addDays(admitDate, pr.iso[2]) };
      }
      out.push(p);
    });
    return out;
  }

  // Variables nuevas del ingreso v4 (docs/09) para la demo. Datos 100 % ficticios y fijos (sin el
  // generador aleatorio, para no alterar el resto de la cohorte). Solo completa lo que está vacío.
  const MEDS = ["Ninguna", "Sulfato ferroso + ácido fólico", "Levotiroxina 50 µg/día", "Ninguna", "Labetalol 200 mg c/12 h",
    "Ninguna", "Ninguna", "Amoxicilina (ITU, 3.er trimestre)"];
  const SECTORS_IN = ["Sala de partos", "Sala de partos", "Sala de partos", "Internación conjunta", "Guardia", "Sala de partos", "Consultorio"];
  function fillV4Demo(p, i) {
    const a = p.admission;
    const set = (k, v) => { if (a[k] === undefined || a[k] === "") a[k] = v; };
    set("hcv", "No reactiva");
    set("cmv", i % 9 === 4 ? "IgG −" : "IgG + / IgM −");
    let meds = MEDS[i % MEDS.length];
    if ((a.obPath || []).includes("Diabetes (gestacional o mellitus)") && a.diabetesTx === "Insulina") meds = "Insulina NPH";
    set("maternalMeds", meds);
    if (a.origin === "Intramuros") set("originSector", SECTORS_IN[i % SECTORS_IN.length]);
    if (a.bloodGas === undefined || a.bloodGas === "") a.bloodGas = "No";
    if (a.resuscitation === "Sí") set("drCpap", Number(p.gaWeeks) < 32 ? "Sí" : "No");
    if (a.bloodGas === "Sí" && a.gasBe !== "" && a.gasBe !== undefined && (a.gasPh === undefined || a.gasPh === "")) {
      // pH y bicarbonato coherentes con el exceso de base de la demo.
      const be = Number(a.gasBe);
      a.gasPh = Number((7.36 + be * 0.012).toFixed(2));
      a.gasHco3 = Number((24 + be * 0.9).toFixed(1));
      a.gasSample = "Punción";
      a.gasPuncture = "Arterial";
    }
    if ((a.obPath || []).includes("Embarazo múltiple") && (a.chorionicity === "Bicorial biamniótico")) set("weightDiscordance", "No");
    // v5: malformación con riesgo vital (predictor Neocosur, 500–1.500 g) e hipotermia terapéutica (Neurológico).
    const bw = Number(p.birthWeight);
    if (bw >= 500 && bw <= 1500) set("lifeThreateningMalformation", "No");
    p.hosp = p.hosp || {};
    p.hosp.neuro = p.hosp.neuro || {};
    if (p.hosp.neuro.therapeuticHypothermia === undefined) p.hosp.neuro.therapeuticHypothermia = "No";
  }

  // ---------------------------------------------------------------------------
  // Demo completa (PED-07): completa las variables que la cohorte dejaba vacías con valores ficticios
  // coherentes con el perfil de cada bebé, para que el médico recorra el flujo entero. Los ingresos
  // pendientes (demoGaps) quedan con huecos a propósito: muestran «Sin responder».
  // ---------------------------------------------------------------------------
  const FATHERS = ["Matías", "Lucas", "Nicolás", "Diego", "Martín", "Ezequiel", "Gonzalo", "Leandro", "Pablo", "Sebastián", "Cristian", "Hernán"];
  const DEMO_EXTRAS = {
    // Aislamiento protector: inmunocomprometido sin infección (pedido del médico, audio 2).
    "NEO-2026-000006": (p) => { p.isolation = { active: true, types: ["Protector"], reason: "Neutropenia severa (RAN < 500) sin infección", since: addDays(p.admitDate, 3) }; },
    // Alta pendiente: egresó y falta escribir la medicación al alta, así que la epicrisis no se puede firmar.
    "NEO-2026-000022": (p) => {
      p.epicrisisDraft = Object.assign({}, p.epicrisisDraft, { validated: false, validatedBy: "", validatedAt: "" });
      p.discharge.requiresMeds = "Sí";
      p.discharge.medications = "";
    }
  };

  // Asfixia con hipotermia en curso (docs/13 PED-30): convulsiones, EEGa y ecografía del primer día. La
  // duración y el recalentamiento quedan sin responder: todavía no pasaron.
  function demoAsphyxia(p) {
    const h = p.hosp || (p.hosp = {});
    const n = h.neuro || (h.neuro = {});
    if (n.therapeuticHypothermia !== "Sí" || h.neuroImaging !== undefined) return;
    const TLS = global.NEOSALUD_TIMELINES;
    n.seizures = "Sí";
    n.acd1 = "Fenobarbital";
    n.acdFinal = ["Fenobarbital"];
    h.neuroImaging = [[0, { type: "EEGa", eegFinding: "Con crisis eléctricas" }], [1, { type: "Ecografía cerebral", usFinding: "Sin hallazgos" }]].map(([day, rec], k) => {
      const r = Object.assign({ id: `nimg-demo-${p.id}-${k}`, date: TLS.isoOf(p, day) }, rec);
      TLS.TIMELINES.neuroimg.normalize(r, p);
      return r;
    });
    ["cranialUs", "mri"].forEach((k) => delete n[k]);
  }

  function completeDemo(p, i) {
    if (p.status === "ingreso_incompleto") { demoAsphyxia(p); p.demoGaps = true; return; }
    const a = p.admission || (p.admission = {});
    const h = p.hosp || (p.hosp = {});
    const d = p.discharge || (p.discharge = {});
    const empty = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
    const set = (obj, k, v) => { if (empty(obj[k])) obj[k] = v; };
    const ga = Number(p.gaWeeks);
    const bw = Number(p.birthWeight);
    const preterm = ga < 37;
    const surname = String(p.fullName || "").split(" ").slice(-1)[0];

    // Ingreso
    set(a, "fatherName", `${FATHERS[i % FATHERS.length]} ${surname}`);
    set(a, "idBand", "Sí");
    set(a, "gaMethod", i % 4 === 1 ? "FUM confiable" : i % 4 === 2 ? "Ecografía tardía (≥ 14 sem)" : "Ecografía precoz (< 14 sem)");
    set(a, "substanceUse", i % 11 === 7 ? "Tabaco" : "No");
    set(a, "veganDiet", "No");
    set(a, "otherSerology", "No se solicitaron otras");
    set(a, "cordClamping", ga < 32 || a.resuscitation === "Sí" ? "Inmediato (< 30 s)" : "Tardío (≥ 30–60 s)");
    if (Number(a.apgar5) < 7) set(a, "apgar10", Math.min(10, Number(a.apgar5) + 2));
    set(a, "chorioHisto", "No");
    if (a.resuscitation === "Sí") set(a, "drSurfactant", ga < 28 ? "Sí" : "No");
    set(a, "toxo", "IgG reactiva (inmune)");
    set(a, "rpoHours", a.rpo === "Sí" ? 20 : 0);
    set(a, "hba1c", 5.8);
    if (bw >= 500 && bw <= 1500) set(a, "lifeThreateningMalformation", "No");
    if (ga >= 34) set(a, "examStatus", a.resuscitation === "Sí" ? "Equívoco" : "Buen aspecto");

    // Hospitalización
    set(h, "sdr", ga < 34 && (h.respEvents || []).some((e) => e.modality !== "AA") ? "Sí" : "No");
    set(h, "surfactant", h.surfactantDoses ? "Sí" : "No");
    set(h, "pneumothorax", "No");
    set(h, "earlySepsis", "No");
    set(h, "nec", "No");
    set(h, "sip", "No");
    set(h, "colonization", (p.isolation && p.isolation.active && /KPC/.test(p.isolation.reason || "")) ? "Sí" : "No");
    if (h.colonization === "Sí") set(h, "colonizationDetail", "Klebsiella pneumoniae productora de carbapenemasa (KPC)");
    set(h, "npt", ga < 32 ? "Sí" : "No");
    set(h, "enteralFullDay", ga < 28 ? 16 : ga < 32 ? 10 : ga < 35 ? 4 : 1);
    set(h, "b12Study", "No");
    if (ga < 34) { set(h, "zincDay", 14); set(h, "ironDay", 28); set(h, "vitDDay", 14); }
    if (ga < 32) { set(h, "vitAcdDay", 14); set(h, "phosphateDay", 10); set(h, "calciumDay", 10); }
    else { set(h, "ironDay", 30); set(h, "vitDDay", 7); }
    if (ga < 32 || bw < 1500) set(h, "biweeklyLabs", "Sí");
    set(h, "minWeight", Math.round((bw * (preterm ? 0.9 : 0.94)) / 5) * 5);
    set(h, "minWeightDay", preterm ? 5 : 3);
    h.cardio = h.cardio || {};
    set(h.cardio, "echo", ga < 32 ? "Sí" : "No");
    set(h.cardio, "chd", "No");
    h.neuro = h.neuro || {};
    set(h.neuro, "apnea", ga < 32 ? "Sí" : "No");
    set(h.neuro, "seizures", "No");
    // Formato viejo de la guía («Normal», «No realizada») → «¿Se realizó?» + hallazgo; si no, la poda lo borraría.
    const legacy = (doneKey, valKey) => {
      const v = h.neuro[valKey];
      if (!empty(h.neuro[doneKey]) || empty(v)) return false;
      h.neuro[doneKey] = v === "No realizada" ? "No" : "Sí";
      h.neuro[valKey] = v === "No realizada" ? "" : v === "Normal" ? "Sin hallazgos" : v;
      return true;
    };
    if (!legacy("usDone", "cranialUs") && empty(h.neuro.usDone)) {
      if (ga < 34) { h.neuro.usDone = "Sí"; h.neuro.cranialUs = "Sin hallazgos"; } else h.neuro.usDone = "No";
    }
    if (!legacy("mriDone", "mri") && empty(h.neuro.mriDone)) h.neuro.mriDone = "No";
    demoNeuroImaging(p, ga);
    demoCardio(p);
    if ((h.neuroImaging || []).length) set(h.neuro, "hydrocephalus", "No");
    set(h, "otherProcedures", "No");
    if (h.nec === "Sí") { set(h, "necStage", "II (confirmada)"); set(h, "necSurgery", "No"); }

    // Egreso
    if (p.status === "fallecido") set(d, "deathImmediate", "Falla multiorgánica");
    if (d.homeO2 === "Sí") set(d, "homeO2Flow", 0.5);

    if (DEMO_EXTRAS[p.id]) DEMO_EXTRAS[p.id](p);
  }

  // Neuroimagen de la demo (PED-14): las preguntas «¿se realizó?» pasan a estudios con fecha ficticia.
  // Facundo Aguirre es el caso de aceptación: 4 ecografías (HIV II en la segunda) y 1 RMN.
  const NEURO_DEMO = {
    "NEO-2026-000014": [[3, "Ecografía cerebral", "HIV grado I"], [7, "Ecografía cerebral", "HIV grado II"],
      [14, "Ecografía cerebral", "HIV grado I"], [28, "Ecografía cerebral", "Sin hallazgos"], [-1, "Resonancia magnética", "Sin hallazgos"]]
  };
  function demoNeuroImaging(p, ga) {
    const h = p.hosp;
    const n = h.neuro;
    if (h.neuroImaging !== undefined) return;
    const TLS = global.NEOSALUD_TIMELINES;
    const ENG = global.NEOSALUD_ENGINE;
    const last = TLS.dayOf(p, p.dischargeDate || (ENG && ENG.REF_DATE) || "");
    const plan = NEURO_DEMO[p.id] || [
      ...(n.usDone === "Sí" ? [[3, "Ecografía cerebral", n.cranialUs]] : []),
      ...(n.usDone === "Sí" && ga < 32 ? [[28, "Ecografía cerebral", n.cranialUs]] : []),
      ...(n.mriDone === "Sí" ? [[-1, "Resonancia magnética", n.mri]] : [])
    ];
    h.neuroImaging = plan
      .map(([day, type, finding]) => [day < 0 ? last : day, type, finding])
      .filter(([day]) => day !== "" && Number(day) <= Number(last))
      .map(([day, type, finding], k) => {
        const r = { id: `nimg-demo-${p.id}-${k}`, date: TLS.isoOf(p, day), type,
          [type === "Ecografía cerebral" ? "usFinding" : "mriFinding"]: finding || "" };
        TLS.TIMELINES.neuroimg.normalize(r, p);
        return r;
      });
    ["usDone", "cranialUs", "mriDone", "mri"].forEach((k) => delete n[k]);
  }

  // Evaluación cardiovascular de la demo (PED-11): «Ecocardiograma: Sí» pasa a eventos con fecha ficticia.
  // Facundo Aguirre es el caso de aceptación: 3 ecocardiogramas y 2 ciclos de ibuprofeno; Alma Ríos
  // suma HTP con DVA.
  const CARDIO_DEMO = {
    "NEO-2026-000014": [
      [3, { echo: "Sí", dap: "Sí", dapTx: "Ibuprofeno", dapCycle: 1, dapInvasive: "No", ventDysf: "No", htp: "No", dva: "No" }],
      [6, { echo: "Sí", dap: "Sí", dapTx: "Ibuprofeno", dapCycle: 2, dapInvasive: "No", ventDysf: "No", htp: "No", dva: "No" }],
      [10, { echo: "Sí", dap: "No", ventDysf: "No", htp: "No", dva: "No", notes: "Ductus cerrado" }]
    ],
    "NEO-2026-000001": [
      [1, { echo: "Sí", dap: "Sí", dapTx: "Ninguno", dapInvasive: "No", ventDysf: "Sí", htp: "Sí", dva: "Sí", dvaDrugs: "Dopamina, milrinona", dvaEnd: 4 }],
      [4, { echo: "Sí", dap: "Sí", dapTx: "Ibuprofeno", dapCycle: 1, dapInvasive: "No", ventDysf: "No", htp: "No", dva: "No" }],
      [20, { echo: "Sí", dap: "Sí", dapTx: "Ninguno", dapInvasive: "Ligadura quirúrgica", ventDysf: "No", htp: "No", dva: "No" }]
    ]
  };
  function demoCardio(p) {
    const h = p.hosp;
    const c = h.cardio || (h.cardio = {});
    if (h.cardioEvents !== undefined) return;
    const TLS = global.NEOSALUD_TIMELINES;
    const drug = c.dapMed && c.dapMed !== "No" ? c.dapMed : "";
    const plan = CARDIO_DEMO[p.id] || (c.echo === "Sí"
      ? [[3, { echo: "Sí", dap: c.dap || "", ...(c.dap === "Sí" ? { dapTx: drug || "Ninguno", dapCycle: drug ? 1 : "", dapInvasive: c.dapInvasive || "No" } : {}),
        ventDysf: "No", htp: "No", dva: "No" }]]
      : []);
    h.cardioEvents = plan.map(([day, rec], k) => {
      const r = Object.assign({ id: `cardio-demo-${p.id}-${k}`, date: TLS.isoOf(p, day) }, rec, rec.dvaEnd ? { dvaEnd: TLS.isoOf(p, rec.dvaEnd) } : {});
      TLS.TIMELINES.cardio.normalize(r, p);
      return r;
    });
    ["echo", "dap", "dapMed", "dapInvasive"].forEach((k) => delete c[k]);
  }

  // Respuestas de la demo ficticia que se deducen de lo cargado (antes las completaba la app al abrir,
  // también en pacientes nuevos; ahora solo corre al crear la demo). Solo escribe donde no hay respuesta.
  function deriveDemoAnswers(p) {
    const h = p.hosp || (p.hosp = {});
    const d = p.discharge || (p.discharge = {});
    const set = (obj, key, val) => { if (obj[key] === undefined) obj[key] = val; };
    const yn = (cond) => (cond ? "Sí" : "No");
    const ga = Number(p.gaWeeks);
    const bw = Number(p.birthWeight);
    const alive = d.condition && d.condition !== "Fallecido";
    const caths = (h.catheters || []).map((c) => c.type);
    // docs/17 PED-60 y PED-67. Números ficticios; los ingresos sin terminar quedan sin responder.
    if (p.status !== "ingreso_incompleto") {
      p.admission = p.admission || {};
      set(p.admission, "caseNumber", String(481200 + (Number(String(p.id).replace(/\D/g, "").slice(-3)) || 0) * 37));
      set(p.admission, "readmission", "No");
    }
    set(h, "surfactant", h.surfactantDoses ? "Sí" : h.sdr ? "No" : "");
    set(h, "iaas", yn((h.iaasEpisodes || []).length));
    set(h, "npt", (h.nutrEvents || []).length ? yn(h.nutrEvents.some((e) => e.route === "Parenteral")) : "");
    set(h, "transfusionNeeded", yn((h.transfusions || []).length));
    set(h, "surgeryDuring", yn((h.surgeries || []).length));
    // Quien se internó por ictericia tuvo hiperbilirrubinemia: sin esto la epicrisis no diría de qué se trató.
    const jaundice = [...((p.admission || {}).diagnoses || []), ...(d.diagnoses || [])].some((c) => /^P59/.test(c));
    if (jaundice && h.phototherapy !== "No") h.phototherapy = "Sí";
    set(h, "phototherapy", ga ? yn(ga < 35) : "");
    // Metabólico (PED-16): eventos con fecha, no la pregunta vieja. Menos de 1.800 g: hipoglucemia del
    // día 1 con aumento del flujo; menos de 1.000 g, además hiperglucemia con insulina y una hiponatremia.
    if (h.metabEvents === undefined && bw) {
      const TLS = global.NEOSALUD_TIMELINES;
      const ev = (k, day, extra) => Object.assign({ id: `metab-demo-${p.id}-${k}`, date: TLS.isoOf(p, day), day }, extra);
      h.metabEvents = [];
      if (bw < 1800) h.metabEvents.push(ev(0, 1, { alteration: "Hipoglucemia", bolus: "No", flowUp: "Sí", glucagon: "No", labValue: 38 }));
      if (bw < 1000) {
        h.metabEvents.push(ev(1, 4, { alteration: "Hiperglucemia", insulin: "Sí", labValue: 245 }));
        h.metabEvents.push(ev(2, 6, { alteration: "Hiponatremia", labValue: 128, notes: "Corrección con aporte de sodio" }));
      }
      h.metabEvents = h.metabEvents.filter((e) => e.date);
    }
    set(h, "thrombocytopenia", yn((h.transfusions || []).some((t) => /plaqueta/i.test(t.component))));
    set(h, "coombs", "Negativo");
    // Hiperbilirrubinemia y grupo sanguíneo de la demo (ficticios y deterministas por paciente).
    set(h, "hyperbili", h.phototherapy === "Sí" ? "Sí" : h.phototherapy === "No" ? "No" : "");
    if (h.hyperbili === "Sí") {
      if (h.phototherapy === "Sí") set(h, "phototherapyType", ga >= 35 ? "Intensiva" : "Simple");
      set(h, "exchangeTransfusion", "No");
      set(h, "ivig", "No");
    }
    // Un hito con día posterior a la internación no pasó: queda sin responder.
    const lastDay = Math.round((new Date(d.date || REF_DATE) - new Date(p.birthDate)) / 864e5);
    ["ironDay", "vitDDay", "zincDay", "vitAcdDay", "phosphateDay", "calciumDay", "enteralFullDay"].forEach((k) => { if (Number(h[k]) > lastDay) h[k] = ""; });
    if (Number(h.minWeightDay) > lastDay) h.minWeightDay = lastDay;
    const groups = ["0 Rh (+)", "A Rh (+)", "0 Rh (+)", "B Rh (+)", "A Rh (+)", "0 Rh (−)", "AB Rh (+)", "0 Rh (+)"];
    const seed = Number(String(p.id).replace(/\D/g, "").slice(-3)) || 0;
    set(h, "motherBloodGroup", groups[seed % groups.length]);
    set(h, "rnBloodGroup", groups[(seed * 3 + 1) % groups.length]);
    if (ga < 32 || bw < 1500) set(h, "ropScreening", (h.ropExams || []).length ? "Sí" : "");
    h.access = h.access || {};
    [["cvu", "CVU"], ["cau", "CAU"], ["picc", "PICC"], ["cvc", "CVC"]].forEach(([k, t]) => set(h.access, k, yn(caths.includes(t))));
    if (alive) {
      set(d, "healthStatus", d.homeO2 === "Sí" || ga < 32 ? "Con patología en seguimiento" : "Sano");
      // «Sin medicación» / «Ninguna» es un No, no un texto de medicación.
      if (d.requiresMeds === undefined) {
        const none = !d.medications || /^(sin medicaci|ningun|no$)/i.test(String(d.medications).trim());
        d.requiresMeds = yn(!none);
        if (none) d.medications = "";
      }
    }
  }

  // Ingreso firmado de ejemplo con las indicaciones completas (docs/17 PED-59), para ver cómo se llega a la
  // dosis final en la hoja. Los valores son los que dio el médico al explicar el pedido. Solo en el
  // paciente ficticio y si su ingreso no se tocó.
  function demoIndications(patients) {
    const p = patients.find((x) => x.id === "NEO-2026-000003" && x.fullName === "Sofía Benítez");
    const dr = p && p.admissionDraft;
    if (!dr || dr.validatedAt !== "2026-11-03 13:20" || (dr.versions || []).length || dr.text !== dr.generatedText) return false;
    const next = String(dr.text)
      .replace("carga _____ mg/kg; mantenimiento _____ mg/kg/día", "carga 20 mg/kg; mantenimiento 10 mg/kg/día")
      .replace("PHP _____ ml/kg/día, con flujo de Dx _____ mg/kg/min", "PHP 60 ml/kg/día, con flujo de Dx 4 mg/kg/min");
    if (next === dr.text) return false;
    dr.text = dr.generatedText = next;
    return true;
  }

  // ---------------------------------------------------------------------------
  // Recepciones (PED-06): libro de todos los nacimientos recibidos en sala de partos, se internen o no.
  // Los internados nacidos en el último mes en la institución tienen su recepción vinculada; el resto
  // son recién nacidos que fueron a internación conjunta con su madre. Datos 100 % ficticios.
  // ---------------------------------------------------------------------------
  const REC_KEYS = ["deliveryType", "presentation", "amnioticFluid", "apgar1", "apgar5", "apgar10", "resuscitation", "vppi", "drCpap",
    "intubation", "chestCompressions", "adrenaline", "adrenalineDoses", "maxO2Delivery", "drSurfactant"];
  const REC_PATIENT_KEYS = ["motherName", "motherDni", "sex", "gaWeeks", "gaDays", "birthWeight"];

  function generateReceptions(patients, receivedByList) {
    const rnd = makeRng(20261203);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const between = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
    const who = receivedByList && receivedByList.length ? receivedByList : DOCTORS;
    const since = addDays(REF_DATE, -30);
    const out = [];
    const fromPatient = patients.filter((p) => p.birthDate && p.birthDate >= since && p.birthDate <= REF_DATE
      && (p.admission || {}).origin !== "Derivado de otra institución");
    for (const p of fromPatient) {
      const f = {};
      for (const k of REC_PATIENT_KEYS) f[k] = p[k] === undefined ? "" : p[k];
      for (const k of REC_KEYS) f[k] = (p.admission || {})[k] === undefined ? "" : p.admission[k];
      out.push({ date: p.birthDate, time: p.birthTime || "", f, destination: "Neonatología", level: p.levelHistory && p.levelHistory[0] ? p.levelHistory[0].level : p.sector || "",
        patientId: p.id, receivedBy: pick(who), source: "formulario" });
    }
    // Recién nacidos sanos que van con la madre (no se internan).
    const target = Math.max(28, out.length + 18);
    while (out.length < target) {
      const gw = between(36, 41);
      const sex = rnd() < 0.5 ? "F" : "M";
      const surname = pick(SURNAMES);
      const cesarean = rnd() < 0.35;
      const date = addDays(REF_DATE, -between(0, 30));
      const resus = rnd() < 0.08;
      const f = {
        motherName: `${pick(MOTHERS)} ${surname}`, motherDni: String(between(28000000, 46000000)).replace(/\B(?=(\d{3})+(?!\d))/g, "."),
        sex, gaWeeks: gw, gaDays: between(0, 6), birthWeight: Math.round(((MEAN_WEIGHT[gw] || 3300) * (0.88 + rnd() * 0.24)) / 5) * 5,
        deliveryType: cesarean ? (rnd() < 0.5 ? "Cesárea programada" : "Cesárea de urgencia") : "Vaginal espontáneo",
        presentation: rnd() < 0.93 ? "Cefálica" : "Podálica / pelviana", amnioticFluid: rnd() < 0.88 ? "Claro" : "Meconial",
        apgar1: resus ? between(5, 7) : between(8, 9), apgar5: between(9, 10), apgar10: "",
        resuscitation: resus ? "Sí" : "No", vppi: resus ? "Sí" : "", drCpap: resus ? "No" : "", intubation: resus ? "No" : "",
        chestCompressions: resus ? "No" : "", adrenaline: resus ? "No" : "", adrenalineDoses: "", maxO2Delivery: resus ? 30 : "", drSurfactant: resus ? "No" : ""
      };
      const dest = out.length % 13 === 5 ? "Derivado a otra institución" : "Internación conjunta";
      out.push({ date, time: `${String(between(0, 23)).padStart(2, "0")}:${String(between(0, 59)).padStart(2, "0")}`, f, destination: dest, level: "", patientId: "",
        receivedBy: pick(who), source: out.length % 6 === 2 ? "foto" : "formulario" });
    }
    out.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    return out.map((r, i) => Object.assign({ id: `REC-2026-${String(out.length - i).padStart(4, "0")}` }, r));
  }

  // Recepciones de los meses anteriores (docs/17 PED-65), para que el tablero tenga con qué comparar. Van
  // aparte de generateReceptions para no cambiar las del último mes. Ficticias, con un embarazo doble, un
  // fallecido en otro hospital y estados a los 28 días sin responder, como en la vida real.
  function generateReceptionHistory(patients, receivedByList) {
    const rnd = makeRng(20261231);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const between = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
    const who = receivedByList && receivedByList.length ? receivedByList : DOCTORS;
    const FROM = "2026-06-01";
    const until = addDays(REF_DATE, -31);
    const clock = () => `${String(between(0, 23)).padStart(2, "0")}:${String(between(0, 59)).padStart(2, "0")}`;
    const out = patients.filter((p) => p.birthDate >= FROM && p.birthDate <= until && (p.admission || {}).origin === "Intramuros").map((p) => {
      const f = {};
      for (const k of REC_PATIENT_KEYS) f[k] = p[k] === undefined ? "" : p[k];
      for (const k of REC_KEYS) f[k] = (p.admission || {})[k] === undefined ? "" : p.admission[k];
      return { date: p.birthDate, time: p.birthTime || "", f, destination: "Neonatología", level: p.levelHistory && p.levelHistory[0] ? p.levelHistory[0].level : "",
        patientId: p.id, receivedBy: pick(who), source: "formulario" };
    });
    for (let day = FROM; day <= until; day = addDays(day, 1)) {
      const special = ["2026-08-06", "2026-09-12", "2026-10-03"].includes(day);
      if (rnd() > 0.78 && !special) continue;
      const gw = between(36, 41);
      const surname = pick(SURNAMES);
      const resus = rnd() < 0.07;
      const twin = day === "2026-09-12";
      const base = {
        motherName: `${pick(MOTHERS)} ${surname}`, motherDni: String(between(28000000, 46000000)).replace(/\B(?=(\d{3})+(?!\d))/g, "."),
        sex: rnd() < 0.5 ? "F" : "M", gaWeeks: gw, gaDays: between(0, 6), birthWeight: Math.round((MEAN_WEIGHT[gw] * (0.88 + rnd() * 0.24)) / 5) * 5,
        deliveryType: rnd() < 0.36 ? (rnd() < 0.5 ? "Cesárea programada" : "Cesárea de urgencia") : "Vaginal espontáneo",
        presentation: rnd() < 0.94 ? "Cefálica" : "Podálica / pelviana", amnioticFluid: rnd() < 0.88 ? "Claro" : "Meconial",
        apgar1: resus ? between(5, 7) : between(8, 9), apgar5: between(9, 10), apgar10: "",
        resuscitation: resus ? "Sí" : "No", vppi: resus ? "Sí" : "", drCpap: resus ? "No" : "", intubation: resus ? "No" : "",
        chestCompressions: resus ? "No" : "", adrenaline: resus ? "No" : "", adrenalineDoses: "", maxO2Delivery: resus ? 30 : "", drSurfactant: resus ? "No" : ""
      };
      const time = clock();
      const by = pick(who);
      const referred = day === "2026-08-06" || day === "2026-10-03";
      const fu = rnd();
      const add = (f, extra) => out.push(Object.assign({ date: day, time, f, destination: referred ? "Derivado a otra institución" : "Internación conjunta", level: "", patientId: "", receivedBy: by, source: "formulario" }, extra));
      const alive = fu < 0.8 ? { status28: { state: "Vivo", by } } : {};
      if (day === "2026-08-06") add(base, { status28: { state: "Fallecido", deathDate: addDays(day, 5), by } });
      else add(base, alive);
      if (twin) add(Object.assign({}, base, { sex: base.sex === "F" ? "M" : "F", birthWeight: base.birthWeight - 140 }), alive);
    }
    out.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    const count = {};
    return out.slice().reverse().map((r) => {
      const ym = r.date.slice(0, 7);
      count[ym] = (count[ym] || 0) + 1;
      return Object.assign({ id: `REC-${ym}-${String(count[ym]).padStart(3, "0")}` }, r);
    }).reverse();
  }

  global.NEOSALUD_COHORT = { patchSeed, generate, fillV4Demo, completeDemo, deriveDemoAnswers, demoIndications, generateReceptions, generateReceptionHistory, REC_KEYS, REC_PATIENT_KEYS };
})(window);
