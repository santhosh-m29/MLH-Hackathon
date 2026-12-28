"use client";

import type { BlueprintRecord } from "@/types/plan";

interface BlueprintListProps {
  blueprints?: BlueprintRecord[];
}

export default function BlueprintList({ blueprints = [] }: BlueprintListProps) {
  return (
    <section className="rounded-lg border border-neutral-300 p-4">
      <h2 className="text-lg font-semibold">Saved Blueprints</h2>
      <p className="mt-1 text-sm text-neutral-600">
        Stub: {blueprints.length} blueprint(s) loaded.
      </p>
    </section>
  );
}
