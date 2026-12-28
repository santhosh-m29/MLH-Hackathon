import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import ARScene from "@/components/ar/ARScene";
import { createClient } from "@/lib/supabase/server";
import { validatePlan } from "@/lib/validatePlan";
import type { Plan } from "@/types/plan";

interface ARPageProps {
  params: Promise<{ id: string }>;
}

interface LoadedPlan {
  plan: Plan | null;
  name?: string;
  error?: string;
  requiresAuth?: boolean;
}

async function loadPublicPlan(filename: string, label: string): Promise<LoadedPlan> {
  try {
    const filePath = path.join(process.cwd(), "public", filename);
    const raw = await readFile(filePath, "utf-8");
    const parsed: unknown = JSON.parse(raw);
    const result = validatePlan(parsed);
    if (!result.valid || !result.plan) {
      return {
        plan: null,
        error: `${filename} failed validation: ${result.errors.join(" ")}`,
      };
    }
    return { plan: result.plan, name: label };
  } catch {
    return {
      plan: null,
      error:
        filename === "test_plan.json"
          ? "public/test_plan.json not found. Run scripts/test-extract.ts <image> first."
          : `Could not read public/${filename}.`,
    };
  }
}

async function loadSupabasePlan(id: string): Promise<LoadedPlan> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      plan: null,
      requiresAuth: true,
      error: "Sign in to view saved blueprints in AR.",
    };
  }

  const { data, error } = await supabase
    .from("blueprints")
    .select("id, name, plan_json")
    .eq("id", id)
    .single();

  if (error || !data) {
    return {
      plan: null,
      error: "Blueprint not found or you do not have access to it.",
    };
  }

  const result = validatePlan(data.plan_json);
  if (!result.valid || !result.plan) {
    return {
      plan: null,
      error: `Saved plan is invalid: ${result.errors.join(" ")}`,
    };
  }

  return {
    plan: result.plan,
    name: typeof data.name === "string" && data.name.trim() ? data.name : id,
  };
}

export default async function ARPage({ params }: ARPageProps) {
  const { id } = await params;

  let loaded: LoadedPlan;
<<<<<<< Updated upstream
  if (id === "sample" || id === "demo-sample-plan" || id.startsWith("demo-")) {
    loaded = await loadPublicPlan("sample_plan.json", "Sample Plan");
=======
  if (id === "sample") {
    loaded = await loadPublicPlan("sample_plan.json", "Sample Plan (6 m × 4 m)");
>>>>>>> Stashed changes
  } else if (id === "test") {
    loaded = await loadPublicPlan("test_plan.json", "Extracted Test Plan");
  } else {
    loaded = await loadSupabasePlan(id);
  }

  if (!loaded.plan) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0B1420] p-6 font-sans text-sm text-[#EAF2FB]">
        <div className="max-w-md rounded-2xl border border-[#EAF2FB]/15 bg-[#132033] p-6 text-center">
          <h1 className="text-lg font-semibold">
            {loaded.requiresAuth ? "Sign in required" : "Unable to load plan"}
          </h1>
          <p className="mt-2 text-sm text-[#EAF2FB]/75">{loaded.error}</p>
          <div className="mt-5 flex justify-center gap-3">
            {loaded.requiresAuth ? (
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center rounded-full bg-[#EF9F27] px-5 text-sm font-semibold text-[#0B1420]"
              >
                Go to sign in
              </Link>
            ) : (
              <Link
                href="/ar/sample"
                className="inline-flex min-h-[44px] items-center rounded-full bg-[#EF9F27] px-5 text-sm font-semibold text-[#0B1420]"
              >
                Open sample plan
              </Link>
            )}
            <Link
              href="/dashboard"
              className="inline-flex min-h-[44px] items-center rounded-full border border-[#EAF2FB]/20 px-5 text-sm font-medium text-[#EAF2FB]"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const hasGeminiBrandIcon = existsSync(
    path.join(process.cwd(), "public", "brand", "gemini.svg")
  );

  return (
    <ARScene
      blueprintId={id}
      blueprintName={loaded.name}
      plan={loaded.plan}
      hasGeminiBrandIcon={hasGeminiBrandIcon}
    />
  );
}
