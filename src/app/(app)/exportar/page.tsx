import { UnderConstruction } from "@/components/ui/under-construction";
import { requirePagePermission } from "@/server/access";

export const metadata = { title: "Exportar · NeoSalud" };

const TITLE = "Exportar";
const DESC = "Base del servicio para estadística e investigación.";
const STAGE = "Etapa 6";
const FEATURES = [
  "Excel maestro con diccionario y deuda de registro",
  "CSV pseudonimizado y JSON",
  "Diccionario de datos versionado",
  "Cada descarga queda en auditoría",
];

export default async function Page() {
  await requirePagePermission("exportPseudonymized");
  return <UnderConstruction title={TITLE} description={DESC} stage={STAGE} features={FEATURES} />;
}
