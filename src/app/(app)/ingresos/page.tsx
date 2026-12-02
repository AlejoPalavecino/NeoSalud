import { UnderConstruction } from "@/components/ui/under-construction";
import { requirePagePermission } from "@/server/access";

export const metadata = { title: "Ingreso · NeoSalud" };

const TITLE = "Ingreso";
const DESC = "Ficha de ingreso condicional, calculadoras y borrador firmado.";
const STAGE = "Etapa 3";
const FEATURES = [
  "Ficha por secciones con ramas que se abren y cierran sin dejar datos huérfanos",
  "Fenton 2025 e Intergrowth-21st, Kaiser, CRIB II y Neocosur",
  "Diagnósticos con SNOMED CT y CIE-10",
  "Borrador de ingreso con aviso de desfasaje, firma y PDF",
];

export default async function Page() {
  await requirePagePermission("viewClinical");
  return <UnderConstruction title={TITLE} description={DESC} stage={STAGE} features={FEATURES} />;
}
