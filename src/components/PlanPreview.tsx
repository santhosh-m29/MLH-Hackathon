"use client";

import type { FloorPlan } from "@/types/plan";

interface PlanPreviewProps {
  plan?: FloorPlan | null;
}

export default function PlanPreview({ plan }: PlanPreviewProps) {
  return (
    <section className="rounded-lg border border-neutral-300 p-4">
      <h2 className="text-lg font-semibold">2D Plan Preview</h2>
      <p className="mt-1 text-sm text-neutral-600">
        {plan
          ? `Stub: ${plan.walls.length} wall(s), ${plan.floors} floor(s), ${plan.floorHeight} m height.`
          : "Stub: No plan selected."}
      </p>
    </section>
  );
}
