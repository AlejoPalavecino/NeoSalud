import { UnderConstruction } from "@/components/ui/under-construction";
import { requirePagePermission } from "@/server/access";

export const metadata = { title: "Hospitalización y epicrisis · NeoSalud" };

const TITLE = "Hospitalización y epicrisis";
const DESC = "Cronologías por sistema, resúmenes calculados, egreso y epicrisis.";
const STAGE = "Etapas 4 y 5";
const FEATURES = [
  "Cronologías: respiratoria, nutricional, IAAS, catéteres, transfusiones, ROP y cirugías",
  "Cobertura de cada cronología (incompleta / completa al corte)",
  "Resúmenes calculados: días de soporte, DBP, días-catéter, peor ROP",
  "Egreso, epicrisis generada, firma, enmiendas y PDF",
];

export default async function Page() {
  await requirePagePermission("viewClinical");
  return <UnderConstruction title={TITLE} description={DESC} stage={STAGE} features={FEATURES} />;
}
