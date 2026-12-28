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
    .select("id, name, plan")
    .eq("id", id)
    .single();

  if (error || !data) {
    return {
      plan: null,
      error: "Blueprint not found or you do not have access to it.",
    };
  }

  const result = validatePlan(data.plan);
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
  if (id === "sample") {
    loaded = await loadPublicPlan("sample_plan.json", "Sample Plan (6 m × 4 m)");
  } else if (id === "test") {
    loaded = await loadPublicPlan("test_plan.json", "Extracted Test Plan");
  } else {
    loaded = await loadSupabasePlan(id);
  }

  if (!loaded.plan) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-white">
        <div className="max-w-md rounded-xl border border-white/15 bg-slate-900 p-6 text-center">
          <h1 className="text-lg font-semibold">
            {loaded.requiresAuth ? "Sign In Required" : "Unable to Load Plan"}
          </h1>
          <p className="mt-2 text-sm text-slate-300">{loaded.error}</p>
          <div className="mt-4 flex justify-center gap-3">
            {loaded.requiresAuth ? (
              <Link
                href="/login"
                className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950"
              >
                Go to Sign In
              </Link>
            ) : (
              <Link
                href="/ar/sample"
                className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950"
              >
                Open Sample Plan
              </Link>
            )}
            <Link
              href="/dashboard"
              className="rounded-lg border border-white/20 px-4 py-2 text-sm text-white"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <ARScene
      blueprintId={id}
      blueprintName={loaded.name}
      plan={loaded.plan}
    />
  );
}
