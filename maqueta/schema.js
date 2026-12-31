// Esquema declarativo de la ficha de ingreso (Argentina).
//
// Cada campo declara:
//   key      · nombre del dato
//   scope    · "p" (dato del paciente) o "a" (dato del ingreso, p.admission)
//   type     · select | number | text | date | time | textarea | yesno
//              checkgroup (casillas; valor = lista) · combo (texto con lista sugerida del catálogo «catalog»)
//   group    · título del bloque que agrupa los subcampos de una casilla (patologías obstétricas)
//   core     · true = variable núcleo; false = propuesta «A confirmar» con el servicio
//   showIf   · { key, eq }, { key, in: [...] }, { key, notEq }, { key, has } (casilla marcada) o { anyOf: [...] }: el campo solo existe si la respuesta del
//              campo padre coincide. Al cerrarse la rama, su valor se descarta (cero huérfanos).
//   options  · lista de valores o pares [valor, etiqueta]
//
// La maqueta usa este esquema para validar con el hospital qué variables se cargan.
(function (global) {
  const YES_NO = ["Sí", "No"];
  const BLOOD_GROUPS = ["0 Rh (+)", "0 Rh (−)", "A Rh (+)", "A Rh (−)", "B Rh (+)", "B Rh (−)", "AB Rh (+)", "AB Rh (−)"];
  const SEROLOGY = ["No reactiva", "Reactiva", "No realizada"];

  // Patologías obstétricas: lista literal del sistema de referencia (Clínica Santa María),
  // relevada en su demo el 28/11/2026 (docs/09 §4.2). «Sin patología» es excluyente.
  // «HTA crónica» se agrega por pedido del médico (01/12/2026): va por fuera de SHIE, y ambos se
  // agrupan como «Trastornos hipertensivos del embarazo» para estadística y exportación.
  const OB_PATHOLOGIES = [
    "Sin patología", "SHIE", "HTA crónica", "RCIU", "Síntomas de parto prematuro", "RPO", "Infección ovular",
    "Oligoamnios", "Polihidroamnios", "Metrorragia", "Placenta previa", "Anemia", "ITU",
    "Rh (−) sensibilizada", "CIE", "Diabetes (gestacional o mellitus)", "Fertilización",
    "Antibióticos maternos", "Portadora de estreptococo grupo B", "Malformación fetal por eco",
    "Distress fetal por eco", "Embarazo múltiple", "Otros"
  ];
  // Neurología (docs/13, 15/12/2026): anticonvulsivantes que nombró el médico y tratamientos de la
  // dilatación ventricular posthemorrágica (un paciente puede pasar por más de uno, D30).
  const ANTICONVULSANTS = ["Fenobarbital", "Levetiracetam", "Difenilhidantoína", "Lidocaína", "Benzodiacepina", "Otro"];
  const PHVD_TREATMENTS = ["Sin dispositivo", "Reservorio", "Derivación ventrículo-externa", "Derivación ventrículo-subgaleal", "Derivación ventrículo-peritoneal"];
  // Estudios de la cronología que abren la pregunta de la dilatación: un EEG no la abre.
  const IMAGING_TYPES = ["Ecografía cerebral", "Resonancia magnética", "Tomografía de cráneo"];
  const YESNO_FULL = ["No", "Sí", "Desconocido", "No aplica", "No consignado"];
  const has = (item) => ({ key: "obPath", has: item });

  // Antibióticos intraparto: las 4 categorías exactas de la calculadora Kaiser.
  const KAISER_ABX = [
    ["Amplio espectro > 4 h", "Amplio espectro > 4 h antes del nacimiento"],
    ["Amplio espectro 2–3,9 h", "Amplio espectro 2 a 3,9 h antes del nacimiento"],
    ["Específico EGB > 2 h", "Específico para EGB > 2 h antes del nacimiento"],
    ["Sin ATB o < 2 h", "Sin antibióticos o cualquier antibiótico < 2 h antes"]
  ];

  const ADMISSION_SECTIONS = [
    {
      id: "identificacion",
      title: "Identificación y nacimiento",
      sub: "Datos filiatorios del recién nacido y de la madre, cobertura, fecha y procedencia",
      fields: [
        { key: "hc", scope: "p", label: "N° de historia clínica", type: "text", core: true, mono: true },
        // docs/17 PED-60: identifica el episodio de internación; la historia clínica identifica al bebé.
        { key: "caseNumber", scope: "a", label: "N.º de caso", type: "text", core: true, mono: true,
          help: "Número de esta internación, el que va en recetas y pedidos. No es la historia clínica" },
        { key: "dniStatus", scope: "a", label: "DNI del recién nacido", type: "select", core: true,
          options: ["Con DNI", "En trámite", "Sin DNI (extranjero / sin documentación)"] },
        { key: "rnDni", scope: "a", label: "N° de DNI del RN", type: "text", core: true, mono: true, showIf: { key: "dniStatus", eq: "Con DNI" } },
        { key: "motherName", scope: "p", label: "Nombre y apellido de la madre", type: "text", core: true },
        { key: "motherDni", scope: "p", label: "DNI de la madre", type: "text", core: true, mono: true },
        { key: "fatherName", scope: "a", label: "Nombre y apellido del padre", type: "text", core: false },
        { key: "coverage", scope: "a", label: "Cobertura de salud", type: "select", core: true,
          options: ["Obra social", "Prepaga", "Sin cobertura (sistema público)"] },
        { key: "coverageName", scope: "a", label: "Financiador", type: "combo", core: true, catalog: "financiers",
          showIf: { key: "coverage", in: ["Obra social", "Prepaga"] },
          help: "Elegí de la lista o escribí otro. Lista de ejemplo: se edita en Configuración" },
        { key: "sumar", scope: "a", label: "Inscripto en Programa SUMAR", type: "select", core: false, options: YES_NO,
          showIf: { key: "coverage", eq: "Sin cobertura (sistema público)" } },
        { key: "birthDate", scope: "p", label: "Fecha de nacimiento", type: "date", core: true },
        { key: "birthTime", scope: "p", label: "Hora de nacimiento", type: "time", core: true },
        { key: "admitDate", scope: "p", label: "Fecha de ingreso a la unidad", type: "date", core: true },
        { key: "origin", scope: "a", label: "Procedencia", type: "select", core: true,
          options: ["Intramuros", "Derivado de otra institución", "Nacido en domicilio / en tránsito"] },
        { key: "originSector", scope: "a", label: "Sector de origen", type: "select", core: true,
          options: ["Sala de partos", "Internación conjunta", "Consultorio", "Guardia"], showIf: { key: "origin", eq: "Intramuros" } },
        { key: "referralFrom", scope: "a", label: "Institución de origen", type: "text", core: true,
          showIf: { key: "origin", eq: "Derivado de otra institución" } },
        { key: "transport", scope: "a", label: "Traslado", type: "select", core: false,
          options: ["Traslado neonatal en incubadora", "Ambulancia sin incubadora", "Medios propios"],
          showIf: { key: "origin", eq: "Derivado de otra institución" } },
        // docs/17 PED-67: para el reingreso a 72 h. La historia clínica es la misma; el N.º de caso cambia.
        { key: "readmission", scope: "a", label: "¿Es un reingreso a Neonatología?", type: "select", core: true, options: YES_NO },
        { key: "readmitPlanned", scope: "a", label: "Reingreso programado", type: "select", core: true, options: YES_NO, showIf: { key: "readmission", eq: "Sí" } },
        { key: "readmitSame", scope: "a", label: "Por el mismo problema de la internación anterior", type: "select", core: true, options: YES_NO, showIf: { key: "readmission", eq: "Sí" } },
        { key: "idBand", scope: "a", label: "Pulsera de identificación del RN colocada", type: "select", core: false, options: YES_NO }
      ]
    },
    {
      id: "antropometria",
      title: "Edad gestacional y antropometría",
      sub: "Sexo, edad gestacional, peso, talla y perímetro cefálico con Fenton e Intergrowth-21st",
      after: "growth",
      fields: [
        { key: "sex", scope: "p", label: "Sexo", type: "select", core: true,
          options: [["F", "Femenino"], ["M", "Masculino"], ["I", "Indeterminado"]] },
        { key: "gaWeeks", scope: "p", label: "EG semanas", type: "number", core: true, min: 22, max: 43 },
        { key: "gaDays", scope: "p", label: "EG días (0–6)", type: "number", core: true, min: 0, max: 6 },
        { key: "gaMethod", scope: "a", label: "Método de estimación de la EG", type: "select", core: false,
          // docs/13 PED-22 (D24): «< 20 sem» no se reparte entre precoz y tardía (sería inventar);
          // lo ya cargado se sigue viendo como opción anterior y no se ofrece en cargas nuevas.
          options: ["FUM confiable", "Ecografía precoz (< 14 sem)", "Ecografía tardía (≥ 14 sem)", "Examen físico (Capurro / Ballard)"],
          legacy: { "Ecografía precoz (< 20 sem)": "Ecografía precoz (< 20 sem) · opción anterior" } },
        { key: "birthWeight", scope: "p", label: "Peso al nacer (g)", type: "number", core: true, min: 300, max: 6000 },
        { key: "birthLength", scope: "p", label: "Talla (cm)", type: "number", core: true, step: 0.1 },
        { key: "birthHc", scope: "p", label: "Perímetro cefálico (cm)", type: "number", core: true, step: 0.1 },
        { key: "tempC", scope: "a", label: "Temperatura al ingreso (°C)", type: "number", core: true, step: 0.1 }
      ]
    },
    {
      id: "embarazo",
      title: "Embarazo y antecedentes maternos",
      sub: "Controles, maduración pulmonar, patologías obstétricas (modelo Santa María) y medicación materna",
      after: "embarazo",
      fields: [
        { key: "maternalAge", scope: "a", label: "Edad materna (años)", type: "number", core: true, min: 10, max: 60 },
        { key: "parity", scope: "a", label: "Paridad", type: "select", core: true, options: [["Primípara", "Primípara"], ["Multipara", "Multípara"]] },
        { key: "parityDetail", scope: "a", label: "Fórmula obstétrica (G P C A)", type: "text", core: true, showIf: { key: "parity", eq: "Multipara" },
          placeholder: "Ej. G3 P1 C1 A0" },
        { key: "prenatalCare", scope: "a", label: "Controles prenatales", type: "select", core: true,
          options: ["Controlado (5 o más controles)", "Insuficiente (menos de 5)", "Sin controles"] },
        { key: "antenatalSteroids", scope: "a", label: "Corticoides antenatales", type: "select", core: true,
          options: [["Completo (2 dosis betametasona)", "Curso completo"], ["Completo + refuerzo", "Curso completo + refuerzo"],
            ["Incompleto (1 dosis)", "Curso incompleto"], ["No", "No recibió"], ["No aplica", "No aplica (término)"]] },
        { key: "mgso4", scope: "a", label: "Sulfato de magnesio (neuroprotección)", type: "select", core: true, options: YES_NO },
        { key: "substanceUse", scope: "a", label: "Consumo de sustancias en el embarazo", type: "select", core: false,
          options: ["No", "Tabaco", "Alcohol", "Otras sustancias", "Más de una"] },
        { key: "veganDiet", scope: "a", label: "Dieta vegana / vegetariana estricta", type: "select", core: false, options: YES_NO },
        { key: "obPath", scope: "a", label: "Patologías obstétricas", type: "checkgroup", core: true, options: OB_PATHOLOGIES,
          exclusive: "Sin patología", help: "Marcá todas las que correspondan. «Sin patología» desmarca las demás" },
        // SHIE: categorías definidas por el médico (01/12/2026). La HTA crónica sola es otra casilla.
        { key: "hypertension", scope: "a", label: "Tipo de SHIE", type: "select", core: true, group: "SHIE",
          options: ["Hipertensión gestacional", "Preeclampsia sin criterios de gravedad", "Preeclampsia con criterios de gravedad",
            "Eclampsia", "Síndrome HELLP", "HTA crónica con preeclampsia sobreagregada"], showIf: has("SHIE") },
        { key: "diabetesType", scope: "a", label: "Tipo de diabetes materna", type: "select", core: true, group: "Diabetes materna",
          options: ["Gestacional", "Mellitus tipo 1", "Mellitus tipo 2", "Pregestacional no especificada", "Desconocido"],
          showIf: has("Diabetes (gestacional o mellitus)") },
        { key: "diabetesTx", scope: "a", label: "Tratamiento de diabetes materna", type: "select", core: true, group: "Diabetes materna",
          options: ["Dieta", "Metformina", "Insulina", "Combinado", "Otro", "Desconocido"], showIf: has("Diabetes (gestacional o mellitus)") },
        { key: "hba1c", scope: "a", label: "HbA1c materna (%)", type: "number", core: false, step: 0.1, group: "Diabetes materna",
          showIf: has("Diabetes (gestacional o mellitus)") },
        { key: "chorioClinical", scope: "a", label: "Corioamnionitis clínica", type: "select", core: true, options: YESNO_FULL,
          group: "Rotura de membranas e infección ovular", showIf: { anyOf: [has("RPO"), has("Infección ovular")] } },
        { key: "chorioHisto", scope: "a", label: "Corioamnionitis histológica", type: "select", core: true, options: YESNO_FULL,
          group: "Rotura de membranas e infección ovular", showIf: { anyOf: [has("RPO"), has("Infección ovular")] } },
        { key: "multiple", scope: "a", label: "Tipo de embarazo múltiple", type: "select", core: true, group: "Embarazo múltiple",
          options: ["Gemelar", "Triple", "Cuádruple o más", "Desconocido"], showIf: has("Embarazo múltiple") },
        { key: "chorionicity", scope: "a", label: "Corionicidad y amnionicidad", type: "select", core: true, group: "Embarazo múltiple",
          options: ["Monocorial monoamniótico", "Monocorial biamniótico", "Bicorial biamniótico", "No determinada"], showIf: has("Embarazo múltiple") },
        { key: "multipleCount", scope: "a", label: "Número total de recién nacidos", type: "number", core: true, min: 2, max: 8,
          group: "Embarazo múltiple", showIf: has("Embarazo múltiple") },
        { key: "birthOrder", scope: "a", label: "Orden de nacimiento", type: "number", core: true, min: 1, max: 8,
          group: "Embarazo múltiple", showIf: has("Embarazo múltiple") },
        { key: "weightDiscordance", scope: "a", label: "Discordancia de peso", type: "select", core: true, options: YESNO_FULL,
          group: "Embarazo múltiple", showIf: has("Embarazo múltiple") },
        { key: "otherObPath", scope: "a", label: "Especifique otra patología", type: "textarea", core: true,
          group: "Otra patología obstétrica", showIf: has("Otros") },
        { key: "maternalMeds", scope: "a", label: "Medicación materna", type: "textarea", core: true,
          placeholder: "Ej. Levotiroxina 50 µg/día; sulfato ferroso; labetalol 200 mg c/12 h", help: "Se copia tal cual al texto de ingreso" }
      ]
    },
    {
      id: "serologias",
      title: "Serologías y tamizajes maternos",
      sub: "Infecciones de transmisión vertical controladas en el embarazo",
      fields: [
        { key: "vdrl", scope: "a", label: "Sífilis (VDRL)", type: "select", core: true, options: SEROLOGY },
        { key: "syphilisTx", scope: "a", label: "Tratamiento materno de sífilis", type: "select", core: true,
          options: ["Adecuado (penicilina, > 30 días antes del parto)", "Inadecuado o incompleto", "Sin tratamiento"],
          showIf: { key: "vdrl", eq: "Reactiva" } },
        { key: "hivSerology", scope: "a", label: "HIV", type: "select", core: true, options: SEROLOGY },
        { key: "chagas", scope: "a", label: "Chagas", type: "select", core: true, options: SEROLOGY },
        { key: "toxo", scope: "a", label: "Toxoplasmosis", type: "select", core: true,
          options: ["IgG no reactiva (susceptible)", "IgG reactiva (inmune)", "IgM reactiva (sospecha de infección aguda)", "No realizada"] },
        { key: "hbsag", scope: "a", label: "Hepatitis B (HBsAg)", type: "select", core: true, options: SEROLOGY },
        { key: "hcv", scope: "a", label: "Hepatitis C (HCV)", type: "select", core: true, options: SEROLOGY },
        { key: "cmv", scope: "a", label: "Citomegalovirus (CMV)", type: "select", core: true,
          options: ["IgG + / IgM −", "IgG −", "IgG + / IgM +", "No realizada"] },
        { key: "gbs", scope: "a", label: "Estreptococo grupo B (EGB)", type: "select", core: true, options: ["Negativo", "Positivo", "Desconocido"],
          help: "Si se marca «Portadora de estreptococo grupo B» en patologías obstétricas, queda en Positivo" },
        { key: "otherSerology", scope: "a", label: "Otras serologías", type: "text", core: false, optional: true,
          placeholder: "Ej. Rubéola IgG +; parvovirus B19 IgM −" }
      ]
    },
    {
      id: "parto",
      title: "Parto y rotura de membranas",
      sub: "Vía de nacimiento, líquido amniótico y los datos que usa la calculadora Kaiser",
      after: "parto",
      fields: [
        { key: "deliveryType", scope: "a", label: "Tipo de parto", type: "select", core: true,
          options: ["Vaginal espontáneo", "Vaginal instrumental (fórceps / vacuum)", "Cesárea programada", "Cesárea de urgencia"] },
        { key: "presentation", scope: "a", label: "Presentación", type: "select", core: true, options: ["Cefálica", "Podálica / pelviana", "Transversa"] },
        { key: "amnioticFluid", scope: "a", label: "Líquido amniótico", type: "select", core: true, options: ["Claro", "Meconial", "Hemático", "Fétido / purulento"] },
        { key: "rpoHours", scope: "a", label: "Horas de bolsa rota", type: "number", core: true, min: 0, step: 0.5,
          help: "Se pide en todos los partos (lo usa el Kaiser). Bolsa íntegra hasta la cesárea = 0" },
        { key: "maternalMaxTemp", scope: "a", label: "Temperatura materna máxima intraparto (°C)", type: "number", core: true, step: 0.1 },
        { key: "maternalAbx", scope: "a", label: "Antibióticos intraparto (categoría Kaiser)", type: "select", core: true, options: KAISER_ABX,
          help: "Broad spectrum > 4 h · Broad spectrum 2–3.9 h · GBS specific > 2 h · No antibiotics or any < 2 h" },
        { key: "cordClamping", scope: "a", label: "Pinzamiento del cordón", type: "select", core: false,
          options: ["Inmediato (< 30 s)", "Tardío (≥ 30–60 s)", "Ordeñe de cordón"] }
      ]
    },
    {
      id: "recepcion",
      title: "Recepción y reanimación",
      sub: "Apgar, maniobras en sala de partos, gases y calculadoras automáticas",
      after: "calculators",
      fields: [
        { key: "apgar1", scope: "a", label: "Apgar 1 min", type: "number", core: true, min: 0, max: 10 },
        { key: "apgar5", scope: "a", label: "Apgar 5 min", type: "number", core: true, min: 0, max: 10 },
        { key: "apgar10", scope: "a", label: "Apgar 10 min", type: "number", core: false, min: 0, max: 10 },
        { key: "resuscitation", scope: "a", rowStart: true, label: "¿Requirió reanimación?", type: "select", core: true, options: YES_NO },
        { key: "vppi", scope: "a", label: "VPPI", type: "select", core: true, options: YES_NO, showIf: { key: "resuscitation", eq: "Sí" } },
        { key: "drCpap", scope: "a", label: "CPAP", type: "select", core: true, options: YES_NO, showIf: { key: "resuscitation", eq: "Sí" } },
        { key: "intubation", scope: "a", label: "TET (intubación endotraqueal)", type: "select", core: true, options: YES_NO, showIf: { key: "resuscitation", eq: "Sí" } },
        { key: "chestCompressions", scope: "a", label: "Masaje cardíaco", type: "select", core: true, options: YES_NO, showIf: { key: "resuscitation", eq: "Sí" } },
        { key: "adrenaline", scope: "a", label: "Adrenalina", type: "select", core: true, options: YES_NO, showIf: { key: "resuscitation", eq: "Sí" } },
        { key: "adrenalineDoses", scope: "a", label: "Número de dosis de adrenalina", type: "number", core: true, min: 1, max: 10, showIf: { key: "adrenaline", eq: "Sí" } },
        { key: "maxO2Delivery", scope: "a", label: "FiO₂ máxima (%)", type: "number", core: true, min: 21, max: 100, showIf: { key: "resuscitation", eq: "Sí" } },
        { key: "drSurfactant", scope: "a", label: "Surfactante en sala de partos", type: "select", core: true, options: YES_NO, showIf: { key: "resuscitation", eq: "Sí" } },
        { key: "bloodGas", scope: "a", rowStart: true, label: "Gases en sangre", type: "select", core: true, options: YES_NO },
        { key: "gasSample", scope: "a", label: "Muestra", type: "select", core: true,
          options: ["Cordón", "Punción"], showIf: { key: "bloodGas", eq: "Sí" },
          help: "Cordón: en general vena umbilical. Punción: en general arterial, dentro de la primera hora" },
        { key: "gasPuncture", scope: "a", label: "Tipo de punción", type: "select", core: true,
          options: ["Arterial", "Venosa"], showIf: { key: "gasSample", eq: "Punción" } },
        { key: "gasPh", scope: "a", label: "pH", type: "number", core: true, step: 0.01, min: 6.5, max: 7.8, showIf: { key: "bloodGas", eq: "Sí" } },
        { key: "gasHco3", scope: "a", label: "HCO₃ (mmol/L)", type: "number", core: true, step: 0.1, showIf: { key: "bloodGas", eq: "Sí" } },
        { key: "gasBe", scope: "a", label: "EB (mmol/L)", type: "number", core: true, step: 0.1, showIf: { key: "bloodGas", eq: "Sí" },
          help: "El exceso de base alimenta el score CRIB II" },
        { key: "lifeThreateningMalformation", scope: "a", rowStart: true, label: "Malformación congénita con riesgo vital", type: "select", core: true,
          options: YES_NO, onlyWhen: "neocosur", help: "La pide el predictor Neocosur de mortalidad (500 a 1.500 g)" },
        { key: "examStatus", scope: "a", label: "Estado clínico del RN (Kaiser)", type: "select", core: true,
          options: ["Buen aspecto", "Equívoco", "Enfermedad clínica"], onlyWhen: "kaiser",
          help: "Clinical illness · Equivocal · Well appearing (definiciones de la calculadora)" }
      ]
    }
  ];

  // Datos estructurados por sistema durante la internación (scope "h" → p.hosp).
  // Relevado campo por campo de la referencia (docs/07) y adaptado a Argentina.
  //   tab      · pestaña de «Hospitalización y epicrisis» donde se muestra
  //   applies  · contexto clínico en que la sección existe ("lt36": nació antes de las 36 sem;
  //              "preterm": < 32 sem o < 1.500 g). Si no aplica, no se pide.
  //   type "yesno" · botones No / Sí + «otra respuesta» (Desconocido, No aplica, No consignado)
  const GERMS = (global.NEOSALUD_DATA && global.NEOSALUD_DATA.MICROORGANISMS) || [];
  const JENSEN = ["Sin DBP", "Grado 1 · cánula ≤ 2 L/min", "Grado 2 · cánula > 2 L/min o soporte no invasivo",
    "Grado 3 · ventilación mecánica invasiva", "No evaluable"];

  const NOT_DECEASED = { key: "condition", notEq: "Fallecido" };
  const TRANSFER_REASONS = ["Límite terapéutico (prestación que no hay acá)", "Falta de capacidad (cama, equipo o personal)", "Cobertura / financiador", "Otro motivo"];
  const FEI_OPTIONS = ["Tomada · resultado normal", "Tomada · resultado alterado (en seguimiento)", "Tomada · sin resultado aún", "No tomada"];
  const OEA_OPTIONS = ["Pasa ambos oídos", "No pasa oído derecho", "No pasa oído izquierdo", "No pasa ambos oídos · derivar a ORL", "Realizada en otro centro", "No realizada"];
  const AABR_OPTIONS = ["Pasa", "No pasa / refiere", "No realizado"]; // docs/15 PED-53

  const HOSP_SECTIONS = [
    // ---------- Respiratorio ----------
    {
      id: "h-resp", tab: "respiratorio", title: "Diagnósticos y complicaciones respiratorias",
      sub: "Lo que no surge de la línea de tiempo se pregunta una sola vez",
      fields: [
        { key: "sdr", scope: "h", label: "Membrana hialina / SDR", type: "yesno", core: true },
        { key: "surfactant", scope: "h", label: "Surfactante", type: "yesno", core: true },
        { key: "surfactantDoses", scope: "h", label: "Número de dosis", type: "number", core: true, min: 1, max: 4, showIf: { key: "surfactant", eq: "Sí" } },
        { key: "surfactantHours", scope: "h", label: "Edad a la primera dosis (horas)", type: "number", core: true, min: 0, showIf: { key: "surfactant", eq: "Sí" } },
        { key: "surfactantRoute", scope: "h", label: "Método", type: "select", core: true,
          options: ["INSURE", "LISA / MIST", "Por tubo en ventilación mecánica", "Otro"], showIf: { key: "surfactant", eq: "Sí" } },
        { key: "pneumothorax", scope: "h", label: "Neumotórax", type: "yesno", core: true },
        { key: "pneumoDrain", scope: "h", label: "Requirió drenaje pleural", type: "yesno", core: false, showIf: { key: "pneumothorax", eq: "Sí" } }
      ]
    },
    {
      id: "h-dbp", tab: "respiratorio", applies: "lt36", title: "Displasia broncopulmonar",
      sub: "Si llegó a evaluarse a las 36 semanas. «No evaluable»: egresó o falleció antes",
      fields: [
        { key: "dbpEval36", scope: "h", label: "Evaluación de DBP a las 36 semanas", type: "select", core: true,
          options: ["Sí", "No", "No evaluable", "Desconocido"] },
        { key: "dbpJensenConsigned", scope: "h", label: "Clasificación de Jensen consignada", type: "select", core: true,
          options: JENSEN, showIf: { key: "dbpEval36", eq: "Sí" },
          help: "Se propone la calculada desde la cronología; si consignás otra, quedan las dos" }
      ]
    },

    // ---------- Cardiovascular ----------
    {
      id: "h-cardio", tab: "cardio", title: "Cardiopatía congénita",
      sub: "Una sola vez por paciente; ecocardiogramas, ductus y DVA van en la cronología de abajo",
      fields: [
        { key: "cardio.chd", scope: "h", label: "Cardiopatía congénita", type: "yesno", core: true },
        { key: "cardio.chdDetail", scope: "h", label: "Cardiopatía (detalle)", type: "text", core: false, showIf: { key: "cardio.chd", eq: "Sí" } }
      ]
    },

    // ---------- Infeccioso ----------
    {
      id: "h-inf", tab: "infeccioso", title: "Sepsis precoz y colonización",
      sub: "El germen sale de la misma lista cerrada que los episodios de IAAS",
      fields: [
        { key: "earlySepsis", scope: "h", label: "Sepsis precoz (< 72 h)", type: "yesno", core: true },
        { key: "earlySepsisCulture", scope: "h", label: "Confirmación", type: "select", core: true,
          options: ["Hemocultivo positivo", "Sepsis clínica (hemocultivo negativo)"], showIf: { key: "earlySepsis", eq: "Sí" } },
        { key: "earlySepsisGerm", scope: "h", label: "Germen aislado", type: "select", core: true, options: GERMS,
          showIf: { key: "earlySepsisCulture", eq: "Hemocultivo positivo" } },
        { key: "earlySepsisGermOther", scope: "h", label: "Germen (si es «otro»)", type: "text", core: true,
          showIf: { key: "earlySepsisGerm", eq: "Otro (detallar)" } },
        { key: "iaas", scope: "h", label: "IAAS (infección asociada a la atención en salud)", type: "yesno", core: true,
          help: "Con «Sí» se registran los episodios abajo; la sepsis tardía es un episodio más" },
        { key: "colonization", scope: "h", label: "Colonización sin infección", type: "yesno", core: false },
        { key: "colonizationDetail", scope: "h", label: "Germen y resistencia", type: "text", core: false, showIf: { key: "colonization", eq: "Sí" } }
      ]
    },
    {
      id: "h-vertical", tab: "infeccioso", title: "Infecciones de transmisión vertical",
      sub: "Aparecen solo si la serología materna del ingreso fue reactiva (CMV y HCV: a confirmar)",
      fields: [
        { key: "chagasRn", scope: "h", label: "Chagas congénito: estudio del RN", type: "select", core: true,
          options: ["Micrométodo negativo · serología a los 10 meses", "Micrométodo positivo · en tratamiento", "Pendiente"],
          showIf: { key: "chagas", eq: "Reactiva" } },
        { key: "syphilisRn", scope: "h", label: "Sífilis congénita: conducta con el RN", type: "select", core: true,
          options: ["VDRL del RN no reactiva · seguimiento", "Penicilina 10 días", "Penicilina benzatínica dosis única", "En evaluación"],
          showIf: { key: "vdrl", eq: "Reactiva" } },
        { key: "hivProphylaxis", scope: "h", label: "HIV: profilaxis antirretroviral del RN", type: "yesno", core: true,
          showIf: { key: "hivSerology", eq: "Reactiva" } },
        { key: "hbvProphylaxis", scope: "h", label: "Hepatitis B: gammaglobulina + vacuna en 12 h", type: "yesno", core: true,
          showIf: { key: "hbsag", eq: "Reactiva" } },
        { key: "cmvRn", scope: "h", label: "CMV congénito: estudio del RN", type: "select", core: false,
          options: ["PCR en orina / saliva negativa", "PCR positiva · en evaluación", "PCR positiva · en tratamiento", "Pendiente"],
          showIf: { key: "cmv", eq: "IgG + / IgM +" } },
        { key: "hcvRn", scope: "h", label: "Hepatitis C: seguimiento del RN", type: "select", core: false,
          options: ["ARN-VHC a los 2–6 meses", "Anti-VHC a los 18 meses", "Seguimiento completo negativo", "Pendiente"],
          showIf: { key: "hcv", eq: "Reactiva" } }
      ]
    },

    // ---------- Nutrición y crecimiento ----------
    {
      id: "h-nutr", tab: "nutricion", title: "Gastrointestinal y nutrición",
      sub: "Parenteral, enterocolitis y perforación",
      fields: [
        { key: "npt", scope: "h", label: "Nutrición parenteral", type: "yesno", core: true },
        { key: "nec", scope: "h", label: "Enterocolitis necrotizante (NEC)", type: "yesno", core: true },
        { key: "necStage", scope: "h", label: "Estadio de Bell", type: "select", core: true,
          options: ["I (sospecha)", "II (confirmada)", "III (avanzada)"], showIf: { key: "nec", eq: "Sí" } },
        { key: "necSurgery", scope: "h", label: "Cirugía por NEC", type: "yesno", core: true, showIf: { key: "nec", eq: "Sí" } },
        { key: "necSurgeryType", scope: "h", label: "Tipo de cirugía", type: "text", core: true, showIf: { key: "necSurgery", eq: "Sí" },
          placeholder: "Ej. Laparotomía con resección e ileostomía" },
        { key: "necSurgeryDate", scope: "h", label: "Fecha de la cirugía", type: "date", core: true, showIf: { key: "necSurgery", eq: "Sí" } },
        { key: "sip", scope: "h", label: "Perforación intestinal espontánea", type: "yesno", core: true }
      ]
    },
    {
      id: "h-growth", tab: "nutricion", title: "Crecimiento",
      sub: "Peso mínimo y controles seriados (7 d, 14 d, 28 d, 36 semanas y alta)",
      fields: [
        { key: "minWeight", scope: "h", label: "Peso mínimo (g)", type: "number", core: true, min: 300 },
        { key: "minWeightDay", scope: "h", label: "Día de vida del peso mínimo", type: "number", core: true, min: 0 },
        { key: "enteralFullDay", scope: "h", label: "Día de alimentación enteral completa", type: "number", core: false, min: 0 },
        { key: "growthSeries", scope: "h", label: "Registra evaluación nutricional seriada", type: "yesno", core: true,
          help: "Con «Sí» se abre la tabla de controles: los 5 fijos y los de cualquier otra fecha" }
      ]
    },
    {
      id: "h-b12", tab: "nutricion", title: "Vitamina B12 del recién nacido",
      sub: "Se estudia sobre todo cuando la madre es vegana o vegetariana estricta",
      fields: [
        { key: "b12Study", scope: "h", label: "Se estudió vitamina B12 del RN", type: "yesno", core: false },
        { key: "b12Value", scope: "h", label: "Vitamina B12 del RN (pg/mL)", type: "number", core: false, showIf: { key: "b12Study", eq: "Sí" } },
        { key: "b12Treatment", scope: "h", label: "Recibió tratamiento con B12", type: "yesno", core: false, showIf: { key: "b12Study", eq: "Sí" } }
      ]
    },
    {
      id: "h-suppl", tab: "nutricion", title: "Inicio de suplementos",
      sub: "Día de vida en que empezó cada uno",
      fields: [
        { key: "ironDay", scope: "h", label: "Hierro (día de inicio)", type: "number", core: false, min: 0 },
        { key: "vitDDay", scope: "h", label: "Vitamina D (día de inicio)", type: "number", core: false, min: 0 },
        { key: "zincDay", scope: "h", label: "Zinc (día de inicio)", type: "number", core: false, min: 0 },
        // docs/13 PED-25.
        { key: "vitAcdDay", scope: "h", label: "Vitaminas A-C-D (día de inicio)", type: "number", core: false, min: 0 },
        { key: "phosphateDay", scope: "h", label: "Fosfato (día de inicio)", type: "number", core: false, min: 0 },
        { key: "calciumDay", scope: "h", label: "Calcio (día de inicio)", type: "number", core: false, min: 0 }
      ]
    },

    // ---------- Prematurez y screening (docs/14 PED-42) ----------
    // offRoutine: fuera de < 32 sem o < 1.500 g se ofrece igual, sin contar como pendiente.
    {
      id: "h-prem-labs", tab: "prematurez", applies: "preterm", offRoutine: true, title: "Exámenes quincenales del prematuro",
      sub: "Días 15 a 120 (± 4 días): hemograma, metabolismo óseo, función renal, hígado y hierro",
      fields: [
        { key: "biweeklyLabs", scope: "h", label: "Registra los exámenes quincenales", type: "yesno", core: true }
      ]
    },
    {
      id: "h-rop", tab: "prematurez", applies: "preterm", offRoutine: true, title: "Retinopatía del prematuro",
      sub: "Los controles se cargan abajo; el peor estadio se calcula solo",
      fields: [
        { key: "ropScreening", scope: "h", label: "Evaluación de ROP realizada", type: "yesno", core: true }
      ]
    },
    // La pesquisa metabólica y las EOA se guardaban con el egreso y conservan su clave y su lugar (scope "d"): cambia dónde se
    // cargan, no el dato. dueAtDischarge: en un internado todavía no están pendientes.
    {
      id: "h-screening", tab: "prematurez", dueAtDischarge: true, title: "Pesquisas neonatales",
      sub: "Pesquisa endocrino-metabólica (Ley 26.279) e hipoacusia (Ley 25.415). Se cargan acá una sola vez y se leen en el egreso",
      fields: [
        { key: "screenFei", scope: "d", rowStart: true, label: "Pesquisa endocrino-metabólica", type: "select", core: true,
          options: FEI_OPTIONS, showIf: NOT_DECEASED },
        { key: "screenFeiDate", scope: "d", label: "Fecha de la pesquisa endocrino-metabólica", type: "date", optional: true, showIf: { key: "screenFei", in: FEI_OPTIONS.slice(0, 3) } },
        { key: "screenFeiNote", scope: "d", label: "Observaciones de la pesquisa endocrino-metabólica", type: "text", optional: true, showIf: { key: "screenFei", in: FEI_OPTIONS } },
        { key: "screenFeiExt", scope: "d", label: "Pesquisa endocrino-metabólica ampliada", type: "yesno", optional: true, showIf: NOT_DECEASED },
        { key: "screenOea", scope: "d", rowStart: true, label: "Emisiones otoacústicas (EOA)", type: "select", core: true,
          options: OEA_OPTIONS, showIf: NOT_DECEASED },
        { key: "screenOeaDate", scope: "d", label: "Fecha de las EOA", type: "date", optional: true, showIf: { key: "screenOea", in: OEA_OPTIONS.slice(0, 5) } },
        { key: "screenOeaNote", scope: "d", label: "Observaciones de las EOA", type: "text", optional: true, showIf: { key: "screenOea", in: OEA_OPTIONS } },
        { key: "screenAbr", scope: "d", rowStart: true, label: "Potenciales auditivos automatizados (AABR)", type: "select", optional: true,
          options: AABR_OPTIONS, showIf: NOT_DECEASED },
        { key: "screenAbrDate", scope: "d", label: "Fecha de los AABR", type: "date", optional: true, showIf: { key: "screenAbr", in: AABR_OPTIONS.slice(0, 2) } },
        { key: "screenAbrNote", scope: "d", label: "Observaciones de los AABR", type: "text", optional: true, showIf: { key: "screenAbr", in: AABR_OPTIONS } }
      ]
    },

    // ---------- Neurológico ----------
    {
      id: "h-neuro", tab: "neuro", title: "Clínica neurológica",
      sub: "Apneas, convulsiones y su tratamiento, hipotermia terapéutica",
      fields: [
        { key: "neuro.apnea", scope: "h", label: "Apneas", type: "yesno", core: true },
        { key: "neuro.seizures", scope: "h", label: "Convulsiones", type: "yesno", core: true },
        { key: "neuro.acd1", scope: "h", label: "Anticonvulsivante 1", type: "select", core: true, options: ANTICONVULSANTS,
          showIf: { key: "neuro.seizures", eq: "Sí" } },
        { key: "neuro.acd1Other", scope: "h", label: "Anticonvulsivante 1: cuál", type: "text", core: true, showIf: { key: "neuro.acd1", eq: "Otro" } },
        { key: "neuro.acd2", scope: "h", label: "Anticonvulsivante 2", type: "select", core: false, optional: true, options: ANTICONVULSANTS,
          showIf: { key: "neuro.acd1", in: ANTICONVULSANTS } },
        { key: "neuro.acd2Other", scope: "h", label: "Anticonvulsivante 2: cuál", type: "text", core: true, showIf: { key: "neuro.acd2", eq: "Otro" } },
        { key: "neuro.acd3", scope: "h", label: "Anticonvulsivante 3", type: "select", core: false, optional: true, options: ANTICONVULSANTS,
          showIf: { key: "neuro.acd2", in: ANTICONVULSANTS } },
        { key: "neuro.acd3Other", scope: "h", label: "Anticonvulsivante 3: cuál", type: "text", core: true, showIf: { key: "neuro.acd3", eq: "Otro" } },
        { key: "neuro.acdFinal", scope: "h", label: "Anticonvulsivante que queda al corte / egreso", type: "checkgroup", core: true,
          options: ["Ninguno", ...ANTICONVULSANTS], exclusive: "Ninguno", showIf: { key: "neuro.seizures", eq: "Sí" } },
        { key: "neuro.therapeuticHypothermia", scope: "h", label: "Hipotermia terapéutica", type: "yesno", core: true, rowStart: true },
        { key: "neuro.hypoDuration", scope: "h", label: "Duración de la hipotermia", type: "select", core: true,
          options: ["Completa (72 h según protocolo)", "Interrumpida antes de las 72 h"], showIf: { key: "neuro.therapeuticHypothermia", eq: "Sí" } },
        { key: "neuro.hypoStopReason", scope: "h", label: "Motivo de la interrupción", type: "text", core: true,
          showIf: { key: "neuro.hypoDuration", eq: "Interrumpida antes de las 72 h" } },
        { key: "neuro.rewarming", scope: "h", label: "Recalentamiento", type: "select", core: true,
          options: ["Sin complicaciones", "Con convulsiones", "Con otras complicaciones"], showIf: { key: "neuro.therapeuticHypothermia", eq: "Sí" } },
        { key: "neuro.rewarmingDetail", scope: "h", label: "Detalle del recalentamiento", type: "text", core: false, optional: true,
          showIf: { key: "neuro.rewarming", in: ["Con convulsiones", "Con otras complicaciones"] } }
      ]
    },
    {
      id: "h-neuroimg", tab: "neuro", title: "Dilatación ventricular posthemorrágica",
      sub: "Se pregunta cuando hay al menos una ecografía, RMN o TAC (cronología de arriba)",
      fields: [
        { key: "neuro.hydrocephalus", scope: "h", label: "Dilatación ventricular posthemorrágica", formerLabel: "Hidrocefalia posthemorrágica", type: "yesno", core: true,
          showIf: { timeline: "neuroImaging", types: IMAGING_TYPES } },
        { key: "neuro.evacTaps", scope: "h", label: "Punciones evacuadoras", type: "yesno", core: true, showIf: { key: "neuro.hydrocephalus", eq: "Sí" } },
        { key: "neuro.evacTapsCount", scope: "h", label: "Cantidad de punciones evacuadoras", type: "number", core: true, min: 1, step: 1,
          showIf: { key: "neuro.evacTaps", eq: "Sí" } },
        { key: "neuro.hydroSurgery", scope: "h", label: "Tratamiento de la dilatación ventricular", formerLabel: "Tratamiento de la hidrocefalia", type: "checkgroup", core: true,
          options: PHVD_TREATMENTS, exclusive: "Sin dispositivo", showIf: { key: "neuro.hydrocephalus", eq: "Sí" } }
      ]
    },

    // ---------- Hematología ----------
    // Orden pedido por el servicio (10/12/2026): grupo y Coombs, transfusiones, hiperbilirrubinemia.
    // El grupo materno no se registra en otra sección: se carga acá una sola vez (D11).
    {
      id: "h-blood", tab: "hemato", title: "Grupo sanguíneo y Coombs",
      sub: "Grupo y factor del recién nacido y de la madre",
      fields: [
        { key: "rnBloodGroup", scope: "h", label: "Grupo y factor del RN", type: "select", core: true, options: BLOOD_GROUPS },
        { key: "motherBloodGroup", scope: "h", label: "Grupo y factor de la madre", type: "select", core: true, options: BLOOD_GROUPS },
        { key: "coombs", scope: "h", label: "Coombs directo", type: "select", core: true, options: ["Negativo", "Positivo", "No realizado"] }
      ]
    },
    {
      id: "h-transfusion", tab: "hemato", title: "Transfusiones",
      sub: "Con «Requirió transfusión» se registran los episodios abajo",
      fields: [
        { key: "transfusionNeeded", scope: "h", label: "Requirió transfusión", type: "yesno", core: true }
      ]
    },
    {
      id: "h-bili", tab: "hemato", title: "Hiperbilirrubinemia",
      sub: "Tratamientos de la hiperbilirrubinemia",
      fields: [
        { key: "hyperbili", scope: "h", label: "Hiperbilirrubinemia", type: "yesno", core: true },
        { key: "phototherapy", scope: "h", label: "Fototerapia", type: "yesno", core: true, showIf: { key: "hyperbili", eq: "Sí" } },
        { key: "phototherapyType", scope: "h", label: "Tipo de fototerapia", type: "select", core: true, options: ["Simple", "Intensiva"], showIf: { key: "phototherapy", eq: "Sí" } },
        { key: "exchangeTransfusion", scope: "h", label: "Exanguinotransfusión", type: "yesno", core: true, showIf: { key: "hyperbili", eq: "Sí" } },
        { key: "ivig", scope: "h", label: "Gammaglobulina EV", type: "yesno", core: true, showIf: { key: "hyperbili", eq: "Sí" } }
      ]
    },
    {
      id: "h-hemato", tab: "hemato", title: "Otras alteraciones",
      sub: "La hipoglucemia pasó a la pestaña Metabólico",
      fields: [
        { key: "thrombocytopenia", scope: "h", label: "Trombocitopenia significativa", type: "yesno", core: true }
      ]
    },

    // ---------- Accesos vasculares ----------
    {
      id: "h-access", tab: "accesos", title: "Accesos vasculares",
      sub: "Marcá los que tuvo; los períodos se registran en la cronología de catéteres",
      fields: [
        { key: "access.cvu", scope: "h", label: "Catéter venoso umbilical", type: "yesno", core: true },
        { key: "access.cau", scope: "h", label: "Catéter arterial umbilical", type: "yesno", core: true },
        { key: "access.picc", scope: "h", label: "Catéter Silastic / PICC", type: "yesno", core: true },
        { key: "access.cvc", scope: "h", label: "Otro catéter venoso central", type: "yesno", core: true }
      ]
    },

    // ---------- Procedimientos ----------
    {
      id: "h-proc", tab: "procedimientos", title: "Procedimientos relevantes",
      sub: "Las cirugías se registran en la tabla de abajo",
      fields: [
        { key: "surgeryDuring", scope: "h", label: "Cirugía durante la internación", type: "yesno", core: true },
        { key: "otherProcedures", scope: "h", label: "Otros procedimientos relevantes", type: "yesno", core: false },
        { key: "otherProceduresDetail", scope: "h", label: "Procedimientos realizados", type: "textarea", core: false,
          showIf: { key: "otherProcedures", eq: "Sí" }, placeholder: "Ej. Fotocoagulación láser, cierre de ileostomía" }
      ]
    }
  ];

  // Egreso (scope "d" → p.discharge). Si la condición es «Fallecido» se abre la rama de
  // fallecimiento y se ocultan los datos que solo aplican a un egreso vivo.
  const ALIVE = NOT_DECEASED;
  const DISCHARGE_SECTIONS = [
    {
      id: "d-egreso", title: "Datos de egreso",
      sub: "Fecha, condición y destino. Cierra la internación al firmar la epicrisis",
      fields: [
        { key: "date", scope: "d", label: "Fecha de egreso", type: "date", core: true },
        { key: "condition", scope: "d", label: "Condición al egreso", type: "select", core: true,
          options: ["Alta a domicilio", "Derivado a otra institución", "Pase a otro servicio (pediatría)", "Fallecido"] },
        { key: "destination", scope: "d", label: "Institución o servicio de destino", type: "text", core: true,
          showIf: { key: "condition", in: ["Derivado a otra institución", "Pase a otro servicio (pediatría)"] } },
        // docs/17 PED-67: el tablero separa los traslados por falta de lugar de los que piden otra complejidad.
        { key: "transferReason", scope: "d", label: "Motivo del traslado", type: "select", core: true, options: TRANSFER_REASONS,
          showIf: { key: "condition", eq: "Derivado a otra institución" } },
        { key: "healthStatus", scope: "d", label: "Estado al egreso", type: "select", core: true,
          options: ["Sano", "Con patología en seguimiento"], showIf: ALIVE }
      ]
    },
    {
      id: "d-vivo", title: "Condición al alta",
      sub: "Antropometría, alimentación y oxígeno al egreso",
      fields: [
        { key: "weightG", scope: "d", label: "Peso al egreso (g)", type: "number", core: true, showIf: ALIVE },
        { key: "lengthCm", scope: "d", label: "Talla al egreso (cm)", type: "number", core: true, step: 0.1, showIf: ALIVE },
        { key: "hcCm", scope: "d", label: "Perímetro cefálico al egreso (cm)", type: "number", core: true, step: 0.1, showIf: ALIVE },
        { key: "feeding", scope: "d", label: "Alimentación al alta", type: "select", core: true,
          options: [["Lactancia materna exclusiva", "Lactancia materna exclusiva (LME)"], "Alimentación mixta", "Fórmula", "Sonda / NPO"],
          showIf: ALIVE },
        { key: "homeO2", scope: "d", label: "Oxígeno domiciliario", type: "yesno", core: true, showIf: ALIVE },
        { key: "homeO2Flow", scope: "d", label: "Flujo de oxígeno al alta (L/min)", type: "number", core: false, step: 0.05,
          showIf: { key: "homeO2", eq: "Sí" } }
      ]
    },
    {
      id: "d-fallecido", title: "Detalle del fallecimiento",
      sub: "Reemplaza a la condición al alta",
      fields: [
        { key: "deathCause", scope: "d", label: "Causa básica de muerte (CIE-10)", type: "text", core: true,
          placeholder: "Ej. P07.0 · Peso extremadamente bajo al nacer", showIf: { key: "condition", eq: "Fallecido" } },
        { key: "deathImmediate", scope: "d", label: "Causa inmediata", type: "text", core: true, showIf: { key: "condition", eq: "Fallecido" } },
        { key: "deathPlace", scope: "d", label: "Lugar del fallecimiento", type: "select", core: true,
          options: ["Unidad de neonatología", "Sala de partos", "Quirófano", "Otro sector"], showIf: { key: "condition", eq: "Fallecido" } },
        { key: "autopsy", scope: "d", label: "Autopsia solicitada", type: "yesno", core: false, showIf: { key: "condition", eq: "Fallecido" } }
      ]
    },
    {
      id: "d-pesquisas", title: "Pesquisas y vacunas al alta",
      sub: "Cardiopatías, reflejo rojo y calendario nacional. La pesquisa endocrino-metabólica, las EOA y los AABR vienen de «Prematurez y screening»",
      fields: [
        { key: "screenOximetry", scope: "d", label: "Oximetría de pulso pre y posductal", type: "select", core: true,
          options: ["Normal", "Alterada · derivar a cardiología", "No realizada"], showIf: ALIVE },
        { key: "screenRedReflex", scope: "d", label: "Reflejo rojo", type: "select", core: true,
          options: ["Normal", "Alterado · derivar a oftalmología", "No realizado"], showIf: ALIVE },
        { key: "vacBcg", scope: "d", label: "Vacuna BCG", type: "select", core: true,
          options: ["Aplicada", "Diferida (peso < 2.000 g u otra causa)", "Pendiente"], showIf: ALIVE },
        { key: "vacHbv", scope: "d", label: "Vacuna Hepatitis B (primeras 12 h)", type: "select", core: true,
          options: ["Aplicada", "Pendiente"], showIf: ALIVE }
      ]
    },
    {
      id: "d-indicaciones", title: "Medicación e indicaciones al alta",
      sub: "Texto del equipo tratante",
      fields: [
        { key: "requiresMeds", scope: "d", label: "Requiere medicamentos al alta", type: "yesno", core: true, showIf: ALIVE },
        { key: "medications", scope: "d", label: "Medicación al alta", type: "textarea", core: true, showIf: { key: "requiresMeds", eq: "Sí" } },
        { key: "indications", scope: "d", label: "Indicaciones y controles", type: "textarea", core: true }
      ]
    }
  ];

  const ALL_FIELDS = [...ADMISSION_SECTIONS, ...HOSP_SECTIONS, ...DISCHARGE_SECTIONS]
    .flatMap((s) => s.fields.map((f) => Object.assign({ sectionId: s.id }, f)));
  const FIELD_BY_KEY = Object.fromEntries(ALL_FIELDS.map((f) => [f.key, f]));

  function container(p, f) {
    if (f.scope === "p") return p;
    if (f.scope === "h") return p.hosp;
    if (f.scope === "d") return p.discharge;
    return p.admission;
  }

  // Admite claves con punto («cardio.echo» → p.hosp.cardio.echo).
  function readField(p, f) {
    let obj = container(p, f);
    for (const k of f.key.split(".")) {
      if (obj === undefined || obj === null) return "";
      obj = obj[k];
    }
    if (Array.isArray(obj) && !obj.length) return "";
    return obj === undefined || obj === null ? "" : obj;
  }

  function writeField(p, f, v) {
    let obj = container(p, f);
    const parts = f.key.split(".");
    for (const k of parts.slice(0, -1)) {
      if (obj[k] === undefined || obj[k] === null) obj[k] = {};
      obj = obj[k];
    }
    obj[parts[parts.length - 1]] = v;
  }

  function conditionMet(p, f) {
    if (!f.showIf) return true;
    // «anyOf»: la rama se abre si se cumple cualquiera de las condiciones.
    if (f.showIf.anyOf) return f.showIf.anyOf.some((c) => conditionMet(p, { showIf: c }));
    // «timeline»: la pregunta existe si la cronología tiene al menos un registro (D20); con «types»,
    // al menos uno de esos tipos.
    if (f.showIf.timeline) return ((p.hosp || {})[f.showIf.timeline] || []).some((r) => !f.showIf.types || f.showIf.types.includes(r.type));
    const parent = FIELD_BY_KEY[f.showIf.key];
    if (parent && !conditionMet(p, parent)) return false;
    const v = parent ? readField(p, parent) : "";
    if (f.showIf.notEq !== undefined) return v !== f.showIf.notEq;
    if (f.showIf.has !== undefined) return Array.isArray(v) && v.includes(f.showIf.has);
    return f.showIf.in ? f.showIf.in.includes(v) : v === f.showIf.eq;
  }

  // Descarta los subcampos de ramas que quedaron cerradas. Devuelve lo descartado
  // (con su valor anterior) para registrarlo en auditoría.
  function discardClosedBranches(p) {
    const discarded = [];
    for (const f of ALL_FIELDS) {
      if (!f.showIf) continue;
      const v = readField(p, f);
      if (v !== "" && !conditionMet(p, f)) {
        discarded.push({ key: f.key, label: f.label, value: v });
        writeField(p, f, "");
      }
    }
    return discarded;
  }

  // Ingreso v4 (observaciones del médico, docs/09): lleva el vocabulario anterior al nuevo.
  // Idempotente; no inventa datos: lo que no tiene equivalente queda «Sin responder».
  function migrateAdmissionV4(p) {
    const a = p.admission || (p.admission = {});
    const legacy = ["hypertension", "diabetes", "rpo", "multiple", "chorio", "otherMaternal"].some((k) => a[k] !== undefined && a[k] !== "");
    if (!Array.isArray(a.obPath) || (!a.obPath.length && legacy)) {
      const path = [];
      const answeredNo = ["hypertension", "diabetes", "rpo", "multiple"].some((k) => a[k] === "No");
      if (a.hypertension && a.hypertension !== "No") path.push("SHIE"); else a.hypertension = "";
      if (a.diabetes === "Sí") path.push("Diabetes (gestacional o mellitus)");
      if (a.diabetesType === "Pre-gestacional tipo 1") a.diabetesType = "Mellitus tipo 1";
      if (a.diabetesType === "Pre-gestacional tipo 2") a.diabetesType = "Mellitus tipo 2";
      if (a.rpo === "Sí") path.push("RPO");
      if (a.chorio === "Sí" || a.chorio === "Sospecha clínica") { path.push("Infección ovular"); a.chorioClinical = "Sí"; }
      else if (a.chorio === "No") a.chorioClinical = "No";
      if (a.multiple === "Gemelar" || a.multiple === "Triple o más") {
        path.push("Embarazo múltiple");
        a.multipleCount = a.multiple === "Gemelar" ? 2 : 3;
        a.multiple = a.multiple === "Gemelar" ? "Gemelar" : "Triple";
      } else a.multiple = "";
      if (a.gbs === "Positivo") path.push("Portadora de estreptococo grupo B");
      if (a.maternalAbx === "Ampicilina >= 4 h" || a.maternalAbx === "Penicilina >= 4 h") path.push("Antibióticos maternos");
      if (a.otherMaternal) { path.push("Otros"); a.otherObPath = a.otherMaternal; }
      const order = OB_PATHOLOGIES;
      a.obPath = path.length ? path.sort((x, y) => order.indexOf(x) - order.indexOf(y)) : answeredNo ? ["Sin patología"] : [];
    }
    ["diabetes", "rpo", "chorio", "otherMaternal"].forEach((k) => delete a[k]);
    if (a.maternalAbx === "Ampicilina >= 4 h" || a.maternalAbx === "Penicilina >= 4 h") a.maternalAbx = "Específico EGB > 2 h";
    else if (a.maternalAbx === "Sin antibióticos / < 2 h" || a.maternalAbx === "No requerido") a.maternalAbx = "Sin ATB o < 2 h";
    // Exceso de base suelto → recuadro «Gases en sangre».
    if (a.baseExcess !== undefined) {
      if (a.baseExcess !== "" && a.baseExcess !== null) { a.bloodGas = "Sí"; a.gasBe = a.baseExcess; }
      delete a.baseExcess;
    }
    // Asfixia perinatal deja de ser variable de recepción: pasa a diagnóstico (CIE-10 P21).
    if (a.asphyxia !== undefined) {
      if (a.asphyxia === "Sí" && !(a.diagnoses || []).some((c) => /^P21/.test(c))) (a.diagnoses = a.diagnoses || []).push("P21.0");
      delete a.asphyxia;
    }
    // v5 (respuestas del médico, 01/12/2026)
    const HTN_MAP = { "HTA gestacional": "Hipertensión gestacional", "Preeclampsia": "Preeclampsia con criterios de gravedad",
      "Eclampsia / HELLP": "Eclampsia" };
    if (HTN_MAP[a.hypertension]) a.hypertension = HTN_MAP[a.hypertension];
    if (a.hypertension === "HTA crónica") {
      a.hypertension = "";
      a.obPath = a.obPath.filter((x) => x !== "SHIE").concat("HTA crónica");
      a.obPath.sort((x, y) => OB_PATHOLOGIES.indexOf(x) - OB_PATHOLOGIES.indexOf(y));
    }
    if (a.gasSample === "Arterial de cordón" || a.gasSample === "Venosa de cordón") a.gasSample = "Cordón";
    else if (a.gasSample === "Primer gas del RN") { a.gasSample = "Punción"; a.gasPuncture = a.gasPuncture || "Arterial"; }
    // La hipotermia terapéutica pasa a Hospitalización → Neurológico.
    if (a.therapeuticHypothermia !== undefined) {
      p.hosp = p.hosp || {};
      p.hosp.neuro = p.hosp.neuro || {};
      if (a.therapeuticHypothermia && p.hosp.neuro.therapeuticHypothermia === undefined) p.hosp.neuro.therapeuticHypothermia = a.therapeuticHypothermia;
      delete a.therapeuticHypothermia;
    }
    if (a.dxSnomed === undefined) a.dxSnomed = {};
    if (a.indicationProfile === undefined) a.indicationProfile = "";
    if (!Array.isArray(a.indicationAddons)) a.indicationAddons = [];
  }

  // Tratamiento de la dilatación ventricular (docs/13 PED-29): de una opción a varias. «Sin cirugía»
  // pasa a «Sin dispositivo»; un valor fuera de la lista se conserva tal cual. Idempotente. La foto de
  // un borrador anterior se lleva al mismo texto: un cambio de formato no lo deja desfasado.
  function migrateNeuroV3(p) {
    const n = p.hosp && p.hosp.neuro;
    const map = (v) => (v === "Sin cirugía" ? "Sin dispositivo" : v);
    if (n && typeof n.hydroSurgery === "string") n.hydroSurgery = n.hydroSurgery ? [map(n.hydroSurgery)] : [];
    const snap = p.epicrisisDraft && p.epicrisisDraft.snapshot;
    if (snap && snap["neuro.hydroSurgery"]) snap["neuro.hydroSurgery"] = map(snap["neuro.hydroSurgery"]);
  }

  // Respuestas que no son ni Sí ni No (se ofrecen aparte para no ensuciar el botón principal).
  const YESNO_OTHER = ["Desconocido", "No aplica", "No consignado"];

  global.NEOSALUD_SCHEMA = {
    YESNO_OTHER,
    OB_PATHOLOGIES,
    KAISER_ABX,
    ADMISSION_SECTIONS,
    HOSP_SECTIONS,
    DISCHARGE_SECTIONS,
    writeField,
    FIELD_BY_KEY,
    readField,
    conditionMet,
    discardClosedBranches,
    migrateAdmissionV4,
    migrateNeuroV3,
    IMAGING_TYPES
  };
})(window);
