import { levelMoveKind, type CareLevel, type LevelStep } from "@/clinical-engine/care-levels";
import { fmtDate } from "@/clinical-engine/format";

// Recorrido por niveles de cuidado con escalada o descenso (maqueta levelTrailHtml).
export function LevelTrail({
  history,
  levels,
}: {
  history: readonly LevelStep[];
  levels: readonly CareLevel[];
}) {
  if (!history.length) return <p className="field-hint">Sin recorrido registrado.</p>;
  const name = (id: string) => levels.find((l) => l.id === id)?.name ?? id;
  return (
    <ol className="level-trail" aria-label="Recorrido por niveles de cuidado">
      {history.map((h, i) => {
        const kind = levelMoveKind(h.from, h.level, levels);
        return (
          <li key={i} className={`level-step level-${kind.toLowerCase()}`}>
            <span className="level-step-date mono">{fmtDate(h.date)}</span>
            <span>
              <strong>{name(h.level)}</strong> <span className="level-kind">{kind}</span>
              {h.reason && h.reason !== "Ingreso" && <span className="todo-text">{h.reason}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
