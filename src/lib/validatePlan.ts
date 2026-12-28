import type { ARPlacement, Opening, OpeningType, Plan, Point2D, Room, Wall, WallType } from "@/types/plan";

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
const TJUNCTION_SNAP_TOLERANCE = 0.18;
const MAX_EXTENSION_GAP = 1.5;
const CORNER_SNAP_GAP = 0.6;
const EPS = 1e-4;

export interface FloatingEndpointIssue {
  wallId: string;
  end: "start" | "end";
  point: Point2D;
  nearestWallId?: string;
  nearestDistance?: number;
}

export interface ValidationResult {
  valid: boolean;
  plan?: Plan;
  errors: string[];
}

function isValidNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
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

function roundCoord(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Projects point `p` onto segment `a -> b`, returning the closest point and distance.
 */
function projectOntoSegment(
  p: Point2D,
  a: Point2D,
  b: Point2D
): { point: Point2D; dist: number; t: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= EPS * EPS) {
    return { point: [a[0], a[1]], dist: dist2D(p, a), t: 0 };
  }
  const rawT = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq;
  const t = Math.max(0, Math.min(1, rawT));
  const closest: Point2D = [a[0] + t * dx, a[1] + t * dy];
  return { point: closest, dist: dist2D(p, closest), t };
}

/**
 * Ray-segment intersection: ray starts at `origin` with unit direction `dir` (t > 0),
 * intersecting segment `a -> b` (u in [0, 1]).
 */
function intersectRayWithSegment(
  origin: Point2D,
  dir: Point2D,
  a: Point2D,
  b: Point2D
): { point: Point2D; rayDist: number } | null {
  const sx = b[0] - a[0];
  const sy = b[1] - a[1];
  const denom = dir[0] * sy - dir[1] * sx;
  if (Math.abs(denom) <= 1e-6) return null;

  const qpx = a[0] - origin[0];
  const qpy = a[1] - origin[1];
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dir[1] - qpy * dir[0]) / denom;

  if (t > EPS && u >= -0.02 && u <= 1.02) {
    const clampedU = Math.max(0, Math.min(1, u));
    return {
      point: [
        roundCoord(a[0] + clampedU * sx),
        roundCoord(a[1] + clampedU * sy),
      ],
      rayDist: t,
    };
  }
  return null;
}

/**
 * Inspects every wall endpoint and returns any endpoint that is not connected
 * to at least one other wall within `tolerance` metres.
 */
export function findFloatingWallEndpoints(
  walls: Wall[],
  tolerance = SNAP_TOLERANCE
): FloatingEndpointIssue[] {
  const issues: FloatingEndpointIssue[] = [];

  for (const wall of walls) {
    for (const endKey of ["start", "end"] as const) {
      const pt = wall[endKey];
      let connected = false;
      let nearestWallId: string | undefined;
      let nearestDistance = Infinity;

      for (const other of walls) {
        if (other.id === wall.id) continue;
        const proj = projectOntoSegment(pt, other.start, other.end);
        if (proj.dist <= tolerance) {
          connected = true;
          break;
        }
        if (proj.dist < nearestDistance) {
          nearestDistance = proj.dist;
          nearestWallId = other.id;
        }
      }

      if (!connected) {
        issues.push({
          wallId: wall.id,
          end: endKey,
          point: [pt[0], pt[1]],
          nearestWallId,
          nearestDistance: Number.isFinite(nearestDistance)
            ? roundCoord(nearestDistance)
            : undefined,
        });
      }
    }
  }

  return issues;
}

/**
 * Deterministically connects floating wall endpoints so walls form closed corners
 * and clean T-junctions. Returns a map of `startShift` per wallId (how much a
 * wall's start point was extended backward) so opening offsets stay aligned.
 */
function repairFloatingWallEndpoints(
  walls: Wall[],
  warnings: string[]
): Map<string, number> {
  const startShifts = new Map<string, number>();

  // Pass A: Snap endpoints that are already very close to another wall segment (T-junction)
  for (const wall of walls) {
    for (const endKey of ["start", "end"] as const) {
      const pt = wall[endKey];
      let alreadyConnected = false;
      let bestPoint: Point2D | null = null;
      let bestDist = Infinity;

      for (const other of walls) {
        if (other.id === wall.id) continue;
        const proj = projectOntoSegment(pt, other.start, other.end);
        if (proj.dist <= SNAP_TOLERANCE) {
          alreadyConnected = true;
          break;
        }
        if (proj.dist <= TJUNCTION_SNAP_TOLERANCE && proj.dist < bestDist) {
          bestDist = proj.dist;
          bestPoint = [roundCoord(proj.point[0]), roundCoord(proj.point[1])];
        }
      }

      if (!alreadyConnected && bestPoint) {
        const otherEnd = endKey === "start" ? wall.end : wall.start;
        if (dist2D(bestPoint, otherEnd) > EPS) {
          if (endKey === "start") {
            const oldLen = dist2D(wall.start, wall.end);
            const newLen = dist2D(bestPoint, wall.end);
            startShifts.set(
              wall.id,
              (startShifts.get(wall.id) ?? 0) + (newLen - oldLen)
            );
          }
          wall[endKey] = bestPoint;
          warnings.push(
            `Snapped floating ${wall.id}.${endKey} onto intersecting wall (${bestDist.toFixed(2)} m gap).`
          );
        }
      }
    }
  }

  // Pass B: Extend floating endpoints forward along their wall axis to meet the next wall
  for (const wall of walls) {
    for (const endKey of ["start", "end"] as const) {
      const pt = wall[endKey];
      const otherEnd = endKey === "start" ? wall.end : wall.start;

      // Skip if already connected
      const isConnected = walls.some(
        (other) =>
          other.id !== wall.id &&
          projectOntoSegment(pt, other.start, other.end).dist <= SNAP_TOLERANCE
      );
      if (isConnected) continue;

      const len = dist2D(otherEnd, pt);
      if (len <= EPS) continue;
      // Unit direction pointing outward from the floating endpoint
      const dir: Point2D = [(pt[0] - otherEnd[0]) / len, (pt[1] - otherEnd[1]) / len];

      let bestHit: { point: Point2D; rayDist: number; targetId: string } | null = null;
      for (const other of walls) {
        if (other.id === wall.id) continue;
        const hit = intersectRayWithSegment(pt, dir, other.start, other.end);
        if (
          hit &&
          hit.rayDist <= MAX_EXTENSION_GAP &&
          (!bestHit || hit.rayDist < bestHit.rayDist)
        ) {
          bestHit = { ...hit, targetId: other.id };
        }
      }

      if (bestHit) {
        if (endKey === "start") {
          startShifts.set(
            wall.id,
            (startShifts.get(wall.id) ?? 0) + bestHit.rayDist
          );
        }
        wall[endKey] = bestHit.point;
        warnings.push(
          `Extended floating ${wall.id}.${endKey} by ${bestHit.rayDist.toFixed(2)} m to connect with ${bestHit.targetId}.`
        );
      }
    }
  }

  // Pass C: Snap remaining pairs of nearby floating endpoints into a clean corner
  const remaining = findFloatingWallEndpoints(walls, SNAP_TOLERANCE);
  for (let i = 0; i < remaining.length; i++) {
    const a = remaining[i];
    const wallA = walls.find((w) => w.id === a.wallId);
    if (!wallA) continue;
    const ptA = wallA[a.end];

    // Re-check if already connected by an earlier pair
    if (
      walls.some(
        (o) =>
          o.id !== wallA.id &&
          projectOntoSegment(ptA, o.start, o.end).dist <= SNAP_TOLERANCE
      )
    ) {
      continue;
    }

    let bestMatch: { wall: Wall; end: "start" | "end"; dist: number } | null = null;
    for (let j = i + 1; j < remaining.length; j++) {
      const b = remaining[j];
      if (b.wallId === a.wallId) continue;
      const wallB = walls.find((w) => w.id === b.wallId);
      if (!wallB) continue;
      const d = dist2D(ptA, wallB[b.end]);
      if (d <= CORNER_SNAP_GAP && (!bestMatch || d < bestMatch.dist)) {
        bestMatch = { wall: wallB, end: b.end, dist: d };
      }
    }

    if (bestMatch) {
      const mid: Point2D = [
        roundCoord((ptA[0] + bestMatch.wall[bestMatch.end][0]) / 2),
        roundCoord((ptA[1] + bestMatch.wall[bestMatch.end][1]) / 2),
      ];
      wallA[a.end] = mid;
      bestMatch.wall[bestMatch.end] = [mid[0], mid[1]];
      warnings.push(
        `Connected floating corner between ${wallA.id}.${a.end} and ${bestMatch.wall.id}.${bestMatch.end} (${bestMatch.dist.toFixed(2)} m gap).`
      );
    }
  }

  return startShifts;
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

  // Floors
  let floors: number;
  if (raw.floors === undefined || raw.floors === null) {
    floors = DEFAULT_FLOORS;
    warnings.push(`floors missing; defaulted to ${DEFAULT_FLOORS}.`);
  } else if (!isValidNumber(raw.floors) || raw.floors < 1 || raw.floors > MAX_METRES) {
    errors.push(`floors must be a finite number between 1 and ${MAX_METRES}.`);
    floors = DEFAULT_FLOORS;
  } else if (!Number.isInteger(raw.floors)) {
    floors = Math.round(raw.floors);
    warnings.push(`floors rounded to ${floors}.`);
  } else {
    floors = raw.floors;
  }

  // Walls
  if (!Array.isArray(raw.walls) || raw.walls.length === 0) {
    errors.push("Plan must include at least one wall.");
    return { valid: false, errors };
  }

  const canonicalPoints: Point2D[] = [];
  const snapPoint = (pt: Point2D): Point2D => {
    for (const existing of canonicalPoints) {
      if (dist2D(pt, existing) <= SNAP_TOLERANCE) {
        return [existing[0], existing[1]];
      }
    }
    const copy: Point2D = [pt[0], pt[1]];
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
      typeof w.id === "string" && w.id.trim().length > 0 ? w.id.trim() : `w${i + 1}`;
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
      thickness = w.thickness;
    } else {
      thickness = DEFAULT_EXTERIOR_THICKNESS;
    }

    if (!s0Ok || !s1Ok || !e0Ok || !e1Ok) {
      continue;
    }

    const snappedStart = snapPoint([w.start[0] as number, w.start[1] as number]);
    const snappedEnd = snapPoint([w.end[0] as number, w.end[1] as number]);

    if (dist2D(snappedStart, snappedEnd) <= EPS) {
      errors.push(`Wall ${id} has zero length.`);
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

  // Proofread & repair floating wall endpoints so walls connect cleanly
  const startShifts = repairFloatingWallEndpoints(walls, warnings);

  // Map walls by id + length and find T-junction positions along each wall
  const wallMap = new Map<
    string,
    { wall: Wall; length: number; junctions: { pos: number; halfThick: number }[] }
  >();
  for (const wall of walls) {
    const length = dist2D(wall.start, wall.end);
    const ux = (wall.end[0] - wall.start[0]) / length;
    const uy = (wall.end[1] - wall.start[1]) / length;
    const junctions: { pos: number; halfThick: number }[] = [];

    for (const other of walls) {
      if (other.id === wall.id) continue;
      for (const pt of [other.start, other.end]) {
        const vx = pt[0] - wall.start[0];
        const vy = pt[1] - wall.start[1];
        const proj = vx * ux + vy * uy;
        const perp = Math.abs(vx * -uy + vy * ux);
        if (
          perp <= SNAP_TOLERANCE + other.thickness * 0.5 &&
          proj > SNAP_TOLERANCE &&
          proj < length - SNAP_TOLERANCE
        ) {
          junctions.push({ pos: proj, halfThick: other.thickness * 0.5 + 0.02 });
        }
      }
    }

    wallMap.set(wall.id, { wall, length, junctions });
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

      const rawOffset = o.offset;
      const width = o.width;
      if (
        !isValidNumber(rawOffset) ||
        rawOffset < 0 ||
        rawOffset > MAX_METRES ||
        !isValidNumber(width) ||
        width <= 0 ||
        width > MAX_METRES
      ) {
        warnings.push(
          `Dropped ${openingType} on ${wallId}: invalid offset or width.`
        );
        continue;
      }
      const offset = Math.max(0, rawOffset + (startShifts.get(wallId) ?? 0));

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

      let adjustedOffset = offset;
      const clampedWidth = Math.min(width, wallInfo.length - adjustedOffset);
      const clampedHeight = Math.min(height, floorHeight - sill);

      // Avoid T-junction collisions where another wall meets this host wall
      const hitJunction = wallInfo.junctions.find(
        (j) =>
          adjustedOffset < j.pos + j.halfThick &&
          adjustedOffset + clampedWidth > j.pos - j.halfThick
      );
      if (hitJunction) {
        // Compute clear spans along this wall separated by junctions
        const sortedJ = [...wallInfo.junctions].sort((a, b) => a.pos - b.pos);
        const spans: [number, number][] = [];
        let spanStart = 0;
        for (const j of sortedJ) {
          spans.push([spanStart, Math.max(spanStart, j.pos - j.halfThick)]);
          spanStart = Math.min(wallInfo.length, j.pos + j.halfThick);
        }
        spans.push([spanStart, wallInfo.length]);

        const origCenter = adjustedOffset + clampedWidth / 2;
        let bestOffset: number | null = null;
        let bestShift = Infinity;
        for (const [s0, s1] of spans) {
          if (s1 - s0 + EPS < clampedWidth) continue;
          const candidate = Math.min(
            Math.max(adjustedOffset, s0),
            s1 - clampedWidth
          );
          const shift = Math.abs(candidate + clampedWidth / 2 - origCenter);
          if (shift < bestShift) {
            bestShift = shift;
            bestOffset = candidate;
          }
        }

        if (bestOffset !== null && bestShift <= 0.75) {
          warnings.push(
            `Adjusted ${openingType} on ${wallId} offset from ${adjustedOffset.toFixed(2)} m to ${bestOffset.toFixed(2)} m to clear an intersecting wall.`
          );
          adjustedOffset = Number(bestOffset.toFixed(3));
        } else {
          warnings.push(
            `Dropped ${openingType} on ${wallId} at ${offset.toFixed(2)} m: intersects a perpendicular wall.`
          );
          continue;
        }
      }

      const existing = acceptedByWall.get(wallId) ?? [];
      const overlaps = existing.some(
        (other) =>
          adjustedOffset < other.offset + other.width - EPS &&
          other.offset < adjustedOffset + clampedWidth - EPS
      );
      if (overlaps) {
        warnings.push(
          `Dropped ${openingType} on ${wallId} at ${adjustedOffset.toFixed(2)} m: overlaps another opening.`
        );
        continue;
      }

      const accepted: Opening = {
        wallId,
        type: openingType,
        offset: adjustedOffset,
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

  // Preserve saved GPS AR placement if valid
  let arPlacement: ARPlacement | undefined;
  if (raw.arPlacement && typeof raw.arPlacement === "object") {
    const p = raw.arPlacement as Record<string, unknown>;
    if (
      isValidNumber(p.lat) &&
      isValidNumber(p.lng) &&
      isValidNumber(p.headingDeg)
    ) {
      arPlacement = {
        lat: p.lat,
        lng: p.lng,
        headingDeg: p.headingDeg,
        scale: isValidNumber(p.scale) && p.scale > 0 ? p.scale : undefined,
        accuracy: isValidNumber(p.accuracy) ? p.accuracy : undefined,
        savedAt:
          typeof p.savedAt === "string" ? p.savedAt : new Date().toISOString(),
      };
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
      ...(arPlacement ? { arPlacement } : {}),
    },
    errors: [],
  };
}
