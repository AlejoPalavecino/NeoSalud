// Sección todavía no construida en el producto: dice qué va a tener y en qué etapa (docs/10 §8).
export function UnderConstruction({
  title,
  description,
  stage,
  features,
}: {
  title: string;
  description: string;
  stage: string;
  features: string[];
}) {
  return (
    <section>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="page-title">{title}</h1>
        <span className="badge">En construcción · {stage}</span>
      </div>
      <p className="page-desc">{description}</p>
      <div className="panel mt-6 p-6">
        <h2 className="text-lg font-semibold">Qué va a tener (igual que la maqueta)</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-md">
          {features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
