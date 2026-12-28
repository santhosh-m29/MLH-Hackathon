"use client";

import { useEffect, useState } from "react";
import BlueprintList from "@/components/BlueprintList";
import PlanPreview from "@/components/PlanPreview";
import UploadForm from "@/components/UploadForm";
import type { BlueprintRecord, FloorPlan } from "@/types/plan";

export default function DashboardClient() {
  const [blueprints, setBlueprints] = useState<BlueprintRecord[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<FloorPlan | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedTitle, setSelectedTitle] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [requiresAuth, setRequiresAuth] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadBlueprints() {
      setIsLoading(true);
      setListError(null);
      try {
        const response = await fetch("/api/blueprints", { cache: "no-store" });
        if (!active) return;

        if (response.status === 401) {
          setRequiresAuth(true);
          setBlueprints([]);
          return;
        }

        const payload = (await response.json()) as {
          blueprints?: BlueprintRecord[];
          error?: string;
        };

        if (!response.ok) {
          setListError(payload.error ?? "Could not load saved blueprints.");
          return;
        }

        setRequiresAuth(false);
        setBlueprints(payload.blueprints ?? []);
      } catch {
        if (active) {
          setListError("Network error while loading saved blueprints.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadBlueprints();
    return () => {
      active = false;
    };
  }, []);

  function handleUploaded(blueprint: BlueprintRecord) {
    setRequiresAuth(false);
    setBlueprints((prev) => [
      blueprint,
      ...prev.filter((item) => item.id !== blueprint.id),
    ]);
    setSelectedPlan(blueprint.plan_json);
    setSelectedId(blueprint.id);
    setSelectedTitle(blueprint.name);
  }

  function handleLoadSample(plan: FloorPlan) {
    setSelectedPlan(plan);
    setSelectedId("sample");
    setSelectedTitle("Sample plan");
  }

  function handleSelectBlueprint(blueprint: BlueprintRecord) {
    setSelectedPlan(blueprint.plan_json);
    setSelectedId(blueprint.id);
    setSelectedTitle(blueprint.name);
  }

  return (
    <>
      <UploadForm
        onUploaded={handleUploaded}
        onLoadSample={handleLoadSample}
      />
      <PlanPreview
        plan={selectedPlan}
        blueprintId={selectedId}
        title={selectedTitle}
      />
      <BlueprintList
        blueprints={blueprints}
        selectedId={selectedId}
        isLoading={isLoading}
        error={listError}
        requiresAuth={requiresAuth}
        onSelect={handleSelectBlueprint}
      />
    </>
  );
}
