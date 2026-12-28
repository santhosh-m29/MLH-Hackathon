"use client";

import type { BlueprintRecord } from "@/types/plan";

interface BlueprintListProps {
  blueprints?: BlueprintRecord[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onDelete?: (id: string) => void | Promise<void>;
  deletingId?: string | null;
  loading?: boolean;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function BlueprintList({
  blueprints = [],
  selectedId = null,
  onSelect,
  onDelete,
  deletingId = null,
  loading = false,
}: BlueprintListProps) {
  return (
    <section className="scroll-reveal rounded-none border border-[rgba(26,26,26,0.14)] bg-white/55 p-4 sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-4 border-b border-[rgba(26,26,26,0.14)] pb-4">
        <div>
          <h2 className="text-xl font-semibold tracking-[-0.03em] text-[#0A0A0A]">Saved blueprints</h2>
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58] tabular-nums">
          {blueprints.length} {blueprints.length === 1 ? "Item" : "Items"}
        </p>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[84px] animate-pulse border border-[rgba(26,26,26,0.1)] bg-[#F7F7F5]" />
          ))}
        </div>
      ) : blueprints.length === 0 ? (
        <div className="border border-dashed border-[rgba(26,26,26,0.22)] bg-[#F7F7F5] px-5 py-10 text-center">
          <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center border border-[rgba(26,26,26,0.14)] bg-white/70">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 text-[#5A5A58]" fill="none" stroke="currentColor" strokeWidth="1.2">
              <path d="M4 6h16M4 12h16M4 18h10" />
              <path d="M7 4v16" />
            </svg>
          </div>
          <p className="text-sm font-medium text-[#0A0A0A]">No blueprints yet</p>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#5A5A58]">
            Upload a floor plan and it will appear here, ready for preview and AR.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {blueprints.map((blueprint) => {
            const selected = blueprint.id === selectedId;
            const floors = blueprint.plan_json?.floors ?? 0;
            const wallCount = blueprint.plan_json?.walls?.length ?? 0;
            const deleting = deletingId === blueprint.id;
            return (
              <div
                key={blueprint.id}
                className={[
                  "scroll-reveal group rounded-none border transition-all duration-200",
                  selected
                    ? "border-[#0A0A0A] bg-[#0A0A0A]/[0.03]"
                    : "border-[rgba(26,26,26,0.14)] bg-white/40 hover:border-[rgba(26,26,26,0.35)] hover:bg-white/70",
                ].join(" ")}
              >
                <div className="flex items-start gap-2 p-4">
                  <button
                    type="button"
                    onClick={() => onSelect?.(blueprint.id)}
                    aria-pressed={selected}
                    className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]/20 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F7F5]"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className={[
                              "mt-0.5 inline-block h-2.5 w-2.5 shrink-0 border transition-colors duration-200",
                              selected ? "border-[#0A0A0A] bg-[#0A0A0A]" : "border-[rgba(26,26,26,0.35)] bg-transparent",
                            ].join(" ")}
                          />
                          <p className="truncate text-sm font-semibold tracking-[-0.01em] text-[#0A0A0A]">
                            {blueprint.name || "Untitled blueprint"}
                          </p>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 pl-[22px]">
                          <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58]">
                            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                              <path d="M4 7h16M4 12h16M4 17h16" />
                            </svg>
                            <span className="tabular-nums">{floors}</span> {floors === 1 ? "Floor" : "Floors"}
                          </span>
                          <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58]">
                            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                              <path d="M4 5v14M20 5v14M7 8h10M7 12h10M7 16h6" />
                            </svg>
                            <span className="tabular-nums">{wallCount}</span> {wallCount === 1 ? "Wall" : "Walls"}
                          </span>
                          <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58]">
                            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.2">
                              <path d="M7 3v3M17 3v3M4 9h16M5 6h14v13H5z" />
                            </svg>
                            <span className="tabular-nums">{formatDate(blueprint.created_at)}</span>
                          </span>
                        </div>
                      </div>

                      <span className="hidden font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58] sm:inline">
                        {selected ? "Selected" : "Open"}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void onDelete?.(blueprint.id)}
                    disabled={deleting || !onDelete}
                    aria-label={`Delete ${blueprint.name || "blueprint"}`}
                    className="shrink-0 rounded-none border border-[rgba(26,26,26,0.14)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#7A3A35] transition-all duration-200 hover:border-[#D8B4AE] hover:bg-[#F9EFEE] hover:text-[#8E2F25] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {deleting ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
