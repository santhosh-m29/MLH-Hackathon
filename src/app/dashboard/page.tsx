"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import BlueprintList from "@/components/BlueprintList";
import PlanPreview from "@/components/PlanPreview";
import UploadForm from "@/components/UploadForm";
import { useScrollReveal } from "@/components/useScrollReveal";
import { createClient } from "@/lib/supabase/client";
import type { BlueprintRecord, FloorPlan } from "@/types/plan";

const DEMO_KEY = "ar-buildvision-demo";

const DEMO_PLAN: FloorPlan = {
  floorHeight: 3,
  floors: 1,
  walls: [
    { id: "w1", type: "exterior", start: [0, 0], end: [10, 0], thickness: 0.23 },
    { id: "w2", type: "exterior", start: [10, 0], end: [10, 7], thickness: 0.23 },
    { id: "w3", type: "exterior", start: [10, 7], end: [0, 7], thickness: 0.23 },
    { id: "w4", type: "exterior", start: [0, 7], end: [0, 0], thickness: 0.23 },
    { id: "w5", type: "interior", start: [4, 0], end: [4, 4], thickness: 0.15 },
    { id: "w6", type: "interior", start: [4, 4], end: [0, 4], thickness: 0.15 },
    { id: "w7", type: "interior", start: [6.5, 4], end: [10, 4], thickness: 0.15 },
    { id: "w8", type: "interior", start: [6.5, 4], end: [6.5, 7], thickness: 0.15 },
  ],
  openings: [],
  rooms: [
    { name: "Living Room", center: [2, 2] },
    { name: "Bedroom", center: [8.25, 5.5] },
  ],
  warnings: ["Demo mode: sample blueprint loaded locally (no backend)."],
};

const INITIAL_DEMO_BLUEPRINTS: BlueprintRecord[] = [
  {
    id: "demo-sample-plan",
    user_id: "demo-user",
    name: "Sample 2BHK Ground Floor",
    image_path: "demo/sample-plan.png",
    plan: DEMO_PLAN,
    plan_json: DEMO_PLAN,
    created_at: new Date("2026-12-28T09:00:00.000Z").toISOString(),
  },
];

export default function DashboardPage() {
  const router = useRouter();
  const [blueprints, setBlueprints] = useState<BlueprintRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [samplePreview, setSamplePreview] = useState<BlueprintRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);

  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );

  const selectedBlueprint = useMemo(() => {
    if (samplePreview && selectedId === "sample") {
      return samplePreview;
    }
    return blueprints.find((b) => b.id === selectedId) ?? blueprints[0] ?? null;
  }, [blueprints, samplePreview, selectedId]);

  useScrollReveal([loading, blueprints.length, selectedId, demoMode]);

  const loadBlueprints = useCallback(async (preferredId?: string | null) => {
    const res = await fetch("/api/blueprints", { cache: "no-store" });
    if (res.status === 401) {
      router.replace("/login");
      return;
    }

    const payload = (await res.json().catch(() => null)) as
      | { blueprints?: BlueprintRecord[]; error?: string }
      | null;

    if (!res.ok) {
      throw new Error(payload?.error || "Failed to load blueprints.");
    }

    const rows = payload?.blueprints ?? [];
    setBlueprints(rows);
    setSelectedId((current) => {
      const candidate = preferredId ?? current;
      if (candidate && rows.some((r) => r.id === candidate)) return candidate;
      return rows[0]?.id ?? null;
    });
  }, [router]);

  useEffect(() => {
    let mounted = true;

    (async () => {
      setLoading(true);
      setError(null);

      const demoFlag =
        !supabaseConfigured || window.sessionStorage.getItem(DEMO_KEY) === "1";
      if (demoFlag) {
        if (!mounted) return;
        setDemoMode(true);
        setUserEmail("demo@local");
        setBlueprints(INITIAL_DEMO_BLUEPRINTS);
        setSelectedId(INITIAL_DEMO_BLUEPRINTS[0]?.id ?? null);
        setLoading(false);
        return;
      }

      try {
        const supabase = createClient();
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) {
          router.replace("/login");
          return;
        }
        if (!mounted) return;
        setDemoMode(false);
        setUserEmail(authData.user.email ?? null);
        await loadBlueprints();
      } catch (err) {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "Failed to load blueprints.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [loadBlueprints, router, supabaseConfigured]);

  function handleUploaded(blueprint: BlueprintRecord) {
    setError(null);
    setSamplePreview(null);
    setBlueprints((prev) => [
      blueprint,
      ...prev.filter((item) => item.id !== blueprint.id),
    ]);
    setSelectedId(blueprint.id);
  }

  async function handleCreated(id: string) {
    if (demoMode) {
      setSelectedId(id);
      return;
    }
    try {
      setError(null);
      setSamplePreview(null);
      await loadBlueprints(id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Blueprint created, but the list could not be refreshed."
      );
      setSelectedId(id);
    }
  }

  function handleLoadSample(plan: FloorPlan) {
    const sampleRecord: BlueprintRecord = {
      id: "sample",
      user_id: "sample",
      name: "Sample Plan (fallback)",
      image_path: "public/sample_plan.json",
      plan,
      plan_json: plan,
      created_at: new Date().toISOString(),
    };
    setSamplePreview(sampleRecord);
    setSelectedId("sample");
  }

  function handleDemoCreated(record: BlueprintRecord) {
    setBlueprints((prev) => [record, ...prev]);
    setSelectedId(record.id);
  }

  async function handleSignOut() {
    try {
      window.sessionStorage.removeItem(DEMO_KEY);
    } catch {
      // ignore
    }

    if (!demoMode && supabaseConfigured) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }

    router.push("/login");
    router.refresh();
  }

  return (
    <main className="min-h-screen bg-[#F7F7F5] text-[#0A0A0A] pb-10 sm:pb-0">
      <header className="border-b border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-3">
              <span className="inline-flex h-7 w-7 items-center justify-center border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.2">
                  <path d="M4 5h16M4 12h16M4 19h16M8 3v18M16 3v18" />
                  <path d="M8 8h8v8H8z" strokeWidth="1.4" />
                </svg>
              </span>
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#0A0A0A]">AR BuildVision</p>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-[#5A5A58]">Dashboard / Plans</p>
              </div>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Link
              href="/ar/sample"
              className="inline-flex items-center justify-center rounded-none border border-[rgba(26,26,26,0.14)] bg-transparent px-4 py-3 font-mono text-[10px] uppercase tracking-[0.12em] text-[#0A0A0A] transition-all duration-200 hover:bg-[#0A0A0A]/[0.03]"
            >
              Try Sample AR
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center justify-center rounded-none border border-[rgba(26,26,26,0.14)] bg-transparent px-4 py-3 font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58] transition-all duration-200 hover:bg-[#0A0A0A]/[0.03] hover:text-[#0A0A0A]"
            >
              {demoMode ? "Exit Demo" : "Sign Out"}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="scroll-reveal mb-6 flex flex-col gap-3 border-b border-[rgba(26,26,26,0.14)] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A5A58]">Workspace / Blueprint Pipeline</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-[#0A0A0A] sm:text-4xl">Your plans</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[#3F3F3D]">
              Upload a floor plan, review the extracted layout, then open it in AR on site.
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            {userEmail ? (
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58]">
                {demoMode ? "Demo user" : "Signed in"} / <span className="text-[#0A0A0A]">{userEmail}</span>
              </p>
            ) : null}
            {demoMode ? (
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#7A6530]">
                Backend not connected / Local demo data
              </p>
            ) : null}
          </div>
        </div>

        {error ? (
          <div className="mb-6 border border-[#D8B4AE] bg-[#F9EFEE] px-4 py-3 text-sm leading-6 text-[#8E2F25]" role="alert">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
          <div className="space-y-6">
            <div>
              <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A5A58]">01 / Upload</p>
              <UploadForm
                onCreated={handleCreated}
                onUploaded={handleUploaded}
                onLoadSample={handleLoadSample}
                demoMode={demoMode}
                onDemoCreated={handleDemoCreated}
              />
            </div>
          </div>

          <div className="space-y-6">
            <div>
              <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A5A58]">02 / Saved Blueprints</p>
              <BlueprintList
                blueprints={blueprints}
                selectedId={selectedBlueprint?.id ?? null}
                onSelect={(id) => {
                  setSamplePreview(null);
                  setSelectedId(id);
                }}
                loading={loading}
              />
            </div>

            <div>
              <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A5A58]">03 / Preview</p>
              <PlanPreview blueprint={selectedBlueprint} />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
