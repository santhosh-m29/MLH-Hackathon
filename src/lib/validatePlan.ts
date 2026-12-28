import { z } from "zod";
import type { FloorPlan, Point2D, WallSegment } from "@/types/plan";

export const DEFAULT_FLOOR_HEIGHT = 3.0;
export const DEFAULT_FLOORS = 1;
export const MAX_COORDINATE_METERS = 200;
export const ENDPOINT_SNAP_METERS = 0.05;

const finiteNumber = (label: string) =>
  z
    .number({ message: `${label} must be a number.` })
    .refine((value) => Number.isFinite(value), `${label} must be a finite number.`);

const coordinateSchema = (label: string) =>
  finiteNumber(label)
    .refine((value) => value >= 0, `${label} must be non-negative (>= 0 m).`)
    .refine(
      (value) => value <= MAX_COORDINATE_METERS,
      `${label} must not exceed ${MAX_COORDINATE_METERS} m.`
    );

const point2DSchema = z.tuple([coordinateSchema("x"), coordinateSchema("y")]);

export const wallSegmentSchema = z
  .object({
    start: point2DSchema,
    end: point2DSchema,
    thickness: finiteNumber("Wall thickness")
      .refine((value) => value > 0, "Wall thickness must be greater than 0 m.")
      .refine(
        (value) => value <= MAX_COORDINATE_METERS,
        `Wall thickness must not exceed ${MAX_COORDINATE_METERS} m.`
      ),
  })
  .strict();

export const floorPlanSchema = z
  .object({
    floorHeight: finiteNumber("floorHeight")
      .refine((value) => value > 0, "floorHeight must be greater than 0 m.")
      .refine(
        (value) => value <= MAX_COORDINATE_METERS,
        `floorHeight must not exceed ${MAX_COORDINATE_METERS} m.`
      ),
    floors: finiteNumber("floors")
      .refine((value) => Number.isInteger(value), "floors must be an integer.")
      .refine((value) => value > 0, "floors must be greater than 0."),
    walls: z.array(wallSegmentSchema),
    warnings: z.array(z.string()),
  })
  .strict();

/**
 * JSON Schema passed to Gemini Interactions API for structured JSON output.
 * Matches FloorPlan exactly: { floorHeight, floors, walls, warnings }.
 */
export const FLOOR_PLAN_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    floorHeight: {
      type: "number",
      description: "Floor-to-floor height in metres. Defaults to 3.0 if unspecified.",
    },
    floors: {
      type: "integer",
      description: "Number of floors. Defaults to 1 if unspecified.",
    },
    walls: {
      type: "array",
      description:
        "Wall segments in metres. Origin is bottom-left outer corner, +x right, +y up. Empty array if no usable scale or not a floor plan.",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          start: {
            type: "array",
            items: { type: "number" },
            minItems: 2,
            maxItems: 2,
            description: "Wall start point [x, y] in metres.",
          },
          end: {
            type: "array",
            items: { type: "number" },
            minItems: 2,
            maxItems: 2,
            description: "Wall end point [x, y] in metres.",
          },
          thickness: {
            type: "number",
            description: "Wall thickness in metres (must be > 0).",
          },
        },
        required: ["start", "end", "thickness"],
      },
    },
    warnings: {
      type: "array",
      items: { type: "string" },
      description:
        "Human-readable warnings for unclear dimensions, assumed thickness, unreadable areas, missing scale, or non-floor-plan images.",
    },
  },
  required: ["floorHeight", "floors", "walls", "warnings"],
} as const;

export interface ValidationResult {
  valid: boolean;
  plan?: FloorPlan;
  errors: string[];
}

function distance2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function roundToMillimetre(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Snap wall endpoints that lie within tolerance metres of each other
 * to a shared anchor coordinate so adjacent walls join cleanly.
 */
function snapWallEndpoints(
  walls: WallSegment[],
  tolerance: number
): WallSegment[] {
  const anchors: Point2D[] = [];

  const snapPoint = (point: Point2D): Point2D => {
    for (const anchor of anchors) {
      if (distance2D(point, anchor) <= tolerance) {
        return [anchor[0], anchor[1]];
      }
    }
    const nextAnchor: Point2D = [
      roundToMillimetre(point[0]),
      roundToMillimetre(point[1]),
    ];
    anchors.push(nextAnchor);
    return [nextAnchor[0], nextAnchor[1]];
  };

  return walls.map((wall) => ({
    start: snapPoint(wall.start),
    end: snapPoint(wall.end),
    thickness: roundToMillimetre(wall.thickness),
  }));
}

export function canOpenPlanInAR(plan: FloorPlan | null | undefined): boolean {
  return Boolean(plan && Array.isArray(plan.walls) && plan.walls.length > 0);
}

export function validatePlan(input: unknown): ValidationResult {
  const parsed = floorPlanSchema.safeParse(input);

  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    });
    return { valid: false, errors };
  }

  const data = parsed.data;
  const errors: string[] = [];

  // Check zero-length walls before snapping.
  data.walls.forEach((wall, index) => {
    if (distance2D(wall.start, wall.end) === 0) {
      errors.push(`walls.${index}: Wall must have non-zero length.`);
    }
  });

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Empty walls are valid only when accompanied by at least one non-empty warning.
  const cleanedWarnings = data.warnings
    .map((warning) => warning.trim())
    .filter((warning) => warning.length > 0);

  if (data.walls.length === 0 && cleanedWarnings.length === 0) {
    return {
      valid: false,
      errors: [
        "walls: Empty walls are only allowed when a warning explains why.",
      ],
    };
  }

  // Snap endpoints within 0.05 m and ensure no wall collapsed to zero length.
  const snappedWalls = snapWallEndpoints(data.walls, ENDPOINT_SNAP_METERS);
  snappedWalls.forEach((wall, index) => {
    if (distance2D(wall.start, wall.end) === 0) {
      errors.push(
        `walls.${index}: Wall length is zero after snapping endpoints within ${ENDPOINT_SNAP_METERS} m.`
      );
    }
  });

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const plan: FloorPlan = {
    floorHeight: data.floorHeight,
    floors: data.floors,
    walls: snappedWalls,
    warnings: cleanedWarnings,
  };

  return { valid: true, plan, errors: [] };
}
