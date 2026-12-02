"use client";

import type { ClinicalRecord } from "@/clinical-engine/record";
import type { TabPanel } from "@/clinical-engine/unit";
import { TIMELINES } from "@/clinical-schema/timelines";

// Cronología o tabla seriada de una pestaña.
export function HospitalizationPanel({ panel, rec }: { panel: TabPanel; rec: ClinicalRecord }) {
  if (panel.id === "growth" || panel.id === "labs") {
    const title = panel.id === "growth" ? "Evaluación nutricional" : "Exámenes quincenales del prematuro";
    return (
      <section className="panel" data-panel={panel.id}>
        <div className="panel-head">
          <div>
            <h2 className="panel-title">{title}</h2>
          </div>
        </div>
      </section>
    );
  }
  const t = TIMELINES[panel.id];
  return (
    <section className="panel" data-panel={panel.id}>
      <div className="panel-head">
        <div>
          <h2 className="panel-title">{t.title}</h2>
          <p className="panel-sub">
            {rec.timelines[panel.id].length} registro(s) · {t.sub}
          </p>
        </div>
      </div>
    </section>
  );
}
