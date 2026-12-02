import { PatientFrame, StepUnderConstruction } from "@/components/clinical/patient-frame";

export const metadata = { title: "Paciente · NeoSalud" };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <PatientFrame code={code} current="ingreso">
      <StepUnderConstruction step="ingreso" />
    </PatientFrame>
  );
}
