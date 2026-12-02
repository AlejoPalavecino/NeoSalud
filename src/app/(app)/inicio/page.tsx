import { UnderConstruction } from "@/components/ui/under-construction";
import { redirect } from "next/navigation";
import { can } from "@/server/access";
import { requireUser } from "@/server/auth";

export const metadata = { title: "Inicio · NeoSalud" };

const TITLE = "Inicio";
const DESC = "Tablero de la unidad: quién está internado, qué falta firmar y qué hay que completar.";
const STAGE = "Etapa 2";
const FEATURES = [
  "KPIs: en la unidad, ingresos incompletos, epicrisis pendientes de validación, estadía promedio",
  "Ocupación por sector (UCIN, Intermedios, Pre-alta, Aislamiento)",
  "Alertas accionables: ingresos sin firmar, borradores desfasados, cronologías incompletas",
  "Padrón de pacientes con filtros y alta rápida (ID NEO-AAAA-NNNNNN)",
];

export default async function Page({ searchParams }: { searchParams: Promise<{ dispositivo?: string }> }) {
  const s = await requireUser();
  // Administración TI no ve datos clínicos: su inicio es Administración.
  if (!can(s.user.role, "viewClinical")) redirect("/administracion");
  const { dispositivo } = await searchParams;
  return (
    <>
      {dispositivo === "nuevo" && (
        <p className="alert alert-info mb-5" role="status">
          Ingresaste desde un dispositivo nuevo. Si no fuiste vos, cambiá la contraseña desde «Mi cuenta» y
          avisá a jefatura.
        </p>
      )}
      <UnderConstruction title={TITLE} description={DESC} stage={STAGE} features={FEATURES} />
    </>
  );
}
