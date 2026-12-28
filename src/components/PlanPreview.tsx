"use client";

import Link from "next/link";
import type { FloorPlan } from "@/types/plan";

interface PlanPreviewProps {
  plan?: FloorPlan | null;
  blueprintId?: string | null;
  title?: string | null;
}

export default function PlanPreview({
  plan,
  blueprintId = null,
  title = null,
}: PlanPreviewProps) {
  if (!plan) {
    return (
      <section className="rounded-lg border border-neutral-300 p-4">
        <h2 className="text-lg font-semibold">2D Plan Preview</h2>
        <p className="mt-1 text-sm text-neutral-600">
          Upload a floor plan, select a saved blueprint, or load the sample plan to preview it here.
        </p>
      </section>
    );
  }

  const hasWalls = plan.walls.length > 0;
  const arHref = blueprintId ? `/ar/${blueprintId}` : null;

  let minX = 0;
  let minY = 0;
  let maxX = 1;
  let maxY = 1;

  if (hasWalls) {
    minX = Infinity;
    minY = Infinity;
    maxX = -Infinity;
    maxY = -Infinity;
    for (const wall of plan.walls) {
      minX = Math.min(minX, wall.start[0], wall.end[0]);
      minY = Math.min(minY, wall.start[1], wall.end[1]);
      maxX = Math.max(maxX, wall.start[0], wall.end[0]);
      maxY = Math.max(maxY, wall.start[1], wall.end[1]);
    }
  }

  const spanX = Math.max(maxX - minX, 0.5);
  const spanY = Math.max(maxY - minY, 0.5);
  const padding = Math.max(spanX, spanY) * 0.1;
  const viewBox = `${minX - padding} ${-(maxY + padding)} ${
    spanX + padding * 2
  } ${spanY + padding * 2}`;

  return (
    <section className="rounded-lg border border-neutral-300 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">
            2D Plan Preview{title ? `: ${title}` : ""}
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            {plan.walls.length} wall(s), {plan.floors} floor(s),{" "}
            {plan.floorHeight} m floor height
          </p>
        </div>

        {hasWalls && arHref ? (
          <Link
            href={arHref}
            className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
          >
            Open in AR
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className="cursor-not-allowed rounded border border-neutral-300 px-4 py-2 text-sm text-neutral-400"
          >
            AR unavailable
          </button>
        )}
      </div>

      {!hasWalls ? (
        <div
          className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          role="alert"
        >
          <p className="font-medium">
            No walls were extracted. AR cannot be opened for this plan.
          </p>
          {plan.warnings.length > 0 ? (
            <ul className="mt-1 list-disc pl-5">
              {plan.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <>
          <div className="mt-4 overflow-hidden rounded border border-neutral-200 bg-neutral-50 p-2">
            <svg
              viewBox={viewBox}
              className="h-64 w-full"
              role="img"
              aria-label="2D wall outline preview"
            >
              {plan.walls.map((wall, index) => (
                <line
                  key={index}
                  x1={wall.start[0]}
                  y1={-wall.start[1]}
                  x2={wall.end[0]}
                  y2={-wall.end[1]}
                  stroke="#171717"
                  strokeWidth={Math.max(wall.thickness, spanX * 0.008)}
                  strokeLinecap="square"
                />
              ))}
              <circle
                cx={0}
                cy={0}
                r={Math.max(spanX, spanY) * 0.015}
                fill="#dc2626"
              />
            </svg>
          </div>

          {plan.warnings.length > 0 ? (
            <div className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-medium">Warnings</p>
              <ul className="mt-1 list-disc pl-5">
                {plan.warnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
