"use client";

import { useState } from "react";
import type { FloorPlan } from "@/types/plan";
import ARControls from "@/components/ar/ARControls";

interface ARSceneProps {
  plan: FloorPlan | null;
  blueprintId: string;
}

export default function ARScene({ plan, blueprintId }: ARSceneProps) {
  const floorCount = plan?.floors ?? 1;
  const [visibleFloors, setVisibleFloors] = useState<boolean[]>(() =>
    Array.from({ length: floorCount }, () => true)
  );

  const handleToggleFloor = (floorIndex: number) => {
    setVisibleFloors((prev) =>
      prev.map((visible, idx) => (idx === floorIndex ? !visible : visible))
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-96 items-center justify-center rounded-lg border border-dashed border-neutral-400 bg-neutral-100 p-6 text-center">
        <div>
          <p className="font-medium">WebXR / three.js AR Scene Stub</p>
          <p className="mt-1 text-sm text-neutral-600">
            Blueprint ID: {blueprintId}
            {plan ? ` — ${plan.walls.length} walls, ${plan.floors} floor(s)` : " — No plan loaded"}
          </p>
        </div>
      </div>
      <ARControls
        floors={floorCount}
        visibleFloors={visibleFloors}
        onToggleFloor={handleToggleFloor}
      />
    </div>
  );
}
