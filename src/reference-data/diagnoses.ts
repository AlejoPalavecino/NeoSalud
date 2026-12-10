// Diagnósticos neonatales con CIE-10 y su equivalente SNOMED CT (maqueta/data.js CIE10_CATALOG).
// Códigos SNOMED CT verificados el 28/11/2026 contra la International Edition 2026-07-01.
// snomed: null → sin concepto equivalente 1:1; se asigna a mano al cargar el diagnóstico.
// Producción: edición en español / extensión argentina y mapa oficial CIE-10 ↔ SNOMED CT (docs/09 §8).

export type DiagnosisEntry = { code: string; label: string; snomed: string | null; snomedTerm?: string };

export const DIAGNOSES: readonly DiagnosisEntry[] = [
  {
    code: "P07.0",
    label: "Peso extremadamente bajo al nacer (< 1000 g)",
    snomed: "276612004",
    snomedTerm: "Extremely low birth weight infant",
  },
  {
    code: "P07.1",
    label: "Otro peso bajo al nacer (1000–2499 g)",
    snomed: "276610007",
    snomedTerm: "Low birth weight infant",
  },
  {
    code: "P07.2",
    label: "Inmaturidad extrema (< 28 semanas)",
    snomed: "1371410005",
    snomedTerm: "Extremely preterm infant less than 28 completed weeks gestation",
  },
  {
    code: "P07.3",
    label: "Otros recién nacidos pretérmino (28–36+6 semanas)",
    snomed: "1371409000",
    snomedTerm: "Preterm infant less than 37 completed weeks gestation",
  },
  {
    code: "P05.1",
    label: "Pequeño para la edad gestacional (PEG)",
    snomed: "199612005",
    snomedTerm: "Small-for-dates baby",
  },
  {
    code: "P08.1",
    label: "Grande para la edad gestacional (GEG)",
    snomed: "7293009",
    snomedTerm: "Heavy-for-dates at birth regardless of gestation period",
  },
  {
    code: "P22.0",
    label: "Síndrome de dificultad respiratoria del recién nacido (SDR)",
    snomed: "46775006",
    snomedTerm: "Neonatal respiratory distress syndrome",
  },
  {
    code: "P22.1",
    label: "Taquipnea transitoria del recién nacido",
    snomed: "7550008",
    snomedTerm: "Neonatal transitory tachypnea",
  },
  {
    code: "P24.0",
    label: "Aspiración neonatal de meconio",
    snomed: "206292002",
    snomedTerm: "Meconium aspiration syndrome",
  },
  {
    code: "P25.1",
    label: "Neumotórax originado en el período perinatal",
    snomed: "49756002",
    snomedTerm: "Perinatal pneumothorax",
  },
  {
    code: "P27.1",
    label: "Displasia broncopulmonar (DBP) originada en el período perinatal",
    snomed: "67569000",
    snomedTerm: "Bronchopulmonary dysplasia of newborn",
  },
  {
    code: "P28.4",
    label: "Otras apneas del recién nacido",
    snomed: "13094009",
    snomedTerm: "Neonatal apnea",
  },
  {
    code: "P29.3",
    label: "Persistencia de la circulación fetal / hipertensión pulmonar",
    snomed: "233815004",
    snomedTerm: "Persistent neonatal pulmonary hypertension",
  },
  {
    code: "Q25.0",
    label: "Conducto arterioso permeable (DAP)",
    snomed: "83330001",
    snomedTerm: "Patent ductus arteriosus",
  },
  {
    code: "Q21.1",
    label: "Defecto del tabique auricular (CIA)",
    snomed: "70142008",
    snomedTerm: "Atrial septal defect",
  },
  {
    code: "P36.0",
    label: "Sepsis del recién nacido debida a estreptococo del grupo B",
    snomed: null,
    snomedTerm: "",
  },
  {
    code: "P36.2",
    label: "Sepsis del recién nacido debida a Staphylococcus aureus",
    snomed: "206378006",
    snomedTerm: "Neonatal sepsis caused by Staphylococcus aureus",
  },
  {
    code: "P36.4",
    label: "Sepsis del recién nacido debida a Escherichia coli",
    snomed: "206379003",
    snomedTerm: "Neonatal sepsis caused by Escherichia coli",
  },
  {
    code: "P36.8",
    label: "Otras sepsis bacterianas del recién nacido (IAAS / tardía)",
    snomed: "276669000",
    snomedTerm: "Bacterial sepsis of newborn",
  },
  {
    code: "P36.9",
    label: "Sepsis bacteriana del recién nacido, sospecha / no especificada",
    snomed: "206376005",
    snomedTerm: "Neonatal sepsis",
  },
  {
    code: "P39.9",
    label: "Infección propia del período perinatal (sospecha de sepsis precoz)",
    snomed: null,
    snomedTerm: "",
  },
  {
    code: "P52.1",
    label: "Hemorragia intraventricular (no traumática) grado II",
    snomed: "1287063005",
    snomedTerm: "Non-traumatic intraventricular hemorrhage grade 2 during neonatal period",
  },
  {
    code: "P52.2",
    label: "Hemorragia intraventricular (no traumática) grado III–IV",
    snomed: null,
    snomedTerm: "",
  },
  {
    code: "P91.2",
    label: "Leucomalacia cerebral neonatal (LMPV)",
    snomed: "230769007",
    snomedTerm: "Periventricular leukomalacia",
  },
  {
    code: "G91.1",
    label: "Hidrocefalia post-hemorrágica del prematuro",
    snomed: "359634001",
    snomedTerm: "Infantile posthemorrhagic hydrocephalus",
  },
  {
    code: "P77",
    label: "Enterocolitis necrotizante (NEC) del recién nacido",
    snomed: "2707005",
    snomedTerm: "Fetal and/or neonatal necrotizing enterocolitis",
  },
  {
    code: "H35.1",
    label: "Retinopatía del prematuro (ROP)",
    snomed: "415297005",
    snomedTerm: "Retinopathy of prematurity",
  },
  {
    code: "P59.9",
    label: "Ictericia neonatal / hiperbilirrubinemia",
    snomed: "387712008",
    snomedTerm: "Neonatal jaundice",
  },
  {
    code: "P70.4",
    label: "Otras hipoglucemias neonatales",
    snomed: "52767006",
    snomedTerm: "Neonatal hypoglycemia",
  },
  {
    code: "P70.0",
    label: "Síndrome del hijo de madre con diabetes gestacional",
    snomed: "762291006",
    snomedTerm: "Syndrome of infant of mother with gestational diabetes",
  },
  {
    code: "P70.1",
    label: "Síndrome del hijo de madre diabética",
    snomed: "21584002",
    snomedTerm: "Syndrome of infant of diabetic mother",
  },
  {
    code: "P61.0",
    label: "Trombocitopenia neonatal transitoria",
    snomed: "23205009",
    snomedTerm: "Transient neonatal thrombocytopenia",
  },
  {
    code: "P61.1",
    label: "Policitemia neonatal",
    snomed: "32984002",
    snomedTerm: "Neonatal polycythemia",
  },
  {
    code: "P80.9",
    label: "Hipotermia del recién nacido, no especificada",
    snomed: "13629008",
    snomedTerm: "Hypothermia of newborn",
  },
  {
    code: "P21.0",
    label: "Asfixia del nacimiento, severa",
    snomed: "57284007",
    snomedTerm: "Severe birth asphyxia",
  },
  {
    code: "P21.1",
    label: "Asfixia del nacimiento, leve y moderada",
    snomed: "77362009",
    snomedTerm: "Mild to moderate birth asphyxia",
  },
  {
    code: "P21.9",
    label: "Asfixia del nacimiento, no especificada",
    snomed: "413654009",
    snomedTerm: "Birth asphyxia",
  },
  {
    code: "P91.6",
    label: "Encefalopatía hipóxico-isquémica del recién nacido",
    snomed: "1144223007",
    snomedTerm: "Neonatal hypoxic ischemic encephalopathy",
  },
  {
    code: "A50.9",
    label: "Sífilis congénita, sin otra especificación",
    snomed: "35742006",
    snomedTerm: "Congenital syphilis",
  },
];

const foldText = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Entrada del catálogo que corresponde a lo escrito: la descripción exacta, «código · descripción» o
 * el código (sin distinguir mayúsculas, tildes ni espacios). Sin coincidencia es texto libre, sin código.
 */
export function catalogMatch(text: string | null | undefined): DiagnosisEntry | null {
  const t = foldText(String(text ?? ""));
  if (!t) return null;
  return (
    DIAGNOSES.find(
      (d) => foldText(d.label) === t || foldText(`${d.code} · ${d.label}`) === t || foldText(d.code) === t,
    ) ?? null
  );
}
