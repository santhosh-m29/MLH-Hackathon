"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import BlueprintList from "@/components/BlueprintList";
import PlanPreview from "@/components/PlanPreview";
import UploadForm from "@/components/UploadForm";
import { useScrollReveal } from "@/components/useScrollReveal";
import { createClient } from "@/lib/supabase/client";
import type { BlueprintRecord } from "@/types/plan";

export default function DashboardPage() {
  const router = useRouter();
  const [blueprints, setBlueprints] = useState<BlueprintRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const selectedBlueprint = useMemo(
    () => blueprints.find((b) => b.id === selectedId) ?? blueprints[0] ?? null,
    [blueprints, selectedId]
  );

  useScrollReveal([loading, blueprints.length, selectedId]);

  const loadBlueprints = useCallback(async (preferredId?: string | null) => {
    const supabase = createClient();
    const { data, error: fetchError } = await supabase
      .from("blueprints")
      .select("*")
      .order("created_at", { ascending: false });

    if (fetchError) throw fetchError;

    const rows = (data ?? []) as BlueprintRecord[];
    setBlueprints(rows);
    setSelectedId((current) => {
      const candidate = preferredId ?? current;
      if (candidate && rows.some((r) => r.id === candidate)) return candidate;
      return rows[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    let mounted = true;

    (async () => {
      setLoading(true);
      setError(null);

      try {
        const supabase = createClient();
        const { data: authData, error: authError } = await supabase.auth.getUser();
        const missingSession =
          authError?.message?.toLowerCase().includes("auth session missing") ||
          authError?.name === "AuthSessionMissingError";

        if (missingSession || (!authError && !authData.user)) {
          router.replace("/login");
          return;
        }

        if (authError) throw authError;
        if (!authData.user) {
          router.replace("/login");
          return;
        }

        if (!mounted) return;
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
  }, [loadBlueprints, router]);

  async function handleCreated(id: string) {
    try {
      setError(null);
      await loadBlueprints(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Blueprint created, but the list could not be refreshed.");
      setSelectedId(id);
    }
  }

  async function handleDelete(id: string) {
    const target = blueprints.find((b) => b.id === id);
    const label = target?.name?.trim() || "this blueprint";
    const confirmed = window.confirm(`Delete "${label}"? This cannot be undone.`);
    if (!confirmed) return;

    setDeletingId(id);
    setError(null);
    try {
      const supabase = createClient();

      // Remove DB row first (source of truth for the dashboard list).
      const { error: deleteError } = await supabase
        .from("blueprints")
        .delete()
        .eq("id", id);

      if (deleteError) throw deleteError;

      // Best-effort cleanup of the stored image (RLS allows deleting own files).
      if (target?.image_path) {
        const { error: storageError } = await supabase.storage
          .from("blueprints")
          .remove([target.image_path]);
        if (storageError) {
          console.error("Blueprint image cleanup failed:", storageError);
        }
      }

      setBlueprints((prev) => {
        const next = prev.filter((b) => b.id !== id);
        setSelectedId((current) => {
          if (current !== id) return current;
          return next[0]?.id ?? null;
        });
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete blueprint.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSignOut() {
    setError(null);
    try {
      const supabase = createClient();
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
    } catch (err) {
      // Even if remote sign-out fails, clear local view and return to login.
      console.error("Sign-out error:", err);
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F7F5] text-[#0A0A0A] pb-10 sm:pb-0">
      <header className="border-b border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
<<<<<<< Updated upstream
          <div className="flex items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/favicon.png" alt="AR BuildVision" className="h-12 w-12 object-contain" />
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#0A0A0A]">AR BuildVision</p>
              </div>
            </Link>
          </div>
=======
          <Link href="/" className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.2">
                <path d="M4 5h16M4 12h16M4 19h16M8 3v18M16 3v18" />
                <path d="M8 8h8v8H8z" strokeWidth="1.4" />
              </svg>
            </span>
            <span className="font-mono text-lg font-semibold uppercase tracking-[0.24em] text-[#0A0A0A] sm:text-xl">PURP</span>
          </Link>
>>>>>>> Stashed changes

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
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="scroll-reveal mb-6 flex flex-col gap-3 border-b border-[rgba(26,26,26,0.14)] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-[-0.04em] text-[#0A0A0A] sm:text-4xl">Your plans</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[#3F3F3D]">
              Upload a floor plan, review the extracted layout, then open it in AR on site.
            </p>
          </div>
          {userEmail ? (
            <p className="max-w-full break-all font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58] sm:text-right">
              Signed in / <span className="text-[#0A0A0A]">{userEmail}</span>
            </p>
          ) : null}
        </div>

        {error ? (
          <div className="mb-6 border border-[#D8B4AE] bg-[#F9EFEE] px-4 py-3 text-sm leading-6 text-[#8E2F25]" role="alert">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
          <div className="space-y-6">
            <UploadForm onCreated={handleCreated} />
          </div>

          <div className="space-y-6">
            <BlueprintList
              blueprints={blueprints}
              selectedId={selectedBlueprint?.id ?? null}
              onSelect={setSelectedId}
              onDelete={handleDelete}
              deletingId={deletingId}
              loading={loading}
            />

            <PlanPreview blueprint={selectedBlueprint} onDelete={handleDelete} deleting={deletingId === selectedBlueprint?.id} />
          </div>
        </div>
      </div>
    </main>
  );
}
