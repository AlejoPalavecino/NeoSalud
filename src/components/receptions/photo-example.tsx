/** Planilla de recepción de EJEMPLO (ficticia), como en la maqueta (receptionPhotoSvg). */
export function ReceptionPhotoExample() {
  const lines: [string, string][] = [
    ["Fecha / hora", "21/11/2026   03:40"],
    ["Madre", "Valeria Quiroga"],
    ["DNI madre", "38.204.117"],
    ["Sexo", "Masc."],
    ["EG (sem+días)", "33+4"],
    ["Peso (g)", "1.980"],
    ["Tipo de parto", "Cesárea urgencia"],
    ["Líquido amniótico", "Claro"],
    ["Apgar 1 / 5", "6 / 8"],
    ["Reanimación", "Sí · VPPI + CPAP, FiO₂ 40 %"],
    ["Destino", "Neo · UTI 1"],
    ["Recibió", "Dra. Torres"],
  ];
  return (
    <svg
      className="rec-photo"
      viewBox="0 0 480 560"
      role="img"
      aria-label="Foto de ejemplo de una planilla de recepción completada a mano (ficticia)"
    >
      <rect x="6" y="6" width="468" height="548" rx="6" className="ph-bg" transform="rotate(-0.8 240 280)" />
      <text x="24" y="44" className="ph-t">
        PLANILLA DE RECEPCIÓN DEL RECIÉN NACIDO
      </text>
      <text x="24" y="64" className="ph-l">
        Servicio de Neonatología · EJEMPLO FICTICIO
      </text>
      {lines.map(([label, value], i) => {
        const y = 104 + i * 36;
        return (
          <g key={label}>
            <text x="24" y={y} className="ph-l">
              {label}
            </text>
            <line x1="190" y1={y + 4} x2="460" y2={y + 4} className="ph-r" />
            <text x="196" y={y} className="ph-h">
              {value}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
