"use client";

import Link from "next/link";
import type { BlueprintRecord } from "@/types/plan";

interface BlueprintListProps {
  blueprints?: BlueprintRecord[];
  selectedId?: string | null;
  isLoading?: boolean;
  error?: string | null;
  requiresAuth?: boolean;
  onSelect?: (blueprint: BlueprintRecord) => void;
}

export default function BlueprintList({
  blueprints = [],
  selectedId = null,
  isLoading = false,
  error = null,
  requiresAuth = false,
  onSelect,
}: BlueprintListProps) {
  return (
    <section className="rounded-lg border border-neutral-300 p-4">
      <h2 className="text-lg font-semibold">Saved Blueprints</h2>

      {isLoading ? (
        <p className="mt-2 text-sm text-neutral-600">Loading blueprints...</p>
      ) : requiresAuth ? (
        <p className="mt-2 text-sm text-neutral-600">
          <Link href="/login" className="underline">
            Sign in
          </Link>{" "}
          to view and upload your saved blueprints.
        </p>
      ) : error ? (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : blueprints.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-600">
          No blueprints saved yet.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {blueprints.map((item) => {
            const wallCount = item.plan_json.walls.length;
            const hasWarnings = item.plan_json.warnings.length > 0;
            const isSelected = item.id === selectedId;

            return (
              <li
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded border p-3 ${
                  isSelected
                    ? "border-neutral-900 bg-neutral-50"
                    : "border-neutral-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect?.(item)}
                  className="flex flex-1 flex-col text-left"
                >
                  <span className="text-sm font-medium">{item.name}</span>
                  <span className="text-xs text-neutral-600">
                    {wallCount} wall(s) · {item.plan_json.floors} floor(s) ·{" "}
                    {item.plan_json.floorHeight} m
                    {hasWarnings
                      ? ` · ${item.plan_json.warnings.length} warning(s)`
                      : ""}
                  </span>
                </button>

                {wallCount > 0 ? (
                  <Link
                    href={`/ar/${item.id}`}
                    className="rounded border border-neutral-400 px-3 py-1 text-xs font-medium"
                  >
                    Open AR
                  </Link>
                ) : (
                  <span className="rounded border border-amber-300 bg-amber-50 px-3 py-1 text-xs text-amber-900">
                    No walls — AR blocked
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
