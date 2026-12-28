import { z } from "zod";
import type {
  Opening,
  OpeningType,
  Plan,
  Point2D,
  Room,
  Wall,
  WallType,
} from "@/types/plan";

export const DEFAULT_FLOOR_HEIGHT = 3.0;
export const DEFAULT_FLOORS = 1;
export const DEFAULT_EXTERIOR_THICKNESS = 0.23;
export const DEFAULT_INTERIOR_THICKNESS = 0.115;
export const DEFAULT_DOOR_HEIGHT = 2.1;
export const DEFAULT_DOOR_SILL = 0;
export const DEFAULT_WINDOW_SILL = 0.9;
export const DEFAULT_WINDOW_HEIGHT = 1.2;

export const MAX_METRES = 200;
export const SNAP_TOLERANCE = 0.05;
const EPS = 1e-4;

export interface ValidationResult {
  valid: boolean;
  plan?: Plan;
  errors: string[];
}

const finiteNumberSchema = z
  .number()
  .refine((value) => Number.isFinite(value), "must be a finite number.");

export function canOpenPlanInAR(plan: Plan | null | undefined): boolean {
  return Boolean(plan && Array.isArray(plan.walls) && plan.walls.length > 0);
}

function isValidNumber(value: unknown): value is number {
  return finiteNumberSchema.safeParse(value).success;
}

function checkRange(
  value: unknown,
  label: string,
  errors: string[],
  allowZero = true
): value is number {
  if (!isValidNumber(value)) {
    errors.push(`${label} must be a finite number.`);
    return false;
  }
  if (allowZero ? value < 0 : value <= 0) {
    errors.push(`${label} must be ${allowZero ? "non-negative" : "positive"}.`);
    return false;
  }
  if (value > MAX_METRES) {
    errors.push(`${label} exceeds ${MAX_METRES} m.`);
    return false;
  }
  return true;
}

function dist2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function roundToMillimetre(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function validatePlan(input: unknown): ValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { valid: false, errors: ["Plan must be a JSON object."] };
  }

  const raw = input as Record<string, unknown>;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (Array.isArray(raw.warnings)) {
    for (const item of raw.warnings) {
      if (typeof item === "string" && item.trim().length > 0) {
        warnings.push(item.trim());
      }
    }
  }

  // Floor height
  let floorHeight: number;
  if (raw.floorHeight === undefined || raw.floorHeight === null) {
    floorHeight = DEFAULT_FLOOR_HEIGHT;
    warnings.push(`floorHeight missing; defaulted to ${DEFAULT_FLOOR_HEIGHT} m.`);
  } else if (checkRange(raw.floorHeight, "floorHeight", errors, false)) {
    floorHeight = raw.floorHeight;
  } else {
    floorHeight = DEFAULT_FLOOR_HEIGHT;
  }

  // Floors (must be a positive integer)
  let floors: number;
  if (raw.floors === undefined || raw.floors === null) {
    floors = DEFAULT_FLOORS;
    warnings.push(`floors missing; defaulted to ${DEFAULT_FLOORS}.`);
  } else if (!isValidNumber(raw.floors) || raw.floors < 1 || raw.floors > MAX_METRES) {
    errors.push(`floors must be a finite integer between 1 and ${MAX_METRES}.`);
    floors = DEFAULT_FLOORS;
  } else if (!Number.isInteger(raw.floors)) {
    errors.push("floors must be an integer.");
    floors = DEFAULT_FLOORS;
  } else {
    floors = raw.floors;
  }

  // Walls
  if (!Array.isArray(raw.walls)) {
    errors.push("walls must be an array.");
    return { valid: false, errors };
  }

  if (raw.walls.length === 0) {
    if (errors.length > 0) {
      return { valid: false, errors };
    }
    if (warnings.length === 0) {
      return {
        valid: false,
        errors: [
          "Empty walls are only allowed when a warning explains why.",
        ],
      };
    }
    return {
      valid: true,
      plan: {
        floorHeight,
        floors,
        walls: [],
        openings: [],
        rooms: [],
        warnings,
      },
      errors: [],
    };
  }

  const canonicalPoints: Point2D[] = [];
  const snapPoint = (pt: Point2D): Point2D => {
    for (const existing of canonicalPoints) {
      if (dist2D(pt, existing) <= SNAP_TOLERANCE) {
        return [existing[0], existing[1]];
      }
    }
    const copy: Point2D = [roundToMillimetre(pt[0]), roundToMillimetre(pt[1])];
    canonicalPoints.push(copy);
    return [copy[0], copy[1]];
  };

  const walls: Wall[] = [];
  const seenWallIds = new Set<string>();

  for (let i = 0; i < raw.walls.length; i++) {
    const entry = raw.walls[i];
    if (!entry || typeof entry !== "object") {
      errors.push(`walls[${i}] must be an object.`);
      continue;
    }

    const w = entry as Record<string, unknown>;
    const id =
      typeof w.id === "string" && w.id.trim().length > 0
        ? w.id.trim()
        : `w${i + 1}`;
    if (seenWallIds.has(id)) {
      errors.push(`Duplicate wall id "${id}".`);
      continue;
    }
    seenWallIds.add(id);

    const wallType: WallType = w.type === "interior" ? "interior" : "exterior";
    if (w.type !== "exterior" && w.type !== "interior") {
      warnings.push(`Wall ${id} type missing or invalid; defaulted to exterior.`);
    }

    if (!Array.isArray(w.start) || w.start.length !== 2) {
      errors.push(`Wall ${id} start must be [x, y].`);
      continue;
    }
    if (!Array.isArray(w.end) || w.end.length !== 2) {
      errors.push(`Wall ${id} end must be [x, y].`);
      continue;
    }

    const s0Ok = checkRange(w.start[0], `Wall ${id} start.x`, errors, true);
    const s1Ok = checkRange(w.start[1], `Wall ${id} start.y`, errors, true);
    const e0Ok = checkRange(w.end[0], `Wall ${id} end.x`, errors, true);
    const e1Ok = checkRange(w.end[1], `Wall ${id} end.y`, errors, true);

    let thickness: number;
    if (w.thickness === undefined || w.thickness === null) {
      thickness =
        wallType === "exterior"
          ? DEFAULT_EXTERIOR_THICKNESS
          : DEFAULT_INTERIOR_THICKNESS;
      warnings.push(`Wall ${id} thickness missing; defaulted to ${thickness} m.`);
    } else if (checkRange(w.thickness, `Wall ${id} thickness`, errors, false)) {
      thickness = roundToMillimetre(w.thickness);
    } else {
      thickness = DEFAULT_EXTERIOR_THICKNESS;
    }

    if (!s0Ok || !s1Ok || !e0Ok || !e1Ok) {
      continue;
    }

    const rawStart: Point2D = [w.start[0] as number, w.start[1] as number];
    const rawEnd: Point2D = [w.end[0] as number, w.end[1] as number];
    if (dist2D(rawStart, rawEnd) <= EPS) {
      errors.push(`Wall ${id} has zero length.`);
      continue;
    }

    const snappedStart = snapPoint(rawStart);
    const snappedEnd = snapPoint(rawEnd);

    if (dist2D(snappedStart, snappedEnd) <= EPS) {
      errors.push(
        `Wall ${id} has zero length after snapping endpoints within ${SNAP_TOLERANCE} m.`
      );
      continue;
    }

    walls.push({
      id,
      type: wallType,
      start: snappedStart,
      end: snappedEnd,
      thickness,
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  if (walls.length === 0) {
    return { valid: false, errors: ["Plan must include at least one valid wall."] };
  }

  // Map walls by id + length for opening validation
  const wallMap = new Map<string, { wall: Wall; length: number }>();
  for (const wall of walls) {
    wallMap.set(wall.id, { wall, length: dist2D(wall.start, wall.end) });
  }

  // Openings (drop invalid or overlapping ones with a warning)
  const openings: Opening[] = [];
  const acceptedByWall = new Map<string, Opening[]>();

  if (Array.isArray(raw.openings)) {
    for (let i = 0; i < raw.openings.length; i++) {
      const entry = raw.openings[i];
      if (!entry || typeof entry !== "object") {
        warnings.push(`Dropped openings[${i}]: not an object.`);
        continue;
      }

      const o = entry as Record<string, unknown>;
      const wallId = typeof o.wallId === "string" ? o.wallId.trim() : "";
      const wallInfo = wallMap.get(wallId);
      if (!wallInfo) {
        warnings.push(`Dropped opening ${i + 1}: unknown wallId "${wallId}".`);
        continue;
      }

      if (o.type !== "door" && o.type !== "window") {
        warnings.push(`Dropped opening on ${wallId}: invalid type.`);
        continue;
      }
      const openingType: OpeningType = o.type;

      const offset = o.offset;
      const width = o.width;
      if (
        !isValidNumber(offset) ||
        offset < 0 ||
        offset > MAX_METRES ||
        !isValidNumber(width) ||
        width <= 0 ||
        width > MAX_METRES
      ) {
        warnings.push(
          `Dropped ${openingType} on ${wallId}: invalid offset or width.`
        );
        continue;
      }

      let height: number;
      if (o.height === undefined || o.height === null) {
        height =
          openingType === "door" ? DEFAULT_DOOR_HEIGHT : DEFAULT_WINDOW_HEIGHT;
        warnings.push(
          `${openingType} on ${wallId} height missing; defaulted to ${height} m.`
        );
      } else if (!isValidNumber(o.height) || o.height <= 0 || o.height > MAX_METRES) {
        warnings.push(`Dropped ${openingType} on ${wallId}: invalid height.`);
        continue;
      } else {
        height = o.height;
      }

      let sill: number;
      if (o.sill === undefined || o.sill === null) {
        sill = openingType === "door" ? DEFAULT_DOOR_SILL : DEFAULT_WINDOW_SILL;
        if (openingType === "window") {
          warnings.push(
            `window on ${wallId} sill missing; defaulted to ${sill} m.`
          );
        }
      } else if (!isValidNumber(o.sill) || o.sill < 0 || o.sill > MAX_METRES) {
        warnings.push(`Dropped ${openingType} on ${wallId}: invalid sill.`);
        continue;
      } else {
        sill = o.sill;
      }

      if (offset + width > wallInfo.length + EPS) {
        warnings.push(
          `Dropped ${openingType} on ${wallId}: exceeds wall length (${wallInfo.length.toFixed(2)} m).`
        );
        continue;
      }

      if (sill + height > floorHeight + EPS) {
        warnings.push(
          `Dropped ${openingType} on ${wallId}: exceeds floor height (${floorHeight.toFixed(2)} m).`
        );
        continue;
      }

      const clampedWidth = Math.min(width, wallInfo.length - offset);
      const clampedHeight = Math.min(height, floorHeight - sill);

      const existing = acceptedByWall.get(wallId) ?? [];
      const overlaps = existing.some(
        (other) =>
          offset < other.offset + other.width - EPS &&
          other.offset < offset + clampedWidth - EPS
      );
      if (overlaps) {
        warnings.push(
          `Dropped ${openingType} on ${wallId} at ${offset.toFixed(2)} m: overlaps another opening.`
        );
        continue;
      }

      const accepted: Opening = {
        wallId,
        type: openingType,
        offset,
        width: clampedWidth,
        height: clampedHeight,
        sill,
      };
      existing.push(accepted);
      acceptedByWall.set(wallId, existing);
      openings.push(accepted);
    }
  }

  // Rooms
  const rooms: Room[] = [];
  if (Array.isArray(raw.rooms)) {
    for (let i = 0; i < raw.rooms.length; i++) {
      const entry = raw.rooms[i];
      if (!entry || typeof entry !== "object") continue;
      const r = entry as Record<string, unknown>;
      const name = typeof r.name === "string" ? r.name.trim() : "";
      if (!name || !Array.isArray(r.center) || r.center.length !== 2) {
        warnings.push(`Skipped malformed room entry at index ${i}.`);
        continue;
      }
      const [cx, cy] = r.center;
      if (
        !isValidNumber(cx) ||
        !isValidNumber(cy) ||
        cx < 0 ||
        cy < 0 ||
        cx > MAX_METRES ||
        cy > MAX_METRES
      ) {
        warnings.push(`Skipped room "${name}": center out of bounds.`);
        continue;
      }
      rooms.push({ name, center: [cx, cy] });
    }
  }

  return {
    valid: true,
    plan: {
      floorHeight,
      floors,
      walls,
      openings,
      rooms,
      warnings,
    },
    errors: [],
  };
}
