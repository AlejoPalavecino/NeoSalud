import { UnderConstruction } from "@/components/ui/under-construction";
import { requirePagePermission } from "@/server/access";

export const metadata = { title: "Administración · NeoSalud" };

const TITLE = "Administración";
const DESC = "Usuarios, roles y auditoría.";
const STAGE = "Etapa 2";
const FEATURES = [
  "Alta, baja y cambio de rol de usuarios",
  "Reinicio de contraseña y de verificación en dos pasos",
  "Bitácora de auditoría filtrable",
];

export default async function Page() {
  await requirePagePermission("manageUsers");
  return <UnderConstruction title={TITLE} description={DESC} stage={STAGE} features={FEATURES} />;
}
