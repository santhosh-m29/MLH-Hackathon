"use client";

interface ARControlsProps {
  floors: number;
  visibleFloors: boolean[];
  onToggleFloor?: (floorIndex: number) => void;
  onResetAlignment?: () => void;
}

export default function ARControls({
  floors,
  visibleFloors,
  onToggleFloor,
  onResetAlignment,
}: ARControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-300 bg-white/90 p-3">
      {Array.from({ length: floors }, (_, index) => (
        <button
          key={index}
          type="button"
          onClick={() => onToggleFloor?.(index)}
          className="rounded border border-neutral-400 px-3 py-1 text-sm"
        >
          Floor {index + 1}: {visibleFloors[index] ?? true ? "On" : "Off"}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onResetAlignment?.()}
        className="rounded border border-neutral-400 px-3 py-1 text-sm"
      >
        Reset Alignment
      </button>
    </div>
  );
}
