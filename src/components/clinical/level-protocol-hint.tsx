import { LEVEL_PROTOCOL_SUMMARY } from "@/reference-data/level-protocol";

// El nivel de cuidados lo elige el médico según el protocolo del servicio; la app no sugiere ninguno
// (ADR-001). «Ver protocolo» despliega en el lugar la síntesis de niveles (no se pierde lo cargado en
// el formulario) y, si en Configuración se cargó el enlace, ofrece abrir el documento completo.
export function LevelProtocolHint({ url, inline }: { url?: string | null; inline?: boolean }) {
  return inline ? (
    <>según el protocolo de categorización del servicio.</>
  ) : (
    <>
      <span className="field-hint">Según el protocolo de categorización del servicio.</span>
      <LevelProtocolDetails url={url} />
    </>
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
      <table className="protocol-table">
        <thead>
          <tr>
            <th scope="col">Nivel</th>
            <th scope="col">Condición predominante</th>
            <th scope="col">Recursos característicos</th>
            <th scope="col">Destino habitual</th>
          </tr>
        </thead>
        <tbody>
          {LEVEL_PROTOCOL_SUMMARY.map(([level, condition, resources, destination]) => (
            <tr key={level}>
              <th scope="row">{level}</th>
              <td>{condition}</td>
              <td>{resources}</td>
              <td>{destination}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
