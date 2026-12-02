import { UnderConstruction } from "@/components/ui/under-construction";
import { requirePagePermission } from "@/server/access";

export const metadata = { title: "Configuración · NeoSalud" };

const TITLE = "Configuración";
const DESC = "Parámetros del servicio que usan las calculadoras y los documentos.";
const STAGE = "Etapas 2 y 3";
const FEATURES = [
  "Datos de la institución y logo para los PDF",
  "Sectores y camas",
  "Incidencia local de sepsis precoz (Kaiser)",
  "Catálogos: financiadores, diagnósticos, gérmenes, antibióticos",
  "Plantillas de indicaciones",
];

export default async function Page() {
  await requirePagePermission("viewConfig");
  return <UnderConstruction title={TITLE} description={DESC} stage={STAGE} features={FEATURES} />;
}
