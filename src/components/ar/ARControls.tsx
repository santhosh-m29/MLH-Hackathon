"use client";

import { useEffect, useRef, useState } from "react";
import type { ViewMode } from "@/lib/ar/buildModel";

export interface ARControlsProps {
  floors: number;
  mode: ViewMode;
  selectedFloor: number;
  visibleFloors: boolean[];
  showInterior: boolean;
  showLabels: boolean;
  zoomPercent: number;
  arRotationDeg: number;
  isInAR: boolean;
  isPositioning: boolean;
  onModeChange: (mode: ViewMode) => void;
  onSelectFloor: (floorIndex: number) => void;
  onToggleFloor: (floorIndex: number) => void;
  onToggleInterior: () => void;
  onToggleLabels: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onARRotationChange: (deg: number) => void;
  onNudge: (dx: number, dz: number) => void;
  onPlace: () => void;
  onReset: () => void;
  onExit: () => void;
}

function ToggleSwitch({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="inline-flex min-h-[44px] items-center gap-2.5 rounded-full px-2 text-sm font-medium text-[#EAF2FB] transition hover:bg-white/5"
    >
      <span>{label}</span>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-[#EF9F27]" : "bg-[#EAF2FB]/20"
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-[#EAF2FB] shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0.5"
          }`}
        />
      </span>
    </button>
  );
}

export default function ARControls({
  floors,
  mode,
  selectedFloor,
  visibleFloors,
  showInterior,
  showLabels,
  zoomPercent,
  arRotationDeg,
  isInAR,
  isPositioning,
  onModeChange,
  onSelectFloor,
  onToggleFloor,
  onToggleInterior,
  onToggleLabels,
  onZoomIn,
  onZoomOut,
  onARRotationChange,
  onNudge,
  onPlace,
  onReset,
  onExit,
}: ARControlsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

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
    { id: "full", label: "Full building" },
    { id: "walkin", label: "Walk-in" },
  ];

  const activeModeLabel =
    modes.find((m) => m.id === mode)?.label ?? "Full building";

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto flex w-full max-w-3xl flex-col gap-2 font-sans text-sm text-[#EAF2FB]"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      {/* Always-visible AR Adjustment Bar before placing (Move, Zoom, Rotate, Place) */}
      {isInAR && isPositioning ? (
        <div className="rounded-2xl border border-[#EAF2FB]/15 bg-[#132033]/92 p-3 shadow-2xl backdrop-blur-md">
          <div className="flex flex-col gap-2.5">
            {/* Row 1: Move arrows + Zoom controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-full border border-[#EAF2FB]/15 bg-[#0B1420]/75 p-0.5">
                <button
                  type="button"
                  aria-label="Move left"
                  onClick={() => onNudge(-0.25, 0)}
                  className="inline-flex min-h-[44px] min-w-[40px] items-center justify-center rounded-full text-base text-[#EAF2FB] hover:bg-white/10"
                >
                  ←
                </button>
                <button
                  type="button"
                  aria-label="Move forward"
                  onClick={() => onNudge(0, -0.25)}
                  className="inline-flex min-h-[44px] min-w-[40px] items-center justify-center rounded-full text-base text-[#EAF2FB] hover:bg-white/10"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label="Move backward"
                  onClick={() => onNudge(0, 0.25)}
                  className="inline-flex min-h-[44px] min-w-[40px] items-center justify-center rounded-full text-base text-[#EAF2FB] hover:bg-white/10"
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label="Move right"
                  onClick={() => onNudge(0.25, 0)}
                  className="inline-flex min-h-[44px] min-w-[40px] items-center justify-center rounded-full text-base text-[#EAF2FB] hover:bg-white/10"
                >
                  →
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-sm text-[#EAF2FB]/80">Zoom</span>
                <div className="inline-flex items-center rounded-full border border-[#EAF2FB]/15 bg-[#0B1420]/75 p-0.5">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={onZoomOut}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-lg font-medium text-[#EAF2FB] hover:bg-white/10"
                  >
                    −
                  </button>
                  <span className="min-w-[46px] text-center text-sm font-medium tabular-nums">
                    {zoomPercent}%
                  </span>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={onZoomIn}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-lg font-medium text-[#EAF2FB] hover:bg-white/10"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Row 2: Rotate slider + Place button */}
            <div className="flex items-center gap-2.5">
              <label className="flex min-h-[44px] flex-1 items-center gap-2 text-sm text-[#EAF2FB]">
                <span className="text-[#EAF2FB]/80">Rotate</span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={arRotationDeg}
                  onChange={(e) => onARRotationChange(Number(e.target.value))}
                  className="h-2 flex-1 cursor-pointer accent-[#EF9F27]"
                />
                <span className="w-10 text-right text-sm tabular-nums text-[#EAF2FB]/85">
                  {arRotationDeg}°
                </span>
              </label>

              <button
                type="button"
                onClick={onPlace}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-[#EF9F27] px-5 text-sm font-semibold text-[#0B1420] shadow transition hover:brightness-105"
              >
                Place
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Secondary Controls Panel (Mode, Floors, Interior, Labels, 3D Zoom / AR Reposition & Exit) */}
      <div className="rounded-2xl border border-[#EAF2FB]/15 bg-[#132033]/92 shadow-2xl backdrop-blur-md">
        {/* Mobile collapsible sheet header (< md) */}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 md:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            className="flex min-h-[44px] flex-1 items-center justify-between gap-2 rounded-xl px-2 text-left text-sm font-medium text-[#EAF2FB]"
          >
            <span className="flex items-center gap-2">
              <span className="inline-block h-1.5 w-7 rounded-full bg-[#EAF2FB]/35" />
              <span>Controls · {activeModeLabel}</span>
            </span>
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="currentColor"
              className={`h-5 w-5 text-[#EAF2FB]/75 transition-transform ${
                mobileOpen ? "rotate-180" : ""
              }`}
            >
              <path
                fillRule="evenodd"
                d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                clipRule="evenodd"
              />
            </svg>
          </button>

          {isInAR && !isPositioning ? (
            <button
              type="button"
              onClick={onReset}
              className="min-h-[44px] rounded-xl border border-[#EF9F27]/50 bg-[#EF9F27]/15 px-3 text-sm font-medium text-[#EF9F27]"
            >
              Reposition
            </button>
          ) : null}

          {isInAR ? (
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] rounded-xl border border-[#EAF2FB]/20 px-3 text-sm font-medium text-[#EAF2FB] hover:bg-white/10"
            >
              Exit
            </button>
          ) : null}
        </div>

        {/* Main controls body: always visible on md+, collapsible on mobile */}
        <div
          className={`${
            mobileOpen ? "block" : "hidden"
          } max-h-[50vh] overflow-y-auto border-t border-[#EAF2FB]/10 px-3.5 py-3 md:block md:max-h-none md:border-t-0 md:px-4 md:py-3`}
        >
          <div className="flex flex-col gap-3">
            {/* Row 1: Segmented mode + Floor chips */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div
                role="tablist"
                aria-label="View mode"
                className="inline-flex rounded-full border border-[#EAF2FB]/15 bg-[#0B1420]/70 p-1"
              >
                {modes.map((m) => {
                  const isActive = mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => onModeChange(m.id)}
                      className={`min-h-[44px] rounded-full px-4 text-sm font-medium transition md:min-h-[36px] ${
                        isActive
                          ? "bg-[#EF9F27] text-[#0B1420]"
                          : "text-[#EAF2FB]/80 hover:text-[#EAF2FB]"
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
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
                        mode === "full"
                          ? onToggleFloor(index)
                          : onSelectFloor(index)
                      }
                      className={`min-h-[44px] rounded-full border px-3.5 text-sm font-medium transition md:min-h-[36px] ${
                        active
                          ? "border-[#378ADD] bg-[#378ADD]/25 text-[#EAF2FB]"
                          : "border-[#EAF2FB]/15 bg-[#0B1420]/50 text-[#EAF2FB]/65 hover:text-[#EAF2FB]"
                      }`}
                    >
                      Floor {index + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 2: Switches + Zoom (3D) or Reposition/Exit (AR desktop) */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAF2FB]/10 pt-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <ToggleSwitch
                  label="Interior"
                  checked={showInterior}
                  onToggle={onToggleInterior}
                />
                <ToggleSwitch
                  label="Labels"
                  checked={showLabels}
                  onToggle={onToggleLabels}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {!isInAR ? (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-[#EAF2FB]/80">Zoom</span>
                    <div className="inline-flex items-center rounded-full border border-[#EAF2FB]/15 bg-[#0B1420]/70 p-0.5">
                      <button
                        type="button"
                        aria-label="Zoom out"
                        onClick={onZoomOut}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-lg font-medium text-[#EAF2FB] transition hover:bg-white/10 md:min-h-[36px] md:min-w-[36px]"
                      >
                        −
                      </button>
                      <span className="min-w-[48px] text-center text-sm font-medium tabular-nums text-[#EAF2FB]/90">
                        {zoomPercent}%
                      </span>
                      <button
                        type="button"
                        aria-label="Zoom in"
                        onClick={onZoomIn}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-lg font-medium text-[#EAF2FB] transition hover:bg-white/10 md:min-h-[36px] md:min-w-[36px]"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="hidden items-center gap-2 md:flex">
                    {!isPositioning ? (
                      <button
                        type="button"
                        onClick={onReset}
                        className="min-h-[38px] rounded-full border border-[#EF9F27]/50 bg-[#EF9F27]/15 px-4 text-sm font-medium text-[#EF9F27] transition hover:bg-[#EF9F27]/25"
                      >
                        Reposition
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={onExit}
                      className="min-h-[38px] rounded-full border border-[#EAF2FB]/20 bg-[#0B1420]/70 px-4 text-sm font-medium text-[#EAF2FB] transition hover:bg-white/10"
                    >
                      Exit AR
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
