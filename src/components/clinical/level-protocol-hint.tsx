// El nivel de cuidados lo elige el médico según el protocolo del servicio; la app no sugiere ninguno
// (ADR-001). Si en Configuración se cargó el enlace al protocolo, aparece «Ver protocolo».
export function LevelProtocolHint({ url, inline }: { url?: string | null; inline?: boolean }) {
  const link = url && /^https?:\/\//i.test(url) && (
    <>
      {" "}
      <a href={url} target="_blank" rel="noopener noreferrer">
        Ver protocolo
      </a>
    </>
  );
  return inline ? (
    <>según el protocolo de categorización del servicio.{link}</>
  ) : (
    <span className="field-hint">Según el protocolo de categorización del servicio.{link}</span>
  );
}
