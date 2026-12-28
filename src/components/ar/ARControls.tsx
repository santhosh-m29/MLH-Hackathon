"use client";

import { useEffect, useRef } from "react";
import type { ViewMode } from "@/lib/ar/buildModel";

export interface ARControlsProps {
  floors: number;
  mode: ViewMode;
  selectedFloor: number;
  visibleFloors: boolean[];
  builtFloors: number;
  showInterior: boolean;
  showLabels: boolean;
  rotationDeg: number;
  isInAR: boolean;
  onModeChange: (mode: ViewMode) => void;
  onSelectFloor: (floorIndex: number) => void;
  onToggleFloor: (floorIndex: number) => void;
  onBuiltFloorsChange: (count: number) => void;
  onToggleInterior: () => void;
  onToggleLabels: () => void;
  onRotationChange: (deg: number) => void;
  onReset: () => void;
  onExit: () => void;
}

export default function ARControls({
  floors,
  mode,
  selectedFloor,
  visibleFloors,
  builtFloors,
  showInterior,
  showLabels,
  rotationDeg,
  isInAR,
  onModeChange,
  onSelectFloor,
  onToggleFloor,
  onBuiltFloorsChange,
  onToggleInterior,
  onToggleLabels,
  onRotationChange,
  onReset,
  onExit,
}: ARControlsProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleBeforeXRSelect = (event: Event) => {
      event.preventDefault();
    };

    el.addEventListener("beforexrselect", handleBeforeXRSelect);
    return () => {
      el.removeEventListener("beforexrselect", handleBeforeXRSelect);
    };
  }, []);

  const modes: { id: ViewMode; label: string }[] = [
    { id: "full", label: "Full" },
    { id: "single", label: "Single" },
    { id: "walkin", label: "Walk-in" },
  ];

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto flex w-full max-w-2xl flex-col gap-2 rounded-xl border border-white/20 bg-slate-950/85 p-3 text-xs text-white backdrop-blur-md"
    >
      {/* Row 1: View modes + toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onModeChange(m.id)}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                mode === m.id
                  ? "bg-sky-500 text-slate-950"
                  : "border border-white/20 bg-white/5 text-white hover:bg-white/15"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleInterior}
            className={`rounded-md border px-2.5 py-1 font-medium ${
              showInterior
                ? "border-emerald-400/60 bg-emerald-400/20 text-emerald-200"
                : "border-white/20 bg-white/5 text-slate-300"
            }`}
          >
            Interior: {showInterior ? "On" : "Off"}
          </button>
          <button
            type="button"
            onClick={onToggleLabels}
            className={`rounded-md border px-2.5 py-1 font-medium ${
              showLabels
                ? "border-sky-400/60 bg-sky-400/20 text-sky-200"
                : "border-white/20 bg-white/5 text-slate-300"
            }`}
          >
            Labels: {showLabels ? "On" : "Off"}
          </button>
        </div>
      </div>

      {/* Row 2: Floor toggles / floor selector + built floors */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-slate-400">
            {mode === "full" ? "Floors:" : "Floor:"}
          </span>
          {Array.from({ length: floors }, (_, index) => {
            const active =
              mode === "full"
                ? (visibleFloors[index] ?? true)
                : selectedFloor === index;
            return (
              <button
                key={index}
                type="button"
                onClick={() =>
                  mode === "full" ? onToggleFloor(index) : onSelectFloor(index)
                }
                className={`rounded-md border px-2 py-0.5 font-medium ${
                  active
                    ? "border-sky-400 bg-sky-500/25 text-white"
                    : "border-white/15 bg-white/5 text-slate-400"
                }`}
              >
                F{index + 1}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-400">Built:</span>
          <button
            type="button"
            onClick={() => onBuiltFloorsChange(Math.max(0, builtFloors - 1))}
            disabled={builtFloors <= 0}
            className="rounded border border-white/20 bg-white/5 px-2 py-0.5 disabled:opacity-40"
          >
            -
          </button>
          <span className="w-4 text-center font-mono">{builtFloors}</span>
          <button
            type="button"
            onClick={() =>
              onBuiltFloorsChange(Math.min(floors, builtFloors + 1))
            }
            disabled={builtFloors >= floors}
            className="rounded border border-white/20 bg-white/5 px-2 py-0.5 disabled:opacity-40"
          >
            +
          </button>
        </div>
      </div>

      {/* Row 3: Rotation slider + Reset + Exit */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex flex-1 items-center gap-2 text-slate-300">
          <span>Rot</span>
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            value={rotationDeg}
            onChange={(e) => onRotationChange(Number(e.target.value))}
            className="h-1.5 flex-1 accent-amber-400"
          />
          <span className="w-10 text-right font-mono">{rotationDeg}°</span>
        </label>

        <button
          type="button"
          onClick={onReset}
          className="rounded-md border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 font-medium text-amber-200 hover:bg-amber-500/25"
        >
          Reset
        </button>
        <button
          type="button"
          onClick={onExit}
          className="rounded-md border border-rose-400/50 bg-rose-500/15 px-2.5 py-1 font-medium text-rose-200 hover:bg-rose-500/25"
        >
          {isInAR ? "Exit AR" : "Exit"}
        </button>
      </div>
    </div>
  );
}
