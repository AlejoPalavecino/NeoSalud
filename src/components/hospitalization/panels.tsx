"use client";

import type { ClinicalRecord } from "@/clinical-engine/record";
import type { TabPanel } from "@/clinical-engine/unit";
import type { MetaData } from "@/server/clinical/record";
import { SeriesPanel, type SeriesState } from "./series-panel";
import { TimelinePanel } from "./timeline-panel";

export type PanelContext = {
  code: string;
  asOf: string;
  canEdit: boolean;
  eventVersions: Record<string, number>;
  saveMeta: (patch: Partial<MetaData>) => Promise<unknown>;
  series: SeriesState;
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
  if (panel.id === "growth" || panel.id === "labs")
    return (
      <SeriesPanel which={panel.id} rec={rec} asOf={ctx.asOf} canEdit={ctx.canEdit} series={ctx.series} />
    );
  return <TimelinePanel kind={panel.id} rec={rec} {...ctx} />;
}
