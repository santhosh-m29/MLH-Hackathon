import { readFile } from "node:fs/promises";
import path from "node:path";
import ARScene from "@/components/ar/ARScene";
import { validatePlan } from "@/lib/validatePlan";
import type { FloorPlan } from "@/types/plan";

interface ARPageProps {
  params: Promise<{ id: string }>;
}

async function loadSamplePlan(): Promise<FloorPlan | null> {
  try {
    const filePath = path.join(process.cwd(), "public", "sample_plan.json");
    const raw = await readFile(filePath, "utf-8");
    const parsed: unknown = JSON.parse(raw);
    const result = validatePlan(parsed);
    return result.valid ? (result.plan ?? null) : null;
  } catch {
    return null;
  }
}

export default async function ARPage({ params }: ARPageProps) {
  const { id } = await params;
  const plan = id === "sample" ? await loadSamplePlan() : null;

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <h1 className="text-2xl font-bold">AR Viewer</h1>
      <ARScene blueprintId={id} plan={plan} />
    </main>
  );
}
