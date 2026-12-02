"use client";

import type { ClinicalRecord } from "@/clinical-engine/record";
import type { TabPanel } from "@/clinical-engine/unit";
import type { MetaData } from "@/server/clinical/record";
import { TimelinePanel } from "./timeline-panel";

export type PanelContext = {
  code: string;
  asOf: string;
  canEdit: boolean;
  eventVersions: Record<string, number>;
  saveMeta: (patch: Partial<MetaData>) => Promise<unknown>;
};

// Cronología o tabla seriada de una pestaña.
export function HospitalizationPanel({
  panel,
  rec,
  ctx,
}: {
  panel: TabPanel;
  rec: ClinicalRecord;
  ctx: PanelContext;
}) {
  if (panel.id === "growth" || panel.id === "labs") {
    const title =
      panel.id === "growth" ? "Evaluación nutricional seriada" : "Exámenes quincenales del prematuro";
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
  return <TimelinePanel kind={panel.id} rec={rec} {...ctx} />;
}
