import { LEVEL_PROTOCOL_SUMMARY } from "@/reference-data/level-protocol";

// El nivel de cuidados lo elige el médico según el protocolo del servicio; la app no sugiere ninguno
// (ADR-001). «Ver protocolo» despliega en el lugar la síntesis de niveles (no se pierde lo cargado en
// el formulario) y, si en Configuración se cargó el enlace, ofrece abrir el documento completo.
export function LevelProtocolHint({ url, inline }: { url?: string | null; inline?: boolean }) {
  return inline ? (
    <>según el protocolo de categorización del servicio.</>
  ) : (
    // Un solo hijo para la franja de ayuda: en la grilla del formulario (subgrid de 3 filas) un 4.º hijo
    // caía encima del texto de ayuda.
    <div className="level-hint">
      <span className="field-hint">Según el protocolo de categorización del servicio.</span>
      <LevelProtocolDetails url={url} />
    </div>
  );
}

export function LevelProtocolDetails({ url }: { url?: string | null }) {
  const link = url && /^https?:\/\//i.test(url);
  return (
    <details className="protocol-summary">
      <summary>Ver protocolo</summary>
      <p className="field-hint">
        Síntesis operativa de niveles del protocolo del servicio (borrador v0.2). Orienta; el nivel lo decide
        el médico y, si cumple un criterio de un nivel mayor, prevalece ese.
      </p>
      {/* Fichas apiladas en lugar de tabla: se leen sin desplazamiento horizontal en media columna. */}
      <ul className="protocol-levels">
        {LEVEL_PROTOCOL_SUMMARY.map(([level, condition, resources, destination]) => (
          <li key={level}>
            <strong>{level}</strong>
            <dl>
              <dt>Condición predominante</dt>
              <dd>{condition}</dd>
              <dt>Recursos característicos</dt>
              <dd>{resources}</dd>
              <dt>Destino habitual</dt>
              <dd>{destination}</dd>
            </dl>
          </li>
        ))}
      </ul>
      {link && (
        <p className="field-hint">
          <a href={url} target="_blank" rel="noopener noreferrer">
            Abrir el protocolo completo
          </a>
        </p>
      )}
    </details>
  );
}
