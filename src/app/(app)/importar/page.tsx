import { UnderConstruction } from "@/components/ui/under-construction";
import { requirePagePermission } from "@/server/access";

export const metadata = { title: "Importar datos · NeoSalud" };

const TITLE = "Importar datos";
const DESC = "Carga de planillas Excel con revisión humana antes de guardar.";
const STAGE = "Etapa 6";
const FEATURES = [
  "Plantilla oficial .xlsx descargable",
  "Validación previa y barrera de 3 identificadores (HC + sexo + fecha de nacimiento)",
  "Bandeja de revisión: archivo contra valor actual, aceptar o rechazar por fila",
];

export default async function Page() {
  await requirePagePermission("importFiles");
  return <UnderConstruction title={TITLE} description={DESC} stage={STAGE} features={FEATURES} />;
}
