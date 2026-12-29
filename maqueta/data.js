(function (global) {
  const ROLES = [
    {
      id: "planta",
      name: "Dra. Elena Torres",
      matricula: "MN 142.810",
      roleLabel: "Neonatóloga de planta",
      initials: "ET",
      permissions: {
        createPatient: true,
        editClinical: true,
        signDraft: true,
        importFiles: true,
        exportFull: true,
        admin: false
      }
    },
    {
      id: "guardia",
      name: "Dr. Lucas Benítez",
      matricula: "MN 168.420",
      roleLabel: "Médico de guardia",
      initials: "LB",
      permissions: {
        createPatient: true,
        editClinical: true,
        signDraft: true,
        importFiles: true,
        exportFull: false,
        admin: false
      }
    },
    {
      id: "enfermeria",
      name: "Lic. Martín Vera",
      matricula: "ME 49.210",
      roleLabel: "Jefe de Enfermería",
      initials: "MV",
      permissions: {
        createPatient: true,
        editClinical: true,
        signDraft: false,
        importFiles: true,
        exportFull: false,
        admin: false
      }
    },
    {
      id: "jefatura",
      name: "Dra. Carolina Méndez",
      matricula: "MN 109.304",
      roleLabel: "Jefa de Neonatología",
      initials: "CM",
      permissions: {
        createPatient: true,
        editClinical: true,
        signDraft: true,
        importFiles: true,
        exportFull: true,
        admin: true
      }
    },
    {
      id: "direccion",
      name: "Dra. Paula Ibarra",
      matricula: "MN 98.512",
      roleLabel: "Dirección · Solo consulta",
      initials: "PI",
      permissions: {
        createPatient: false,
        editClinical: false,
        signDraft: false,
        importFiles: false,
        exportFull: false,
        admin: false
      }
    }
  ];

  // Permisos que administra la jefatura (docs/08 §2) y para qué sirve cada rol.
  const PERMISSIONS = [
    ["viewClinical", "Ver historias clínicas", "Inicio, fichas, estadísticas y exportación"],
    ["receptions", "Cargar recepciones", "Libro de recepción de nacimientos"],
    ["createPatient", "Ingresar pacientes", "Alta rápida y ficha de ingreso"],
    ["editClinical", "Cargar datos clínicos", "Ficha, sistemas, cronologías y egreso"],
    ["signDraft", "Firmar", "Validar ingresos y epicrisis"],
    ["importFiles", "Importar datos", "Planillas y documentos"],
    ["exportFull", "Exportar la base completa", "Excel maestro y JSON con identificación"],
    ["admin", "Administrar usuarios", "Altas, bajas, roles y permisos"]
  ];
  const ROLE_INFO = {
    jefatura: "Conduce el servicio: carga, firma y administra usuarios y permisos.",
    planta: "Atiende y documenta la internación completa; firma ingresos y epicrisis.",
    guardia: "Ingresa y evoluciona pacientes en la guardia; firma, sin exportar la base completa.",
    residente: "Carga ingresos y evoluciones; las firma un médico de planta o de guardia.",
    enfermeria: "Ingresa pacientes y registra soporte, accesos, transfusiones y controles; no firma.",
    obstetricia: "Carga las recepciones de los nacimientos. No ve historias clínicas ni interna.",
    direccion: "Consulta historias, tableros y estadísticas sin modificar nada."
  };
  // Nombre de cada rol (la función, no la persona) y orden en que se muestran.
  const ROLE_LABELS = {
    jefatura: "Jefatura de Neonatología",
    planta: "Neonatología de planta",
    guardia: "Guardia médica",
    residente: "Residencia",
    enfermeria: "Enfermería",
    obstetricia: "Obstetricia",
    direccion: "Dirección · solo consulta"
  };
  const ROLE_ORDER = ["jefatura", "planta", "guardia", "residente", "enfermeria", "obstetricia", "direccion"];

  // Usuarios iniciales además de los perfiles de demostración.
  const EXTRA_USERS = [
    { id: "u-residente", name: "Dra. Sofía Ruiz", matricula: "MN 175.033", initials: "SR", roleId: "residente", active: true },
    { id: "u-enfermeria-2", name: "Lic. Ana Paz", matricula: "ME 51.877", initials: "AP", roleId: "enfermeria", active: true },
    { id: "u-obstetricia", name: "Dra. Julia Ferreyra", matricula: "MN 151.204", initials: "JF", roleId: "obstetricia", active: true }
  ];
  const EXTRA_ROLES = [
    { id: "residente", label: "Residente", permissions: { createPatient: true, editClinical: true, signDraft: false, importFiles: false, exportFull: false, admin: false } },
    // docs/15 PED-55: solo Recepciones.
    { id: "obstetricia", label: "Obstetricia", permissions: { viewClinical: false, receptions: true, createPatient: false, editClinical: false, signDraft: false, importFiles: false, exportFull: false, admin: false } }
  ];

  // Niveles de cuidado (no sectores físicos): el bebé se clasifica por lo que requiere y cambia
  // de nivel durante la internación según criterios del servicio. `rank` ordena de mayor a menor
  // complejidad para saber si un pase es escalada o descenso. El campo del paciente sigue
  // llamándose `sector` por compatibilidad, pero guarda el id del nivel. Capacidades provisorias.
  const SECTORS = [
    { id: "UCI", name: "UCI", full: "Unidad de Cuidados Intensivos", rank: 1 },
    { id: "UTI1", name: "UTI 1", full: "Terapia intermedia de alto requerimiento", rank: 2 },
    { id: "UTI2", name: "UTI 2", full: "Terapia intermedia de bajo requerimiento", rank: 3 },
    { id: "CE", name: "Cuidados especiales", full: "Cuidados básicos", rank: 4 }
  ];
  // Las cunas son del servicio y son intercambiables: el nivel no tiene cunas propias
  // (médico, 03/12/2026). Se edita en Configuración.
  const SERVICE_BEDS = 12;

  // El aislamiento es transversal: puede indicarse en cualquier nivel de cuidados.
  // Precauciones que usa el servicio (audio del 03/12/2026). Se pueden combinar.
  const ISOLATION_TYPES = ["Contacto", "Gotas", "Respiratorio", "Protector"];
  const ISOLATION_HINTS = { Protector: "Paciente inmunocomprometido sin infección" };
  // Tipos viejos de la maqueta → tipos actuales.
  const LEGACY_ISOLATION = { "Aéreo": ["Respiratorio"], "Contacto y gotas": ["Contacto", "Gotas"] };

  // Recorrido por niveles cuando el paciente no trae uno: arranca en el nivel que corresponde
  // a su EG (o en el actual si es más alto) y desciende hasta el nivel actual repartiendo los días.
  function deriveLevelHistory(p, refDate) {
    if (!p.sector || !p.admitDate) return [];
    const rankOf = (id) => (SECTORS.find((s) => s.id === id) || { rank: 4 }).rank;
    const gw = Number(p.gaWeeks);
    const startRank = Math.min(rankOf(p.sector), !Number.isFinite(gw) || p.gaWeeks === "" ? rankOf(p.sector) : gw < 32 ? 1 : gw < 35 ? 2 : 3);
    const path = SECTORS.filter((s) => s.rank >= startRank && s.rank <= rankOf(p.sector)).map((s) => s.id);
    const end = p.dischargeDate || refDate;
    const days = Math.max(0, Math.round((Date.parse(end) - Date.parse(p.admitDate)) / 86400000));
    const weights = [0.4, 0.3, 0.2, 0.1].slice(0, path.length);
    const total = weights.reduce((a, b) => a + b, 0);
    let offset = 0;
    return path.map((level, i) => {
      const date = new Date(Date.parse(p.admitDate) + offset * 86400000).toISOString().slice(0, 10);
      offset += Math.round((days * weights[i]) / total);
      return i === 0
        ? { date, level, reason: "Ingreso" }
        : { date, level, from: path[i - 1], reason: "Mejoría clínica" };
    });
  }

  function ensureCareFields(p, refDate) {
    if (!p.isolation) p.isolation = { active: false, types: [], reason: "", since: "" };
    if (!Array.isArray(p.isolation.types)) {
      const old = p.isolation.type || "";
      p.isolation.types = old ? (LEGACY_ISOLATION[old] || [old]).filter((t) => ISOLATION_TYPES.includes(t)) : [];
    }
    delete p.isolation.type;
    if (!Array.isArray(p.levelHistory) || !p.levelHistory.length) p.levelHistory = deriveLevelHistory(p, refDate);
    return p;
  }

  // Diagnósticos con su equivalente SNOMED CT (International Edition 2026-07-01). Cada código se
  // verificó el 28/11/2026 con un servidor de terminología FHIR (activo y con el significado esperado).
  // snomed: null → la edición internacional no tiene un concepto equivalente 1:1; se elige a mano.
  // Producción: edición en español / extensión argentina y el mapa oficial CIE-10 ↔ SNOMED CT.
  const CIE10_CATALOG = [
    { code: "P07.0", label: "Peso extremadamente bajo al nacer (< 1000 g)", snomed: "276612004", snomedTerm: "Extremely low birth weight infant" },
    { code: "P07.1", label: "Otro peso bajo al nacer (1000–2499 g)", snomed: "276610007", snomedTerm: "Low birth weight infant" },
    { code: "P07.2", label: "Inmaturidad extrema (< 28 semanas)", snomed: "1371410005", snomedTerm: "Extremely preterm infant less than 28 completed weeks gestation" },
    { code: "P07.3", label: "Otros recién nacidos pretérmino (28–36+6 semanas)", snomed: "1371409000", snomedTerm: "Preterm infant less than 37 completed weeks gestation" },
    { code: "P05.1", label: "Pequeño para la edad gestacional (PEG)", snomed: "199612005", snomedTerm: "Small-for-dates baby" },
    { code: "P08.1", label: "Grande para la edad gestacional (GEG)", snomed: "7293009", snomedTerm: "Heavy-for-dates at birth regardless of gestation period" },
    { code: "P22.0", label: "Síndrome de dificultad respiratoria del recién nacido (SDR)", snomed: "46775006", snomedTerm: "Neonatal respiratory distress syndrome" },
    { code: "P22.1", label: "Taquipnea transitoria del recién nacido", snomed: "7550008", snomedTerm: "Neonatal transitory tachypnea" },
    { code: "P24.0", label: "Aspiración neonatal de meconio", snomed: "206292002", snomedTerm: "Meconium aspiration syndrome" },
    { code: "P25.1", label: "Neumotórax originado en el período perinatal", snomed: "49756002", snomedTerm: "Perinatal pneumothorax" },
    { code: "P27.1", label: "Displasia broncopulmonar (DBP) originada en el período perinatal", snomed: "67569000", snomedTerm: "Bronchopulmonary dysplasia of newborn" },
    { code: "P28.4", label: "Otras apneas del recién nacido", snomed: "13094009", snomedTerm: "Neonatal apnea" },
    { code: "P29.3", label: "Persistencia de la circulación fetal / hipertensión pulmonar", snomed: "233815004", snomedTerm: "Persistent neonatal pulmonary hypertension" },
    { code: "Q25.0", label: "Conducto arterioso permeable (DAP)", snomed: "83330001", snomedTerm: "Patent ductus arteriosus" },
    { code: "Q21.1", label: "Defecto del tabique auricular (CIA)", snomed: "70142008", snomedTerm: "Atrial septal defect" },
    { code: "P36.0", label: "Sepsis del recién nacido debida a estreptococo del grupo B", snomed: null, snomedTerm: "" },
    { code: "P36.2", label: "Sepsis del recién nacido debida a Staphylococcus aureus", snomed: "206378006", snomedTerm: "Neonatal sepsis caused by Staphylococcus aureus" },
    { code: "P36.4", label: "Sepsis del recién nacido debida a Escherichia coli", snomed: "206379003", snomedTerm: "Neonatal sepsis caused by Escherichia coli" },
    { code: "P36.8", label: "Otras sepsis bacterianas del recién nacido (IAAS / tardía)", snomed: "276669000", snomedTerm: "Bacterial sepsis of newborn" },
    { code: "P36.9", label: "Sepsis bacteriana del recién nacido, sospecha / no especificada", snomed: "206376005", snomedTerm: "Neonatal sepsis" },
    { code: "P39.9", label: "Infección propia del período perinatal (sospecha de sepsis precoz)", snomed: null, snomedTerm: "" },
    { code: "P52.1", label: "Hemorragia intraventricular (no traumática) grado II", snomed: "1287063005", snomedTerm: "Non-traumatic intraventricular hemorrhage grade 2 during neonatal period" },
    { code: "P52.2", label: "Hemorragia intraventricular (no traumática) grado III–IV", snomed: null, snomedTerm: "" },
    { code: "P91.2", label: "Leucomalacia cerebral neonatal (LMPV)", snomed: "230769007", snomedTerm: "Periventricular leukomalacia" },
    { code: "G91.1", label: "Hidrocefalia post-hemorrágica del prematuro", snomed: "359634001", snomedTerm: "Infantile posthemorrhagic hydrocephalus" },
    { code: "P77", label: "Enterocolitis necrotizante (NEC) del recién nacido", snomed: "2707005", snomedTerm: "Fetal and/or neonatal necrotizing enterocolitis" },
    { code: "H35.1", label: "Retinopatía del prematuro (ROP)", snomed: "415297005", snomedTerm: "Retinopathy of prematurity" },
    { code: "P59.9", label: "Ictericia neonatal / hiperbilirrubinemia", snomed: "387712008", snomedTerm: "Neonatal jaundice" },
    { code: "P70.4", label: "Otras hipoglucemias neonatales", snomed: "52767006", snomedTerm: "Neonatal hypoglycemia" },
    { code: "P70.0", label: "Síndrome del hijo de madre con diabetes gestacional", snomed: "762291006", snomedTerm: "Syndrome of infant of mother with gestational diabetes" },
    { code: "P70.1", label: "Síndrome del hijo de madre diabética", snomed: "21584002", snomedTerm: "Syndrome of infant of diabetic mother" },
    { code: "P61.0", label: "Trombocitopenia neonatal transitoria", snomed: "23205009", snomedTerm: "Transient neonatal thrombocytopenia" },
    { code: "P61.1", label: "Policitemia neonatal", snomed: "32984002", snomedTerm: "Neonatal polycythemia" },
    { code: "P80.9", label: "Hipotermia del recién nacido, no especificada", snomed: "13629008", snomedTerm: "Hypothermia of newborn" },
    { code: "P21.0", label: "Asfixia del nacimiento, severa", snomed: "57284007", snomedTerm: "Severe birth asphyxia" },
    { code: "P21.1", label: "Asfixia del nacimiento, leve y moderada", snomed: "77362009", snomedTerm: "Mild to moderate birth asphyxia" },
    { code: "P21.9", label: "Asfixia del nacimiento, no especificada", snomed: "413654009", snomedTerm: "Birth asphyxia" },
    { code: "P91.6", label: "Encefalopatía hipóxico-isquémica del recién nacido", snomed: "1144223007", snomedTerm: "Neonatal hypoxic ischemic encephalopathy" },
    { code: "A50.9", label: "Sífilis congénita, sin otra especificación", snomed: "35742006", snomedTerm: "Congenital syphilis" }
  ];

  // Financiadores (lista de EJEMPLO hasta que el servicio mande la suya; se edita en Configuración).
  const FINANCIERS = {
    "Obra social": ["IOMA", "PAMI", "OSECAC", "OSPRERA", "Unión Personal", "OSPE", "OSPACA", "OSPJN", "IOSFA"],
    "Prepaga": ["OSDE", "Swiss Medical", "Galeno", "Medifé", "Omint", "Sancor Salud", "Hospital Italiano (Plan de Salud)", "Accord Salud"]
  };

  // Indicaciones del ingreso: un MODELO BASE por nivel (UCI, UTI, Básico) más COMPLEMENTOS que se
  // suman (Respiratorio, solo con soporte respiratorio; Ictericia). Textos del servicio (documento
  // «Plantillas de indicaciones médicas de ingreso», 10/12/2026); se editan en Configuración.
  // Una indicación por línea; «_____» es un dato a completar; las líneas que terminan en «:» son
  // encabezados de bloque (en el borrador, 6.1, 6.2…; las indicaciones van con guion, docs/13 PED-24). Las barras «/» separan alternativas: el médico deja la que va.
  const INDICATION_TEMPLATES = [
    { id: "tpl-uci", kind: "base", levels: ["UCI"], name: "Modelo UCI", active: true, text: [
      "FEN (fluidos, electrolitos y nutrición):",
      "Régimen cero / VE trófico / VE _____ ml/kg/día, con LH / LB / fórmula _____.",
      "PHP _____ ml/kg/día, con flujo de Dx _____ mg/kg/min; con / sin electrolitos; por AVP hasta disponer de vía central / CVU / PICC.",
      "CUA: SF al medio / al tercio, _____ ml/kg/día.",
      "VT _____ ml/kg/día.",
      "Cuidados de enfermería UCI y cuidados especiales:",
      "Incubadora en ATN y humedad según protocolo / cuna radiante.",
      "Monitoreo cardiorrespiratorio continuo con monitor multiparamétrico.",
      "Saturometría continua / pre y posductal.",
      "SpO2 objetivo: 90–94 % / 92–95 % / >95 %.",
      "Balance hídrico cada 12 h; ritmo diurético cada 6 / 12 h; peso diario.",
      "Alarmas de PA (límite inferior, p3): TAS <_____ / TAD <_____ / PAM <_____ mmHg.",
      "Cuidados de SOG / TET / interfaz de CPAP / naricera / sonda vesical.",
      "Indicaciones farmacológicas:",
      "Cafeína: carga _____ mg/kg; mantenimiento _____ mg/kg/día, cada 24 h.",
      "Antibióticos de primera línea luego de obtener cultivos, según protocolos del servicio.",
      "Surfactante endotraqueal por LISA / INSURE / TET, según protocolo del servicio.",
      "Otros: bolo de Dx / BIC de DVA / BIC de sedoanalgesia: _____.",
      "Exámenes:",
      "Rx de tórax AP y lateral.",
      "Dx al ingreso.",
      "Hto, Dx y gases arteriales a las 2 h de vida.",
      "Hemocultivos × 2.",
      "Hemograma y PCR a las 12 h de vida.",
      "Ecografía cerebral según protocolo del servicio.",
      "Ecocardiografía."
    ].join("\n") },
    { id: "tpl-uti", kind: "base", levels: ["UTI1", "UTI2"], name: "Modelo UTI", active: true, text: [
      "FEN (fluidos, electrolitos y nutrición):",
      "Régimen cero / VE trófico / VE _____ ml/kg/día, con LH / LB / fórmula _____.",
      "Alimentación por succión / SOG / SNG; intermitente / continua.",
      "PHP _____ ml/kg/día, con flujo de Dx _____ mg/kg/min; con / sin electrolitos; por AVP / CVU / PICC.",
      "NPT solicitada.",
      "VT _____ ml/kg/día.",
      "Cuidados de enfermería y cuidados especiales:",
      "Incubadora en ATN / cuna.",
      "UTI 1: monitoreo cardiorrespiratorio continuo con monitor multiparamétrico.",
      "UTI 2: monitoreo y frecuencia de controles: _____.",
      "Saturometría continua.",
      "SpO2 objetivo: 90–94 % / 92–95 % / >95 %.",
      "Balance hídrico cada 12 h; ritmo diurético cada 12 h; peso diario.",
      "Cuidados de SOG / SNG / naricera / interfaz de CNAF / AVP / vía central.",
      "Otros cuidados / kinesiología / fonoaudiología: _____.",
      "Indicaciones farmacológicas:",
      "Medicación según patología de ingreso: _____.",
      "Cafeína: _____ mg/kg/día, cada 24 h.",
      "Antibióticos de primera línea según protocolo.",
      "Exámenes, interconsultas y pendientes:",
      "Laboratorio: _____; realizar a las _____ h.",
      "Imágenes: _____.",
      "Interconsultas: _____.",
      "Pendientes: _____."
    ].join("\n") },
    { id: "tpl-basico", kind: "base", levels: ["CE"], name: "Modelo Básico", active: true, text: [
      "FEN (fluidos, electrolitos y nutrición):",
      "Pecho a libre demanda / VE _____ ml/kg/día, con LH / LB / fórmula _____.",
      "Alimentación por succión / SOG / SNG; gavage intermitente.",
      "Fortificación: _____.",
      "VT _____ ml/kg/día.",
      "Cuidados de enfermería y cuidados especiales:",
      "Cuna; control de termorregulación.",
      "Control de signos vitales cada _____ h.",
      "Registro de alimentación, diuresis y deposiciones.",
      "Peso diario.",
      "Cuidados de SOG / SNG.",
      "Fototerapia convencional según protocolo.",
      "Otros cuidados / fonoaudiología: _____.",
      "Indicaciones farmacológicas:",
      "Medicación según patología de ingreso: _____.",
      "Suplementos: _____.",
      "Exámenes, interconsultas y pendientes:",
      "Laboratorio: _____; realizar a las _____ h.",
      "Imágenes: _____.",
      "Interconsultas: _____.",
      "Pendientes: _____."
    ].join("\n") },
    // Texto del médico del 28/12/2026 (docs/15 PED-50). Solo para quien ingresa por ictericia, siempre en
    // cuidados básicos: no se ofrece en UCI ni UTI (onlyLevels) y no se propone solo (sin levels).
    { id: "tpl-icter", kind: "base", onlyLevels: ["CE"], name: "Modelo Ictericia", active: true, text: [
      "FEN (fluidos, electrolitos y nutrición):",
      "Pecho a libre demanda y/o complemento con LH extraída / fórmula _____, _____ ml cada _____ h.",
      "Apoyo y evaluación de lactancia.",
      "Cuidados de enfermería y fototerapia:",
      "Cuna; mantener ambiente térmico neutro.",
      "Fototerapia LED según protocolo del servicio. Registrar hora de inicio: _____.",
      "Decúbito supino, máxima superficie cutánea expuesta y protección ocular.",
      "Control de temperatura y signos vitales cada _____ h.",
      "Registro de alimentación, diuresis y deposiciones; peso al ingreso y diario.",
      "Pausas breves para alimentación, higiene y contacto familiar, según situación clínica.",
      "Exámenes e interconsultas:",
      "Control de bilirrubinemia a las 6 h de iniciada la fototerapia; posteriores cada 6–12 h, según respuesta.",
      "Otros estudios / interconsultas: _____."
    ].join("\n") },
    // «Respiratorio» no tiene texto propio: suma el bloque de la modalidad actual del paciente.
    { id: "tpl-resp", kind: "addon", requires: "respSupport", name: "Respiratorio", active: true, text: "" },
    { id: "tpl-resp-vmi", kind: "resp-block", modalities: ["VMC", "ECMO"], name: "Respiratorio · Ventilación mecánica (VMI)", active: true, text: [
      "Soporte respiratorio · VMI:",
      "A/C con VG _____ ml/kg; PEEP _____ cmH2O; PIM máxima _____ cmH2O; FR _____/min; Ti _____ s; flujo 6 l/min; FiO2 para saturación objetivo.",
      "Alarmas: VMR máximo _____ l/min; VMR mínimo _____ l/min; FR >_____/min."
    ].join("\n") },
    // docs/14 PED-38: cada soporte es una opción. El servicio usa una sola línea para CPAP y NIPPV: se
    // copia igual en los dos y el médico borra lo que no corresponda (docs/15 P21). De alta frecuencia
    // no mandó texto: queda a completar, sin inventar parámetros (P22). El halo está en desuso (PED-50).
    { id: "tpl-resp-vafo", kind: "resp-block", modalities: ["VAFO"], name: "Respiratorio · Alta frecuencia (VAFO)", confirm: true, active: true, text: [
      "Soporte respiratorio · Alta frecuencia (VAFO):",
      "Parámetros: _____."
    ].join("\n") },
    { id: "tpl-resp-vni", kind: "resp-block", modalities: ["CPAP"], name: "Respiratorio · CPAP", confirm: true, active: true, text: [
      "Soporte respiratorio · CPAP:",
      "CPAP / NIPPV: PEEP _____ cmH2O; PIM _____ cmH2O; FR _____/min; flujo 8 l/min; Ti _____ s; FiO2 para saturación objetivo."
    ].join("\n") },
    { id: "tpl-resp-nippv", kind: "resp-block", modalities: ["NIPPV", "BiPAP"], name: "Respiratorio · CPAP ciclado (NIPPV)", confirm: true, active: true, text: [
      "Soporte respiratorio · CPAP ciclado (NIPPV):",
      "CPAP / NIPPV: PEEP _____ cmH2O; PIM _____ cmH2O; FR _____/min; flujo 8 l/min; Ti _____ s; FiO2 para saturación objetivo."
    ].join("\n") },
    { id: "tpl-resp-cnaf", kind: "resp-block", modalities: ["CNAF"], name: "Respiratorio · CNAF", active: true, text: [
      "Soporte respiratorio · CNAF:",
      "Flujo _____ l/min; FiO2 para saturación objetivo."
    ].join("\n") },
    { id: "tpl-resp-cn", kind: "resp-block", modalities: ["CN"], name: "Respiratorio · Naricera de bajo flujo", active: true, text: [
      "Soporte respiratorio · Naricera de bajo flujo:",
      "Flujo _____ l/min; FiO2 para saturación objetivo."
    ].join("\n") },
    // PED-18: precarga las indicaciones del egreso. Texto de ejemplo hasta recibir el del servicio (M8).
    { id: "tpl-alta", kind: "discharge", name: "Indicaciones al alta", example: true, confirm: true, active: true, text: [
      "Lactancia materna a demanda; si no es posible, fórmula según indicación.",
      "Control pediátrico a las 48–72 h del alta y luego según calendario.",
      "Seguimiento en consultorio de alto riesgo: _____",
      "Pesquisas pendientes: _____",
      "Consultar por guardia ante fiebre, rechazo del alimento, ictericia, dificultad respiratoria o somnolencia.",
      "Dormir boca arriba, en su cuna, sin objetos blandos."
    ].join("\n") }
  ];
  // Textos de ejemplo que la maqueta trajo hasta el 10/12/2026: si siguen sin editar, se reemplazan
  // por los del servicio al abrir; si alguien los editó, se respetan.
  const EXAMPLE_TEMPLATE_FIRST_LINES = {
    "tpl-uci": "Incubadora de doble pared con humedad según protocolo; normotermia 36,5–37,5 °C.",
    "tpl-uti": "Incubadora o servocuna con control térmico.",
    "tpl-basico": "Cuna con control de temperatura por turno.",
    "tpl-resp": "Soporte respiratorio según modalidad indicada; SatO2 objetivo 90–95 %."
  };
  // Texto de ejemplo de Ictericia hasta el 28/12/2026: sin editar, pasa al del médico (docs/15 PED-50).
  const EXAMPLE_ICTER_TEXT = [
    "Bilirrubina total y directa; grupo y factor del RN y de la madre; Coombs directo.",
    "Fototerapia según curvas de riesgo por edad gestacional y horas de vida.",
    "Hidratación y lactancia frecuente; control de peso y diuresis."
  ].join("\n");
  // Plantillas por patología de versiones anteriores de la maqueta (se reemplazan al migrar).
  const LEGACY_TEMPLATE_IDS = ["tpl-prem32", "tpl-sepsis", "tpl-hmd", "tpl-dr"];
  const MICROORGANISMS = [
    "Staphylococcus epidermidis (SCN)",
    "Staphylococcus coagulasa negativo (otro)",
    "Staphylococcus aureus",
    "S. aureus meticilino resistente (SAMR)",
    "Enterococcus spp.",
    "Estreptococo grupo B (S. agalactiae)",
    "Escherichia coli",
    "Klebsiella pneumoniae",
    "Enterobacter cloacae",
    "Serratia marcescens",
    "Pseudomonas aeruginosa",
    "Acinetobacter baumannii",
    "Candida albicans",
    "Candida parapsilosis",
    "Listeria monocytogenes",
    "Sin aislamiento microbiológico",
    "Otro (detallar)"
  ];

  const ANTIBIOTICS = [
    "Ampicilina", "Penicilina G", "Cloxacilina", "Cefadroxilo", "Gentamicina", "Amikacina",
    "Cefotaxima", "Ceftriaxona", "Ceftazidima", "Cefepime", "Vancomicina", "Meropenem", "Imipenem",
    "Piperacilina-Tazobactam", "Clindamicina", "Metronidazol", "Linezolid", "Ciprofloxacino",
    "Cotrimoxazol", "Azitromicina", "Fluconazol", "Anfotericina B", "Aciclovir", "Otro (detallar)"
  ];

  // Síntesis operativa de niveles (protocolo de categorización del servicio, borrador v0.2, anexo 1).
  // Es orientativa: el nivel lo elige el médico (ADR-001, sin cálculo automático).
  const LEVEL_PROTOCOL_SUMMARY = [
    ["UCI (nivel IV)", "Crítico, inestable o con riesgo de deterioro rápido", "Soporte vital, monitorización avanzada, procedimientos invasivos", "UCI, derivación o descenso a UTI 1"],
    ["UTI 1 (nivel III)", "Estable con alta dependencia", "Monitorización continua, CNAF dentro de límites, vía central, múltiples infusiones o NP", "Descenso a UTI 2 o escalada a UCI"],
    ["UTI 2 (nivel II)", "Estable con vigilancia neonatal", "Incubadora, bajo O2, gastroclisis, tratamiento IV o controles frecuentes", "Cuidados básicos, alta o escalada"],
    ["Cuidados especiales / básico (nivel I)", "Estable, crecimiento y prealta", "Alimentación, termorregulación, fototerapia, educación", "Domicilio o seguimiento"]
  ];

  const RESP_MODALITIES = [
    "AA", "O2", "CN", "CNAF", "CPAP", "NIPPV", "BiPAP", "VMC", "VAFO", "ECMO"
  ];

  // Versión del estado guardado en el navegador: si cambia la estructura, se recarga la demo.
  const STATE_VERSION = 6;

  // Paciente en blanco: todo lo clínico arranca vacío («Sin responder»). Nunca se completa
  // un dato por defecto, porque se leería como un hallazgo registrado.
  function createBlankPatient(init) {
    const i = init || {};
    return {
      id: i.id,
      hc: i.hc || "",
      fullName: i.fullName || "",
      motherName: i.motherName || "",
      motherDni: "",
      sex: i.sex || "",
      birthDate: i.birthDate || "",
      birthTime: "",
      admitDate: i.admitDate || "",
      dischargeDate: "",
      sector: i.sector || "",
      levelHistory: i.sector && i.admitDate ? [{ date: i.admitDate, level: i.sector, reason: "Ingreso" }] : [],
      isolation: { active: false, types: [], reason: "", since: "" },
      status: "ingreso_incompleto",
      gaWeeks: i.gaWeeks ?? "",
      gaDays: i.gaDays ?? "",
      birthWeight: i.birthWeight ?? "",
      birthLength: "",
      birthHc: "",
      admission: {
        origin: "", obstetrician: "", tempC: "", maternalAge: "", parity: "", parityDetail: "",
        antenatalSteroids: "", mgso4: "", obPath: [], diabetesType: "", diabetesTx: "", hba1c: "", maternalMeds: "",
        rpoHours: "", chorioClinical: "", chorioHisto: "", gbs: "", maternalAbx: "", maternalMaxTemp: "", examStatus: "",
        bloodGas: "", gasPh: "", gasHco3: "", gasBe: "", indicationProfile: "", indicationAddons: [], dxSnomed: {}, dxCustom: {},
        apgar1: "", apgar5: "", resuscitation: "", vppi: "", intubation: "", chestCompressions: "",
        maxO2Delivery: "", adrenaline: "", adrenalineDoses: "", diagnoses: [], validatedBy: "", validatedAt: ""
      },
      admissionDraft: { text: "", snapshot: null, validated: false, validatedBy: "", validatedAt: "" },
      hosp: {
        respCoverage: "incompleta", sdr: "", surfactantDoses: "", surfactantHours: "", surfactantRoute: "", pneumothorax: "",
        respEvents: [], nutrCoverage: "incompleta", nec: "", nutrEvents: [], iaasCoverage: "incompleta", earlySepsis: "",
        iaasEpisodes: [], catheters: [], transfusions: [],
        cardio: { echo: "", chd: "", dap: "", dapMed: "", dapInvasive: "" },
        neuro: { apnea: "", seizures: "", cranialUs: "", mri: "", hydrocephalus: "", hydroSurgery: "" },
        ropExams: [], surgeries: []
      },
      discharge: {
        date: "", condition: "", destination: "", weightG: "", lengthCm: "", hcCm: "", feeding: "", homeO2: "",
        screenFei: "", screenOea: "", screenOximetry: "", screenRedReflex: "", vaccines: "",
        diagnoses: [], medications: "", indications: ""
      },
      epicrisisDraft: { text: "", snapshot: null, validated: false, validatedBy: "", validatedAt: "" }
    };
  }

  function createSeedState() {
    const patients = [
      {
        id: "NEO-2026-000001",
        hc: "HC-88410",
        fullName: "Alma Ríos",
        motherName: "Sofía Ríos",
        motherDni: "34.812.904",
        sex: "F",
        birthDate: "2026-07-28",
        birthTime: "04:15",
        admitDate: "2026-07-28",
        dischargeDate: "2026-11-17",
        sector: "CE",
        status: "egresado",
        gaWeeks: 24,
        gaDays: 2,
        birthWeight: 640,
        birthLength: 31.5,
        birthHc: 22.0,
        admission: {
          origin: "Intramuros",
          obstetrician: "Dr. M. Salgado",
          tempC: 36.4,
          baseExcess: -7.2,
          maternalAge: 31,
          parity: "Multipara",
          parityDetail: "G3 P2 (1 cesárea previa)",
          antenatalSteroids: "Completo (2 dosis betametasona)",
          mgso4: "Sí",
          diabetes: "No",
          diabetesType: "",
          diabetesTx: "",
          hba1c: "",
          rpo: "Sí",
          rpoHours: 26,
          chorio: "Sospecha clínica",
          gbs: "Desconocido",
          maternalAbx: "Ampicilina >= 4 h",
          maternalMaxTemp: 37.8,
          examStatus: "Enfermedad clínica",
          apgar1: 4,
          apgar5: 7,
          resuscitation: "Sí",
          vppi: "Sí",
          intubation: "Sí",
          chestCompressions: "No",
          maxO2Delivery: 60,
          adrenaline: "No",
          adrenalineDoses: "",
          diagnoses: ["P07.0", "P07.2", "P22.0"],
          validatedBy: "Dra. Elena Torres",
          validatedAt: "2026-07-28 06:40"
        },
        admissionDraft: {
          text: "",
          snapshot: null,
          validated: true,
          validatedBy: "Dra. Elena Torres",
          validatedAt: "2026-07-28 06:40"
        },
        hosp: {
          respCoverage: "completa",
          sdr: "Sí",
          surfactantDoses: 3,
          surfactantHours: 1,
          surfactantRoute: "TET",
          pneumothorax: "No",
          respEvents: [
            { id: "r1", day: 0, date: "2026-07-28", time: "04:40", event: "Intubación inicial", modality: "VMC", fio2: 60, peep: 6, flow: "" },
            { id: "r2", day: 4, date: "2026-08-01", time: "14:00", event: "Escalamiento", modality: "VAFO", fio2: 55, peep: 11, flow: "" },
            { id: "r3", day: 11, date: "2026-08-08", time: "10:30", event: "Destete a VMC", modality: "VMC", fio2: 40, peep: 6, flow: "" },
            { id: "r4", day: 21, date: "2026-08-18", time: "11:00", event: "Extubación", modality: "NIPPV", fio2: 35, peep: 6, flow: "" },
            { id: "r5", day: 40, date: "2026-09-06", time: "09:00", event: "Destete a CPAP", modality: "CPAP", fio2: 30, peep: 5, flow: "" },
            { id: "r6", day: 62, date: "2026-09-28", time: "10:00", event: "Paso a cánula", modality: "CN", fio2: 28, peep: "", flow: 2.5 },
            { id: "r7", day: 96, date: "2026-11-01", time: "12:00", event: "O2 bajo flujo", modality: "O2", fio2: 25, peep: "", flow: 0.5 }
          ],
          nutrCoverage: "completa",
          nec: "Sí",
          nutrEvents: [
            { id: "n1", day: 0, date: "2026-07-28", route: "Parenteral", event: "Inicio NPT + AA", detail: "AA 2.5 g/kg/d" },
            { id: "n2", day: 1, date: "2026-07-29", route: "Parenteral", event: "Inicio lípidos", detail: "Lípidos 1.5 g/kg/d" },
            { id: "n3", day: 2, date: "2026-07-30", route: "Enteral", event: "Inicio estímulo enteral", milk: "Leche materna", ccKg: 12, detail: "Calostro 12 cc/kg/d" },
            { id: "n4", day: 14, date: "2026-08-11", route: "Enteral", event: "Suspensión por NEC", milk: "NPO", ccKg: 0, detail: "Ayuno por NEC IIA" },
            { id: "n5", day: 21, date: "2026-08-18", route: "Enteral", event: "Reinicio enteral", milk: "Leche materna", ccKg: 20, detail: "Buena tolerancia" },
            { id: "n6", day: 26, date: "2026-08-23", route: "Enteral", event: "Alcanza 100 cc/kg/d", milk: "Leche materna", ccKg: 100, detail: "Progresión completa" },
            { id: "n7", day: 30, date: "2026-08-27", route: "Enteral", event: "Fortificación leche materna", milk: "Leche materna fortificada", ccKg: 140, detail: "FM 4%" },
            { id: "n8", day: 32, date: "2026-08-29", route: "Parenteral", event: "Suspensión NPT", detail: "Total 32 días NPT" },
            { id: "n9", day: 35, date: "2026-09-01", route: "Suplementos", event: "Inicio hierro + Vit D", detail: "Hierro 3 mg/kg/d · Vit D 400 UI" }
          ],
          iaasCoverage: "completa",
          earlySepsis: "No",
          iaasEpisodes: [
            { id: "i1", day: 12, date: "2026-08-09", syndrome: "Sepsis tardía asociada a catéter", cultureConfirmed: "Sí", focus: "Hemocultivo periférico + catéter", germ: "Staphylococcus epidermidis (SCN)", abx1: "Vancomicina", abx2: "Amikacina", days: 10, catheterRelated: "Sí" },
            { id: "i2", day: 38, date: "2026-09-04", syndrome: "Neumonía asociada a ventilación", cultureConfirmed: "Sí", focus: "Aspirado traqueal", germ: "Klebsiella pneumoniae", abx1: "Meropenem", abx2: "Amikacina", days: 7, catheterRelated: "No" }
          ],
          catheters: [
            { id: "c1", type: "CVU", insertDay: 0, removeDay: 7, site: "Umbilical venoso", reason: "Fin de uso", complication: "Ninguna" },
            { id: "c2", type: "CAU", insertDay: 0, removeDay: 5, site: "Umbilical arterial", reason: "Fin de uso", complication: "Ninguna" },
            { id: "c3", type: "PICC", insertDay: 6, removeDay: 18, site: "MSD basílica", reason: "Sospecha IAAS", complication: "Bacteriemia SCN" },
            { id: "c4", type: "PICC", insertDay: 19, removeDay: 34, site: "MSI cefálica", reason: "Fin de NPT", complication: "Ninguna" }
          ],
          transfusions: [
            { id: "t1", day: 3, component: "Glóbulos rojos desplematizados", indication: "Anemia del prematuro / VMC", mlKg: 15, reaction: "No" },
            { id: "t2", day: 15, component: "Glóbulos rojos desplematizados", indication: "Hto 24% en sepsis", mlKg: 15, reaction: "No" },
            { id: "t3", day: 16, component: "Plaquetas", indication: "Plaquetopenia < 30.000", mlKg: 10, reaction: "No" }
          ],
          cardio: { echo: "Sí", chd: "No", dap: "Sí", dapMed: "Ibuprofeno", dapInvasive: "Quirúrgico" },
          neuro: { apnea: "Sí", seizures: "No", cranialUs: "HIV grado III", mri: "LMPV focal", hydrocephalus: "Sí", evacTaps: "Sí", evacTapsCount: 3, hydroSurgery: ["Reservorio", "Derivación ventrículo-peritoneal"] },
          ropExams: [
            { id: "rop1", day: 35, stage: 1, zone: "II", plus: "No", treatment: "Control" },
            { id: "rop2", day: 52, stage: 2, zone: "II", plus: "No", treatment: "Control semanal" },
            { id: "rop3", day: 64, stage: 3, zone: "II", plus: "Sí", treatment: "Fotocoagulación láser" }
          ],
          surgeries: [
            { id: "s1", day: 17, procedure: "Cierre quirúrgico de DAP", outcome: "Sin complicaciones" },
            { id: "s2", day: 19, procedure: "Laparotomía exploradora por NEC", outcome: "Evolución favorable" },
            { id: "s3", day: 72, procedure: "Derivación ventrículo-peritoneal (DVP)", outcome: "Funcionante" }
          ]
        },
        discharge: {
          date: "2026-11-17",
          condition: "Enfermo (crónico estable)",
          destination: "Domicilio con seguimiento",
          weightG: 2680,
          lengthCm: 46.0,
          hcCm: 33.0,
          feeding: "Alimentación mixta",
          homeO2: "Sí",
          screenFei: "Normal",
          screenOea: "Pasa bilateral",
          screenOximetry: "Negativa",
          screenRedReflex: "Presente (post láser)",
          vaccines: "BCG + Hepatitis B aplicadas",
          diagnoses: ["P07.0", "P27.1", "H35.1", "P52.2", "G91.1"],
          medications: "Hierro 3 mg/kg/d · Vitamina D 400 UI/d · O2 domiciliario 0.25 L/min",
          indications: "Control en consultorio de alto riesgo en 7 días. Seguimiento oftalmológico, neurocirugía y neumonología pediátrica."
        },
        epicrisisDraft: {
          text: "",
          snapshot: null,
          validated: true,
          validatedBy: "Dra. Elena Torres",
          validatedAt: "2026-11-17 15:20"
        }
      },
      {
        id: "NEO-2026-000002",
        hc: "HC-91204",
        fullName: "Mateo Cabrera",
        motherName: "Lucía Cabrera",
        motherDni: "36.104.552",
        sex: "M",
        birthDate: "2026-11-18",
        birthTime: "19:30",
        admitDate: "2026-11-18",
        dischargeDate: "",
        sector: "UCI",
        status: "hospitalizado",
        gaWeeks: 38,
        gaDays: 4,
        birthWeight: 3280,
        birthLength: 49.5,
        birthHc: 34.5,
        admission: {
          origin: "Intramuros",
          obstetrician: "Dra. V. Luna",
          tempC: 36.8,
          baseExcess: -2.1,
          maternalAge: 28,
          parity: "Primípara",
          parityDetail: "",
          antenatalSteroids: "No aplica",
          mgso4: "No",
          diabetes: "No",
          diabetesType: "",
          diabetesTx: "",
          hba1c: "",
          rpo: "Sí",
          rpoHours: 22,
          chorio: "Sí",
          gbs: "Positivo",
          maternalAbx: "Sin antibióticos / < 2 h",
          maternalMaxTemp: 38.6,
          examStatus: "Equívoco",
          apgar1: 7,
          apgar5: 9,
          resuscitation: "Sí",
          vppi: "Sí",
          intubation: "No",
          chestCompressions: "No",
          maxO2Delivery: 30,
          adrenaline: "No",
          adrenalineDoses: "",
          diagnoses: ["P39.9", "P22.1"],
          validatedBy: "Dr. Lucas Benítez",
          validatedAt: "2026-11-18 21:10"
        },
        admissionDraft: { text: "", snapshot: null, validated: true, validatedBy: "Dr. Lucas Benítez", validatedAt: "2026-11-18 21:10" },
        hosp: {
          respCoverage: "completa",
          sdr: "No",
          surfactantDoses: 0,
          surfactantHours: "",
          surfactantRoute: "",
          pneumothorax: "No",
          respEvents: [
            { id: "r21", day: 0, date: "2026-11-18", time: "20:00", event: "Inicio soporte", modality: "CPAP", fio2: 30, peep: 5, flow: "" },
            { id: "r22", day: 2, date: "2026-11-20", time: "09:00", event: "Destete a AA", modality: "AA", fio2: 21, peep: "", flow: "" }
          ],
          nutrCoverage: "completa",
          nec: "No",
          nutrEvents: [
            { id: "n21", day: 0, date: "2026-11-18", route: "Enteral", event: "Inicio lactancia", milk: "Leche materna", ccKg: 40, detail: "Pecho directo + complemento" },
            { id: "n22", day: 2, date: "2026-11-20", route: "Enteral", event: "Alcanza 100 cc/kg/d", milk: "Leche materna", ccKg: 110, detail: "LME exclusiva" }
          ],
          iaasCoverage: "completa",
          earlySepsis: "Sí",
          iaasEpisodes: [
            { id: "i21", day: 0, date: "2026-11-18", syndrome: "Sepsis neonatal precoz", cultureConfirmed: "Sí", focus: "Hemocultivo", germ: "Estreptococo grupo B (S. agalactiae)", abx1: "Ampicilina", abx2: "Gentamicina", days: 7, catheterRelated: "No" }
          ],
          catheters: [],
          transfusions: [],
          cardio: { echo: "No", chd: "No", dap: "No", dapMed: "", dapInvasive: "" },
          neuro: { apnea: "No", seizures: "No", cranialUs: "No realizada", mri: "No realizada", hydrocephalus: "No", hydroSurgery: "No" },
          ropExams: [],
          surgeries: []
        },
        discharge: { date: "", condition: "", destination: "", weightG: "", lengthCm: "", hcCm: "", feeding: "", homeO2: "No", screenFei: "Pendiente", screenOea: "Pendiente", screenOximetry: "Negativa", screenRedReflex: "Presente", vaccines: "Hepatitis B aplicada", diagnoses: [], medications: "", indications: "" },
        epicrisisDraft: { text: "", snapshot: null, validated: false, validatedBy: "", validatedAt: "" }
      },
      {
        id: "NEO-2026-000003",
        hc: "HC-90512",
        fullName: "Sofía Benítez",
        motherName: "Camila Benítez",
        motherDni: "38.490.118",
        sex: "F",
        birthDate: "2026-11-03",
        birthTime: "11:05",
        admitDate: "2026-11-03",
        dischargeDate: "",
        sector: "UCI",
        status: "hospitalizado",
        gaWeeks: 29,
        gaDays: 1,
        birthWeight: 1180,
        birthLength: 37.0,
        birthHc: 26.2,
        admission: {
          origin: "Intramuros",
          obstetrician: "Dr. M. Salgado",
          tempC: 36.2,
          baseExcess: -4.5,
          maternalAge: 26,
          parity: "Primípara",
          parityDetail: "",
          antenatalSteroids: "Incompleto (1 dosis)",
          mgso4: "Sí",
          diabetes: "Sí",
          diabetesType: "Gestacional",
          diabetesTx: "Insulina",
          hba1c: "6.4%",
          rpo: "No",
          rpoHours: "",
          chorio: "",
          gbs: "Negativo",
          maternalAbx: "No requerido",
          maternalMaxTemp: 36.8,
          examStatus: "Enfermedad clínica",
          apgar1: 6,
          apgar5: 8,
          resuscitation: "Sí",
          vppi: "Sí",
          intubation: "No",
          chestCompressions: "No",
          maxO2Delivery: 40,
          adrenaline: "No",
          adrenalineDoses: "",
          diagnoses: ["P07.1", "P07.3", "P22.0"],
          validatedBy: "Dra. Elena Torres",
          validatedAt: "2026-11-03 13:20"
        },
        admissionDraft: { text: "", snapshot: null, validated: true, validatedBy: "Dra. Elena Torres", validatedAt: "2026-11-03 13:20" },
        hosp: {
          respCoverage: "incompleta",
          sdr: "Sí",
          surfactantDoses: 1,
          surfactantHours: 2,
          surfactantRoute: "LISA / MIST",
          pneumothorax: "No",
          respEvents: [
            { id: "r31", day: 0, date: "2026-11-03", time: "11:20", event: "Inicio CPAP", modality: "CPAP", fio2: 40, peep: 6, flow: "" },
            { id: "r32", day: 8, date: "2026-11-11", time: "10:00", event: "Paso a CNAF", modality: "CNAF", fio2: 28, peep: "", flow: 4 }
          ],
          nutrCoverage: "incompleta",
          nec: "No",
          nutrEvents: [
            { id: "n31", day: 0, date: "2026-11-03", route: "Parenteral", event: "Inicio NPT", detail: "AA + lípidos" },
            { id: "n32", day: 1, date: "2026-11-04", route: "Enteral", event: "Inicio estímulo enteral", milk: "Leche materna", ccKg: 15, detail: "Calostro" }
          ],
          iaasCoverage: "incompleta",
          earlySepsis: "No",
          iaasEpisodes: [],
          catheters: [
            { id: "c31", type: "PICC", insertDay: 1, removeDay: 14, site: "MSD", reason: "Fin de NPT", complication: "Ninguna" }
          ],
          transfusions: [],
          cardio: { echo: "Sí", chd: "No", dap: "Sí", dapMed: "Paracetamol", dapInvasive: "No" },
          neuro: { apnea: "Sí", seizures: "No", cranialUs: "HIV grado I", mri: "No realizada", hydrocephalus: "No", hydroSurgery: "No" },
          ropExams: [],
          surgeries: []
        },
        discharge: { date: "", condition: "", destination: "", weightG: "", lengthCm: "", hcCm: "", feeding: "", homeO2: "No", screenFei: "Normal", screenOea: "Pendiente", screenOximetry: "Pendiente", screenRedReflex: "Pendiente", vaccines: "Pendiente", diagnoses: [], medications: "", indications: "" },
        epicrisisDraft: { text: "", snapshot: null, validated: false, validatedBy: "", validatedAt: "" }
      },
      {
        id: "NEO-2026-000004",
        hc: "HC-91355",
        fullName: "Lucas Pereyra",
        motherName: "Marina Pereyra",
        motherDni: "35.612.880",
        sex: "M",
        birthDate: "2026-11-22",
        birthTime: "08:40",
        admitDate: "2026-11-22",
        dischargeDate: "",
        sector: "UTI2",
        status: "ingreso_incompleto",
        gaWeeks: 35,
        gaDays: 6,
        birthWeight: 2410,
        birthLength: 46.5,
        birthHc: 32.5,
        admission: {
          origin: "Intramuros",
          obstetrician: "Dra. V. Luna",
          tempC: 36.5,
          baseExcess: "",
          maternalAge: "",
          parity: "Primípara",
          parityDetail: "",
          antenatalSteroids: "No",
          mgso4: "No",
          diabetes: "Sí",
          diabetesType: "Gestacional",
          diabetesTx: "Dieta",
          hba1c: "5.8%",
          rpo: "No",
          rpoHours: 6,
          chorio: "",
          gbs: "Desconocido",
          maternalAbx: "Sin antibióticos / < 2 h",
          maternalMaxTemp: 37.1,
          examStatus: "Buen aspecto",
          apgar1: 8,
          apgar5: 9,
          resuscitation: "No",
          vppi: "",
          intubation: "",
          chestCompressions: "",
          maxO2Delivery: "",
          adrenaline: "",
          adrenalineDoses: "",
          diagnoses: ["P07.3", "P70.4"],
          validatedBy: "",
          validatedAt: ""
        },
        admissionDraft: { text: "", snapshot: null, validated: false, validatedBy: "", validatedAt: "" },
        hosp: {
          respCoverage: "incompleta",
          sdr: "No",
          surfactantDoses: 0,
          surfactantHours: "",
          surfactantRoute: "",
          pneumothorax: "No",
          respEvents: [],
          nutrCoverage: "incompleta",
          nec: "No",
          nutrEvents: [],
          iaasCoverage: "incompleta",
          earlySepsis: "No",
          iaasEpisodes: [],
          catheters: [],
          transfusions: [],
          cardio: { echo: "No", chd: "No", dap: "No", dapMed: "", dapInvasive: "" },
          neuro: { apnea: "No", seizures: "No", cranialUs: "No realizada", mri: "No realizada", hydrocephalus: "No", hydroSurgery: "No" },
          ropExams: [],
          surgeries: []
        },
        discharge: { date: "", condition: "", destination: "", weightG: "", lengthCm: "", hcCm: "", feeding: "", homeO2: "No", screenFei: "Pendiente", screenOea: "Pendiente", screenOximetry: "Pendiente", screenRedReflex: "Pendiente", vaccines: "Pendiente", diagnoses: [], medications: "", indications: "" },
        epicrisisDraft: { text: "", snapshot: null, validated: false, validatedBy: "", validatedAt: "" }
      },
      {
        id: "NEO-2026-000005",
        hc: "HC-89040",
        fullName: "Valentina Morales",
        motherName: "Julieta Morales",
        motherDni: "33.901.200",
        sex: "F",
        birthDate: "2026-08-25",
        birthTime: "15:10",
        admitDate: "2026-08-25",
        dischargeDate: "2026-11-07",
        sector: "CE",
        status: "egresado",
        gaWeeks: 27,
        gaDays: 4,
        birthWeight: 920,
        birthLength: 35.0,
        birthHc: 24.5,
        admission: {
          origin: "Intramuros",
          obstetrician: "Dr. M. Salgado",
          tempC: 36.6,
          baseExcess: -3.2,
          maternalAge: 33,
          parity: "Primípara",
          parityDetail: "",
          antenatalSteroids: "Completo (2 dosis betametasona)",
          mgso4: "Sí",
          diabetes: "No",
          diabetesType: "",
          diabetesTx: "",
          hba1c: "",
          rpo: "No",
          rpoHours: "",
          chorio: "",
          gbs: "Negativo",
          maternalAbx: "No requerido",
          maternalMaxTemp: 36.7,
          examStatus: "Enfermedad clínica",
          apgar1: 6,
          apgar5: 8,
          resuscitation: "Sí",
          vppi: "Sí",
          intubation: "No",
          chestCompressions: "No",
          maxO2Delivery: 35,
          adrenaline: "No",
          adrenalineDoses: "",
          diagnoses: ["P07.0", "P07.2", "P22.0"],
          validatedBy: "Dra. Elena Torres",
          validatedAt: "2026-08-25 17:00"
        },
        admissionDraft: { text: "", snapshot: null, validated: true, validatedBy: "Dra. Elena Torres", validatedAt: "2026-08-25 17:00" },
        hosp: {
          respCoverage: "completa",
          sdr: "Sí",
          surfactantDoses: 1,
          surfactantHours: 2,
          surfactantRoute: "LISA / MIST",
          pneumothorax: "No",
          respEvents: [
            { id: "r51", day: 0, date: "2026-08-25", time: "15:25", event: "Inicio CPAP", modality: "CPAP", fio2: 35, peep: 6, flow: "" },
            { id: "r52", day: 20, date: "2026-09-14", time: "10:00", event: "Destete a CN", modality: "CN", fio2: 26, peep: "", flow: 1.0 },
            { id: "r53", day: 64, date: "2026-10-28", time: "10:00", event: "Retiro O2", modality: "AA", fio2: 21, peep: "", flow: "" }
          ],
          nutrCoverage: "completa",
          nec: "No",
          nutrEvents: [
            { id: "n51", day: 0, date: "2026-08-25", route: "Parenteral", event: "Inicio NPT", detail: "AA + lípidos" },
            { id: "n52", day: 1, date: "2026-08-26", route: "Enteral", event: "Inicio estímulo enteral", milk: "Leche materna", ccKg: 15, detail: "Calostro" },
            { id: "n53", day: 12, date: "2026-09-06", route: "Enteral", event: "Alcanza 100 cc/kg/d", milk: "Leche materna", ccKg: 105, detail: "Buena tolerancia" },
            { id: "n54", day: 14, date: "2026-09-08", route: "Enteral", event: "Fortificación", milk: "Leche materna fortificada", ccKg: 140, detail: "FM" },
            { id: "n55", day: 15, date: "2026-09-09", route: "Parenteral", event: "Suspensión NPT", detail: "15 días NPT" }
          ],
          iaasCoverage: "completa",
          earlySepsis: "No",
          iaasEpisodes: [],
          catheters: [
            { id: "c51", type: "PICC", insertDay: 1, removeDay: 15, site: "MSD", reason: "Fin de NPT", complication: "Ninguna" }
          ],
          transfusions: [],
          cardio: { echo: "Sí", chd: "No", dap: "No", dapMed: "", dapInvasive: "" },
          neuro: { apnea: "Sí", seizures: "No", cranialUs: "Normal", mri: "Normal", hydrocephalus: "No", hydroSurgery: "No" },
          ropExams: [
            { id: "rop51", day: 35, stage: 1, zone: "III", plus: "No", treatment: "Regresión espontánea" }
          ],
          surgeries: []
        },
        discharge: { date: "2026-11-07", condition: "Sano / Estable", destination: "Domicilio", weightG: 2340, lengthCm: 45.0, hcCm: 32.0, feeding: "Lactancia materna exclusiva", homeO2: "No", screenFei: "Normal", screenOea: "Pasa bilateral", screenOximetry: "Negativa", screenRedReflex: "Presente", vaccines: "BCG + Hepatitis B aplicadas", diagnoses: ["P07.0", "P27.1"], medications: "Hierro + Vitamina D", indications: "Control pediátrico y seguimiento de prematuros en 7 días." },
        epicrisisDraft: { text: "", snapshot: null, validated: true, validatedBy: "Dra. Elena Torres", validatedAt: "2026-11-07 14:10" }
      },
      {
        id: "NEO-2026-000006",
        hc: "HC-90218",
        fullName: "Thiago Fernández",
        motherName: "Belén Fernández",
        motherDni: "37.220.415",
        sex: "M",
        birthDate: "2026-10-25",
        birthTime: "22:50",
        admitDate: "2026-10-25",
        dischargeDate: "",
        sector: "UTI1",
        status: "hospitalizado",
        gaWeeks: 31,
        gaDays: 2,
        birthWeight: 1490,
        birthLength: 40.5,
        birthHc: 28.5,
        admission: {
          origin: "Derivado (Hospital Regional)",
          obstetrician: "No consignado",
          tempC: 36.1,
          baseExcess: -3.0,
          maternalAge: 29,
          parity: "Multipara",
          parityDetail: "G2 P1",
          antenatalSteroids: "Completo (2 dosis betametasona)",
          mgso4: "Sí",
          diabetes: "No",
          diabetesType: "",
          diabetesTx: "",
          hba1c: "",
          rpo: "No",
          rpoHours: "",
          chorio: "",
          gbs: "Negativo",
          maternalAbx: "No requerido",
          maternalMaxTemp: 36.6,
          examStatus: "Buen aspecto",
          apgar1: 7,
          apgar5: 9,
          resuscitation: "No",
          vppi: "",
          intubation: "",
          chestCompressions: "",
          maxO2Delivery: "",
          adrenaline: "",
          adrenalineDoses: "",
          diagnoses: ["P07.1", "P07.3", "Q25.0"],
          validatedBy: "Dra. Elena Torres",
          validatedAt: "2026-10-26 01:05"
        },
        admissionDraft: {
          text: "BORRADOR PREVIO (Temperatura registrada al momento de generar: 36.6 °C — ahora en ficha figura 36.1 °C).",
          snapshot: { tempC: 36.6, birthWeight: 1490, gaWeeks: 31, gaDays: 2, resuscitation: "No", diagnoses: "P07.1,P07.3,Q25.0" },
          validated: false,
          validatedBy: "",
          validatedAt: ""
        },
        hosp: {
          respCoverage: "completa",
          sdr: "No",
          surfactantDoses: 0,
          surfactantHours: "",
          surfactantRoute: "",
          pneumothorax: "No",
          respEvents: [
            { id: "r61", day: 0, date: "2026-10-25", time: "23:15", event: "Inicio CPAP", modality: "CPAP", fio2: 28, peep: 5, flow: "" },
            { id: "r62", day: 5, date: "2026-10-30", time: "10:00", event: "Retiro a AA", modality: "AA", fio2: 21, peep: "", flow: "" }
          ],
          nutrCoverage: "completa",
          nec: "No",
          nutrEvents: [
            { id: "n61", day: 0, date: "2026-10-25", route: "Parenteral", event: "Inicio NPT", detail: "AA" },
            { id: "n62", day: 1, date: "2026-10-26", route: "Enteral", event: "Inicio enteral", milk: "Leche materna", ccKg: 20, detail: "Buena tolerancia" },
            { id: "n63", day: 8, date: "2026-11-02", route: "Enteral", event: "Alcanza 100 cc/kg/d", milk: "Leche materna", ccKg: 110, detail: "Progresión completa" },
            { id: "n64", day: 10, date: "2026-11-04", route: "Parenteral", event: "Suspensión NPT", detail: "10 días NPT" }
          ],
          iaasCoverage: "completa",
          earlySepsis: "No",
          iaasEpisodes: [],
          catheters: [{ id: "c61", type: "PICC", insertDay: 1, removeDay: 10, site: "MSI", reason: "Fin de NPT", complication: "Ninguna" }],
          transfusions: [],
          cardio: { echo: "Sí", chd: "No", dap: "Sí", dapMed: "Ibuprofeno", dapInvasive: "No" },
          neuro: { apnea: "No", seizures: "No", cranialUs: "Normal", mri: "No realizada", hydrocephalus: "No", hydroSurgery: "No" },
          ropExams: [{ id: "rop61", day: 26, stage: 0, zone: "III", plus: "No", treatment: "Sin ROP" }],
          surgeries: []
        },
        discharge: { date: "", condition: "", destination: "", weightG: "", lengthCm: "", hcCm: "", feeding: "", homeO2: "No", screenFei: "Normal", screenOea: "Pasa bilateral", screenOximetry: "Negativa", screenRedReflex: "Presente", vaccines: "Hepatitis B aplicada", diagnoses: [], medications: "", indications: "" },
        epicrisisDraft: { text: "", snapshot: null, validated: false, validatedBy: "", validatedAt: "" }
      },
      {
        id: "NEO-2026-000007",
        hc: "HC-90910",
        fullName: "Emma Acosta",
        motherName: "Florencia Acosta",
        motherDni: "39.115.603",
        sex: "F",
        birthDate: "2026-11-12",
        birthTime: "09:20",
        admitDate: "2026-11-12",
        dischargeDate: "2026-11-17",
        sector: "CE",
        status: "egresado",
        gaWeeks: 39,
        gaDays: 2,
        birthWeight: 3510,
        birthLength: 50.0,
        birthHc: 35.0,
        admission: {
          origin: "Intramuros",
          obstetrician: "Dra. V. Luna",
          tempC: 36.9,
          baseExcess: -1.0,
          maternalAge: 25,
          parity: "Primípara",
          parityDetail: "",
          antenatalSteroids: "No aplica",
          mgso4: "No",
          diabetes: "No",
          diabetesType: "",
          diabetesTx: "",
          hba1c: "",
          rpo: "No",
          rpoHours: 3,
          chorio: "",
          gbs: "Negativo",
          maternalAbx: "No requerido",
          maternalMaxTemp: 36.6,
          examStatus: "Buen aspecto",
          apgar1: 9,
          apgar5: 10,
          resuscitation: "No",
          vppi: "",
          intubation: "",
          chestCompressions: "",
          maxO2Delivery: "",
          adrenaline: "",
          adrenalineDoses: "",
          diagnoses: ["P59.9"],
          validatedBy: "Dr. Lucas Benítez",
          validatedAt: "2026-11-12 11:00"
        },
        admissionDraft: { text: "", snapshot: null, validated: true, validatedBy: "Dr. Lucas Benítez", validatedAt: "2026-11-12 11:00" },
        hosp: {
          respCoverage: "completa",
          sdr: "No",
          surfactantDoses: 0,
          surfactantHours: "",
          surfactantRoute: "",
          pneumothorax: "No",
          respEvents: [{ id: "r71", day: 0, date: "2026-11-12", time: "09:20", event: "Aire ambiente", modality: "AA", fio2: 21, peep: "", flow: "" }],
          nutrCoverage: "completa",
          nec: "No",
          nutrEvents: [{ id: "n71", day: 0, date: "2026-11-12", route: "Enteral", event: "Pecho exclusivo", milk: "Leche materna", ccKg: 100, detail: "LME" }],
          iaasCoverage: "completa",
          earlySepsis: "No",
          iaasEpisodes: [],
          catheters: [],
          transfusions: [],
          cardio: { echo: "No", chd: "No", dap: "No", dapMed: "", dapInvasive: "" },
          neuro: { apnea: "No", seizures: "No", cranialUs: "No realizada", mri: "No realizada", hydrocephalus: "No", hydroSurgery: "No" },
          ropExams: [],
          surgeries: []
        },
        discharge: { date: "2026-11-17", condition: "Sano", destination: "Domicilio", weightG: 3440, lengthCm: 50.2, hcCm: 35.1, feeding: "Lactancia materna exclusiva", homeO2: "No", screenFei: "Normal", screenOea: "Pasa bilateral", screenOximetry: "Negativa", screenRedReflex: "Presente", vaccines: "BCG + Hepatitis B aplicadas", diagnoses: ["P59.9"], medications: "Ninguna", indications: "Control pediátrico habitual a las 48–72 h." },
        epicrisisDraft: { text: "", snapshot: null, validated: true, validatedBy: "Dr. Lucas Benítez", validatedAt: "2026-11-17 12:15" }
      },
      {
        id: "NEO-2026-000008",
        hc: "HC-89701",
        fullName: "Bautista Silva",
        motherName: "Andrea Silva",
        motherDni: "32.488.019",
        sex: "M",
        birthDate: "2026-10-08",
        birthTime: "02:35",
        admitDate: "2026-10-08",
        dischargeDate: "2026-10-17",
        sector: "UCI",
        status: "fallecido",
        gaWeeks: 25,
        gaDays: 0,
        birthWeight: 690,
        birthLength: 32.0,
        birthHc: 22.4,
        admission: {
          origin: "Derivado (Maternidad Oeste)",
          obstetrician: "No consignado",
          tempC: 35.8,
          baseExcess: -10.5,
          maternalAge: 35,
          parity: "Multipara",
          parityDetail: "G4 P3",
          antenatalSteroids: "No",
          mgso4: "No",
          diabetes: "No",
          diabetesType: "",
          diabetesTx: "",
          hba1c: "",
          rpo: "Sí",
          rpoHours: 36,
          chorio: "Sí",
          gbs: "Desconocido",
          maternalAbx: "Sin antibióticos / < 2 h",
          maternalMaxTemp: 38.4,
          examStatus: "Enfermedad clínica",
          apgar1: 3,
          apgar5: 6,
          resuscitation: "Sí",
          vppi: "Sí",
          intubation: "Sí",
          chestCompressions: "Sí",
          maxO2Delivery: 100,
          adrenaline: "Sí",
          adrenalineDoses: 1,
          diagnoses: ["P07.0", "P07.2", "P22.0", "P52.2"],
          validatedBy: "Dra. Carolina Méndez",
          validatedAt: "2026-10-08 04:15"
        },
        admissionDraft: { text: "", snapshot: null, validated: true, validatedBy: "Dra. Carolina Méndez", validatedAt: "2026-10-08 04:15" },
        hosp: {
          respCoverage: "completa",
          sdr: "Sí",
          surfactantDoses: 2,
          surfactantHours: 1,
          surfactantRoute: "TET",
          pneumothorax: "Sí",
          respEvents: [
            { id: "r81", day: 0, date: "2026-10-08", time: "02:55", event: "Intubación inicial", modality: "VMC", fio2: 90, peep: 6, flow: "" },
            { id: "r82", day: 2, date: "2026-10-10", time: "16:00", event: "Escalamiento VAFO", modality: "VAFO", fio2: 85, peep: 12, flow: "" }
          ],
          nutrCoverage: "completa",
          nec: "No",
          nutrEvents: [
            { id: "n81", day: 0, date: "2026-10-08", route: "Parenteral", event: "Inicio NPT", detail: "AA + dextrosa" }
          ],
          iaasCoverage: "completa",
          earlySepsis: "Sí",
          iaasEpisodes: [
            { id: "i81", day: 1, date: "2026-10-09", syndrome: "Sepsis precoz grave", cultureConfirmed: "Sí", focus: "Hemocultivo", germ: "Escherichia coli", abx1: "Ampicilina", abx2: "Gentamicina", days: 8, catheterRelated: "No" }
          ],
          catheters: [
            { id: "c81", type: "CVU", insertDay: 0, removeDay: 9, site: "Umbilical venoso", reason: "Fallecimiento", complication: "Ninguna" },
            { id: "c82", type: "CAU", insertDay: 0, removeDay: 9, site: "Umbilical arterial", reason: "Fallecimiento", complication: "Ninguna" }
          ],
          transfusions: [
            { id: "t81", day: 2, component: "Glóbulos rojos desplematizados", indication: "Shock séptico", mlKg: 15, reaction: "No" }
          ],
          cardio: { echo: "Sí", chd: "No", dap: "Sí", dapMed: "Ibuprofeno", dapInvasive: "No" },
          neuro: { apnea: "No", seizures: "Sí", cranialUs: "HIV grado IV", mri: "No realizada", hydrocephalus: "No", hydroSurgery: "No" },
          ropExams: [],
          surgeries: []
        },
        discharge: { date: "2026-10-17", condition: "Fallecido", destination: "Obituario", weightG: 710, lengthCm: "", hcCm: "", feeding: "NPO", homeO2: "No", screenFei: "No aplica", screenOea: "No aplica", screenOximetry: "No aplica", screenRedReflex: "No aplica", vaccines: "No aplica", diagnoses: ["P07.0", "P36.4", "P52.2"], medications: "", indications: "Se realizó contención familiar y cierre de historia clínica." },
        epicrisisDraft: { text: "", snapshot: null, validated: true, validatedBy: "Dra. Carolina Méndez", validatedAt: "2026-10-17 18:45" }
      }
    ];

    // Casos guía adaptados + cohorte generada (cohort.js), siempre con los mismos datos ficticios.
    const COHORT = global.NEOSALUD_COHORT;
    if (COHORT) {
      patients.forEach((p) => COHORT.patchSeed(p));
      patients.push(...COHORT.generate(createBlankPatient, patients.length + 1));
    }
    // Datos de demo coherentes: ningún subcampo con valor si su pregunta padre lo deja cerrado.
    const SCH = global.NEOSALUD_SCHEMA;
    if (SCH) patients.forEach((p) => { SCH.migrateAdmissionV4(p); SCH.migrateNeuroV3(p); });
    if (COHORT && COHORT.fillV4Demo) patients.forEach((p, i) => COHORT.fillV4Demo(p, i));
    if (COHORT && COHORT.completeDemo) patients.forEach((p, i) => COHORT.completeDemo(p, i));
    if (COHORT && COHORT.deriveDemoAnswers) patients.forEach((p) => COHORT.deriveDemoAnswers(p));
    if (SCH) patients.forEach((p) => SCH.discardClosedBranches(p));

    const sampleImportBatches = {
      censoSemanal: {
        fileName: "censo_neonatologia_semana47.xlsx",
        uploadedAt: "2026-11-22 10:15",
        rows: [
          {
            rowId: "row-1",
            action: "create",
            hc: "HC-91402",
            fullName: "Olivia Gómez",
            motherName: "Daniela Gómez",
            sex: "F",
            birthDate: "2026-11-21",
            gaWeeks: 36,
            gaDays: 4,
            birthWeight: 2640,
            sector: "UTI2",
            idCheck: { hc: true, sex: true, birthDate: true, status: "new" },
            warnings: [],
            decision: "pending"
          },
          {
            rowId: "row-2",
            action: "update",
            targetId: "NEO-2026-000004",
            hc: "HC-91355",
            fullName: "Lucas Pereyra",
            motherName: "Marina Pereyra",
            sex: "M",
            birthDate: "2026-11-22",
            gaWeeks: 35,
            gaDays: 6,
            birthWeight: 2410,
            sector: "UTI2",
            tempC: 36.7,
            maternalAge: 30,
            idCheck: { hc: true, sex: true, birthDate: true, status: "verified" },
            warnings: ["Actualiza Temperatura ingreso (36.5 → 36.7 °C) y Edad materna (Vacío → 30 años)"],
            decision: "pending"
          },
          {
            rowId: "row-3",
            action: "update",
            targetId: "NEO-2026-000002",
            hc: "HC-91204",
            fullName: "Mateo Cabrera",
            motherName: "Lucía Cabrera",
            sex: "F",
            birthDate: "2026-11-18",
            gaWeeks: 38,
            gaDays: 4,
            birthWeight: 3280,
            sector: "UCI",
            idCheck: { hc: true, sex: false, birthDate: true, status: "blocked" },
            warnings: ["BLOQUEO 3-ID: Sexo en planilla (F) no coincide con ficha activa (M). Importación impedida para evitar cruce de pacientes."],
            decision: "rejected"
          }
        ]
      }
    };

    const auditLog = [
      { ts: "2026-11-22 09:05", user: "Lic. Martín Vera", role: "Jefe de Enfermería", action: "Alta rápida de paciente", target: "NEO-2026-000004 (Lucas Pereyra)", detail: "Creado en estado Ingreso incompleto · Nivel UTI 2" },
      { ts: "2026-11-21 18:40", user: "Dra. Elena Torres", role: "Neonatóloga de planta", action: "Edición de ficha de ingreso", target: "NEO-2026-000006 (Thiago Fernández)", detail: "Temperatura ingreso: 36.6 °C → 36.1 °C (borrador marcado desfasado)" },
      { ts: "2026-11-18 21:10", user: "Dr. Lucas Benítez", role: "Médico de guardia", action: "Validación de ingreso", target: "NEO-2026-000002 (Mateo Cabrera)", detail: "Firma registrada · Estado actualizado a Hospitalizado" },
      { ts: "2026-11-17 15:20", user: "Dra. Elena Torres", role: "Neonatóloga de planta", action: "Validación de epicrisis", target: "NEO-2026-000001 (Alma Ríos)", detail: "Epicrisis firmada (112 días de internación) · Estado Egresado" }
    ];

    return {
      version: STATE_VERSION,
      activeRoleId: "planta",
      sessionTimeoutMin: 25,
      serviceBeds: SERVICE_BEDS,
      levelProtocol: "",
      eosIncidence: 0.5,
      kaiserVersion: "2024",
      financiers: JSON.parse(JSON.stringify(FINANCIERS)),
      indicationTemplates: INDICATION_TEMPLATES.map((t) => Object.assign({}, t)),
      patients,
      sampleImportBatches,
      auditLog
    };
  }

  global.NEOSALUD_DATA = {
    ROLES,
    PERMISSIONS,
    ROLE_INFO,
    ROLE_LABELS,
    ROLE_ORDER,
    EXTRA_USERS,
    EXTRA_ROLES,
    SECTORS,
    SERVICE_BEDS,
    ISOLATION_TYPES,
    ISOLATION_HINTS,
    ensureCareFields,
    CIE10_CATALOG,
    FINANCIERS,
    INDICATION_TEMPLATES,
    LEGACY_TEMPLATE_IDS,
    EXAMPLE_TEMPLATE_FIRST_LINES,
    EXAMPLE_ICTER_TEXT,
    LEVEL_PROTOCOL_SUMMARY,
    MICROORGANISMS,
    ANTIBIOTICS,
    RESP_MODALITIES,
    STATE_VERSION,
    createBlankPatient,
    createSeedState
  };
})(window);
