import { UnderConstruction } from "@/components/ui/under-construction";
import { requirePagePermission } from "@/server/access";

export const metadata = { title: "Estadísticas · NeoSalud" };

const TITLE = "Estadísticas";
const DESC = "Indicadores con denominador explícito: dato, no aplica y sin dato.";
const STAGE = "Etapa 6";
const FEATURES = [
  "Filtros por período, sector, EG y peso al nacer",
  "Morbilidad mayor, mortalidad y densidades por 1.000 días-dispositivo",
  "Cohorte descargable",
];

export default async function Page() {
  await requirePagePermission("viewStats");
  return <UnderConstruction title={TITLE} description={DESC} stage={STAGE} features={FEATURES} />;
}
