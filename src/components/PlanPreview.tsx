"use client";

import Link from "next/link";
import type { BlueprintRecord } from "@/types/plan";

interface PlanPreviewProps {
  blueprint?: BlueprintRecord | null;
}

function formatMeters(value: number) {
  return Number.isInteger(value) ? `${value}` : value.toFixed(1);
}

export default function PlanPreview({ blueprint }: PlanPreviewProps) {
  if (!blueprint) {
    return (
      <section className="rounded-none border border-[rgba(26,26,26,0.14)] bg-white/55 p-4 sm:p-5">
        <div className="mb-4 border-b border-[rgba(26,26,26,0.14)] pb-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A5A58]">Preview / 2D Plan</p>
          <h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] text-[#0A0A0A]">Blueprint preview</h2>
        </div>
        <div className="border border-dashed border-[rgba(26,26,26,0.22)] bg-[#F7F7F5] px-5 py-14 text-center">
          <p className="text-sm font-medium text-[#0A0A0A]">No blueprint selected</p>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#5A5A58]">
            Upload a floor plan or select one from your saved list to inspect the extracted wall outline.
          </p>
        </div>
      </section>
    );
  }

  const plan = blueprint.plan_json ?? blueprint.plan;
  const walls = plan?.walls ?? [];
  const hasWalls = walls.length > 0;
  const warnings = plan?.warnings ?? [];

  if (!hasWalls) {
    return (
      <section className="rounded-none border border-[rgba(26,26,26,0.14)] bg-white/55 p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-4 border-b border-[rgba(26,26,26,0.14)] pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A5A58]">Preview / 2D Plan</p>
            <h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] text-[#0A0A0A]">
              {blueprint.name || "Blueprint preview"}
            </h2>
          </div>
          <button
            type="button"
            disabled
            className="inline-flex items-center justify-center rounded-none border border-[rgba(26,26,26,0.18)] bg-[#EFEFED] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#8A8A86] cursor-not-allowed"
          >
            AR Unavailable
          </button>
        </div>

        <div className="border border-[#E6D8A8] bg-[#FBF7E8] px-4 py-4" role="alert">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A6530]">
            No walls extracted / AR blocked
          </p>
          <p className="mt-2 text-sm leading-6 text-[#6A5828]">
            AR cannot be opened because this plan contains no usable wall segments.
          </p>
          {warnings.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm leading-6 text-[#6A5828]">
              {warnings.map((warning, i) => (
                <li key={`${i}-${warning}`}>• {warning}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>
    );
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const wall of walls) {
    minX = Math.min(minX, wall.start[0], wall.end[0]);
    minY = Math.min(minY, wall.start[1], wall.end[1]);
    maxX = Math.max(maxX, wall.start[0], wall.end[0]);
    maxY = Math.max(maxY, wall.start[1], wall.end[1]);
  }

  const width = Math.max(maxX - minX, 0.5);
  const height = Math.max(maxY - minY, 0.5);
  const padding = Math.max(width, height) * 0.16;
  const viewMinX = minX - padding;
  const viewMinY = minY - padding;
  const viewWidth = width + padding * 2;
  const viewHeight = height + padding * 2;
  const toSvgY = (y: number) => maxY + (minY - viewMinY) - (y - minY);

  const gridStep = Math.max(1, Math.pow(10, Math.floor(Math.log10(Math.max(width, height) || 1))));
  const majorGrid = gridStep;
  const minorGrid = majorGrid / 5;

  const verticals: number[] = [];
  const horizontals: number[] = [];
  for (let x = Math.floor(viewMinX / minorGrid) * minorGrid; x <= viewMinX + viewWidth + 0.001; x += minorGrid) verticals.push(x);
  for (let y = Math.floor(viewMinY / minorGrid) * minorGrid; y <= viewMinY + viewHeight + 0.001; y += minorGrid) horizontals.push(y);

  const dimY = viewMinY + viewHeight - padding * 0.35;
  const dimX = viewMinX + padding * 0.35;

  return (
    <section className="rounded-none border border-[rgba(26,26,26,0.14)] bg-white/55 p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-4 border-b border-[rgba(26,26,26,0.14)] pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A5A58]">Preview / 2D Plan</p>
          <h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] text-[#0A0A0A]">{blueprint.name || "Blueprint preview"}</h2>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58]">
            Origin bottom-left / Y-up source / <span className="tabular-nums">Metres</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center rounded-none border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#0A0A0A] tabular-nums">
            {formatMeters(width)}m × {formatMeters(height)}m
          </span>
          <span className="inline-flex items-center rounded-none border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58] tabular-nums">
            {plan.floors} {plan.floors === 1 ? "Floor" : "Floors"} · {formatMeters(plan.floorHeight)}m H
          </span>
        </div>
      </div>

      {warnings.length > 0 ? (
        <div className="mb-4 border border-[#E6D8A8] bg-[#FBF7E8] px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A6530]">Warnings / Review before AR</p>
          <ul className="mt-2 space-y-1 text-sm leading-6 text-[#6A5828]">
            {warnings.map((warning, i) => (
              <li key={`${i}-${warning}`}>• {warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="scroll-reveal border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5] p-2 sm:p-3">
        <div className="relative overflow-hidden border border-[rgba(26,26,26,0.1)] bg-[#FCFCFA]">
          {/* corner marks */}
          <span aria-hidden="true" className="pointer-events-none absolute left-2 top-2 z-10 h-3 w-3 border-l border-t border-[rgba(26,26,26,0.35)]" />
          <span aria-hidden="true" className="pointer-events-none absolute right-2 top-2 z-10 h-3 w-3 border-r border-t border-[rgba(26,26,26,0.35)]" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 z-10 h-3 w-3 border-b border-l border-[rgba(26,26,26,0.35)]" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 z-10 h-3 w-3 border-b border-r border-[rgba(26,26,26,0.35)]" />

          <svg
            key={blueprint.id}
            viewBox={`${viewMinX} ${viewMinY} ${viewWidth} ${viewHeight}`}
            className="block h-auto w-full"
            style={{ minHeight: 280, maxHeight: 560, background: "#FCFCFA" }}
            role="img"
            aria-label={`2D floor plan preview for ${blueprint.name}`}
          >
            <rect x={viewMinX} y={viewMinY} width={viewWidth} height={viewHeight} fill="#FCFCFA" />

            {/* grid */}
            {verticals.map((x) => {
              const major = Math.abs(x / majorGrid - Math.round(x / majorGrid)) < 0.001;
              return (
                <line
                  key={`v-${x}`}
                  x1={x}
                  y1={viewMinY}
                  x2={x}
                  y2={viewMinY + viewHeight}
                  stroke={major ? "rgba(26,26,26,0.10)" : "rgba(26,26,26,0.05)"}
                  strokeWidth={major ? viewWidth / 1400 : viewWidth / 2200}
                />
              );
            })}
            {horizontals.map((y) => {
              const major = Math.abs(y / majorGrid - Math.round(y / majorGrid)) < 0.001;
              return (
                <line
                  key={`h-${y}`}
                  x1={viewMinX}
                  y1={toSvgY(y)}
                  x2={viewMinX + viewWidth}
                  y2={toSvgY(y)}
                  stroke={major ? "rgba(26,26,26,0.10)" : "rgba(26,26,26,0.05)"}
                  strokeWidth={major ? viewWidth / 1400 : viewWidth / 2200}
                />
              );
            })}

            {/* outer plan bounds */}
            <rect
              x={minX}
              y={toSvgY(maxY)}
              width={width}
              height={height}
              fill="none"
              stroke="rgba(26,26,26,0.12)"
              strokeWidth={Math.max(width, height) / 900}
              strokeDasharray={`${Math.max(width, height) / 80} ${Math.max(width, height) / 120}`}
            />

            {/* walls */}
            {walls.map((wall, idx) => {
              const [x1, y1] = wall.start;
              const [x2, y2] = wall.end;
              const strokeWidth = Math.max(wall.thickness || 0.15, Math.max(width, height) / 220);
              return (
                <line
                  key={`${idx}-${x1}-${y1}-${x2}-${y2}`}
                  className="cad-line"
                  x1={x1}
                  y1={toSvgY(y1)}
                  x2={x2}
                  y2={toSvgY(y2)}
                  stroke="#141414"
                  strokeWidth={strokeWidth}
                  strokeLinecap="square"
                  style={{ transitionDelay: `${idx * 75}ms` }}
                />
              );
            })}

            {/* room labels */}
            {(plan.rooms ?? []).map((room, idx) => (
              <text
                key={`${idx}-${room.name}`}
                x={room.center[0]}
                y={toSvgY(room.center[1])}
                textAnchor="middle"
                fontSize={Math.max(width, height) * 0.024}
                fill="#5A5A58"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {room.name.toUpperCase()}
              </text>
            ))}

            {/* dimension lines */}
            <g stroke="rgba(26,26,26,0.45)" strokeWidth={Math.max(width, height) / 1200}>
              <line x1={minX} y1={dimY} x2={maxX} y2={dimY} />
              <line x1={minX} y1={dimY - viewHeight * 0.012} x2={minX} y2={dimY + viewHeight * 0.012} />
              <line x1={maxX} y1={dimY - viewHeight * 0.012} x2={maxX} y2={dimY + viewHeight * 0.012} />

              <line x1={dimX} y1={toSvgY(minY)} x2={dimX} y2={toSvgY(maxY)} />
              <line x1={dimX - viewWidth * 0.012} y1={toSvgY(minY)} x2={dimX + viewWidth * 0.012} y2={toSvgY(minY)} />
              <line x1={dimX - viewWidth * 0.012} y1={toSvgY(maxY)} x2={dimX + viewWidth * 0.012} y2={toSvgY(maxY)} />
            </g>

            <text
              x={minX + width / 2}
              y={dimY + viewHeight * 0.045}
              textAnchor="middle"
              fontSize={Math.max(width, height) * 0.028}
              fill="#5A5A58"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {formatMeters(width)} m
            </text>
            <text
              x={dimX - viewWidth * 0.018}
              y={toSvgY(minY + height / 2)}
              textAnchor="middle"
              fontSize={Math.max(width, height) * 0.028}
              fill="#5A5A58"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              transform={`rotate(-90 ${dimX - viewWidth * 0.018} ${toSvgY(minY + height / 2)})`}
            >
              {formatMeters(height)} m
            </text>

            {/* origin marker */}
            <circle cx={minX} cy={toSvgY(minY)} r={Math.max(width, height) * 0.012} fill="none" stroke="rgba(26,26,26,0.45)" strokeWidth={Math.max(width, height) / 1200} />
            <circle cx={minX} cy={toSvgY(minY)} r={Math.max(width, height) * 0.003} fill="#0A0A0A" />
            <text
              x={minX + viewWidth * 0.012}
              y={toSvgY(minY) - viewHeight * 0.018}
              fontSize={Math.max(width, height) * 0.022}
              fill="#5A5A58"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              ORIGIN (0,0)
            </text>
          </svg>
        </div>

        <div className="mt-3 flex flex-col gap-3 border-t border-[rgba(26,26,26,0.1)] pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58] tabular-nums">
            {walls.length} {walls.length === 1 ? "wall segment" : "wall segments"} / scale 1:1 metres
          </p>
          <Link
            href={`/ar/${blueprint.id}`}
            className="inline-flex w-full items-center justify-center rounded-none bg-[#0A0A0A] px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7F7F5] transition-all duration-200 hover:bg-[#2A2A2A] sm:w-auto"
          >
            Open in AR
          </Link>
        </div>
      </div>
    </section>
  );
}
