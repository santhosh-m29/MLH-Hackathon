import type { FloorPlan } from "@/types/plan";

export const DEFAULT_FLOOR_HEIGHT = 3.0;
export const DEFAULT_FLOORS = 1;

export interface ValidationResult {
  valid: boolean;
  plan?: FloorPlan;
  errors: string[];
}

export function validatePlan(input: unknown): ValidationResult {
  if (!input || typeof input !== "object") {
    return { valid: false, errors: ["Plan must be a JSON object."] };
  }

  const candidate = input as Partial<FloorPlan>;

  const plan: FloorPlan = {
    floorHeight:
      typeof candidate.floorHeight === "number" && candidate.floorHeight > 0
        ? candidate.floorHeight
        : DEFAULT_FLOOR_HEIGHT,
    floors:
      typeof candidate.floors === "number" && candidate.floors >= 1
        ? Math.floor(candidate.floors)
        : DEFAULT_FLOORS,
    walls: Array.isArray(candidate.walls) ? candidate.walls : [],
    warnings: Array.isArray(candidate.warnings) ? candidate.warnings : [],
  };

  return { valid: true, plan, errors: [] };
}
