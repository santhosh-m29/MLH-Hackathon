import * as THREE from "three";
import type { Opening, Plan, Wall } from "@/types/plan";
import { AR_THEME } from "@/lib/ar/theme";
import { createTextSprite } from "@/lib/ar/labels";

export type ViewMode = "full" | "single" | "walkin";

export interface ViewState {
  mode: ViewMode;
  selectedFloor: number;
  visibleFloors: boolean[];
  builtFloors: number;
  showInterior: boolean;
  showLabels: boolean;
}

export interface FloorBundle {
  index: number;
  group: THREE.Group;
  exterior: THREE.Group;
  interior: THREE.Group;
  openings: THREE.Group;
  exteriorOpenings: THREE.Group;
  interiorOpenings: THREE.Group;
  labels: THREE.Group;
  exteriorFillMaterial: THREE.MeshBasicMaterial;
  exteriorEdgeMaterial: THREE.LineBasicMaterial;
  interiorFillMaterial: THREE.MeshBasicMaterial;
  interiorEdgeMaterial: THREE.LineBasicMaterial;
  slabFillMaterial: THREE.MeshBasicMaterial;
  slabEdgeMaterial: THREE.LineBasicMaterial;
}

export interface PlanBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  depth: number;
  totalHeight: number;
}

export interface BuiltModel {
  root: THREE.Group;
  floorsRoot: THREE.Group;
  buildingLabels: THREE.Group;
  floorBundles: FloorBundle[];
  floorGroups: THREE.Group[];
  bounds: PlanBounds;
  floorHeight: number;
}

const EPS = 1e-4;

export function computePlanBounds(plan: Plan): PlanBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const wall of plan.walls) {
    minX = Math.min(minX, wall.start[0], wall.end[0]);
    maxX = Math.max(maxX, wall.start[0], wall.end[0]);
    minY = Math.min(minY, wall.start[1], wall.end[1]);
    maxY = Math.max(maxY, wall.start[1], wall.end[1]);
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    maxX = 0;
    minY = 0;
    maxY = 0;
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: Math.max(0, maxX - minX),
    depth: Math.max(0, maxY - minY),
    totalHeight: plan.floors * plan.floorHeight,
  };
}

/**
 * Builds one seamless flat wall plane with real cutouts for doors (traced into
 * the outer contour) and windows (punched as Shape holes). Zero internal seams
 * or overlapping translucent cap faces.
 */
function addSeamlessWallFill(
  parent: THREE.Group,
  length: number,
  floorHeight: number,
  sortedOpenings: Opening[],
  fillMaterial: THREE.MeshBasicMaterial
) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);

  // Trace bottom edge, stepping up around floor-level openings (doors)
  let cursor = 0;
  for (const op of sortedOpenings) {
    if (op.sill <= EPS) {
      const x0 = Math.max(cursor, op.offset);
      const x1 = Math.min(length, op.offset + op.width);
      const topY = Math.min(floorHeight - EPS, op.sill + op.height);
      if (x1 - x0 > EPS && topY > EPS) {
        if (x0 > cursor + EPS) {
          shape.lineTo(x0, 0);
        }
        shape.lineTo(x0, topY);
        shape.lineTo(x1, topY);
        shape.lineTo(x1, 0);
        cursor = x1;
      }
    }
  }

  if (cursor < length - EPS) {
    shape.lineTo(length, 0);
  }
  shape.lineTo(length, floorHeight);
  shape.lineTo(0, floorHeight);
  shape.closePath();

  // Punch window openings (sill > 0) as real Shape holes
  for (const op of sortedOpenings) {
    if (op.sill > EPS) {
      const x0 = Math.max(EPS, op.offset);
      const x1 = Math.min(length - EPS, op.offset + op.width);
      const y0 = Math.max(EPS, op.sill);
      const y1 = Math.min(floorHeight - EPS, op.sill + op.height);
      if (x1 - x0 > EPS && y1 - y0 > EPS) {
        const hole = new THREE.Path();
        hole.moveTo(x0, y0);
        hole.lineTo(x1, y0);
        hole.lineTo(x1, y1);
        hole.lineTo(x0, y1);
        hole.closePath();
        shape.holes.push(hole);
      }
    }
  }

  const geo = new THREE.ShapeGeometry(shape);
  const mesh = new THREE.Mesh(geo, fillMaterial);
  parent.add(mesh);
}

/**
 * Draws clean outer perimeter edges for the whole wall with zero internal split seams.
 * Centreline rails meet cleanly at exact shared corner coordinates.
 */
function addWallCleanOutline(
  parent: THREE.Group,
  length: number,
  floorHeight: number,
  sortedOpenings: Opening[],
  edgeMaterial: THREE.LineBasicMaterial,
  drawnVerticalKeys: Set<string>,
  wallStart: [number, number],
  wallEnd: [number, number]
) {
  const positions: number[] = [];

  const pushSeg = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ) => {
    positions.push(ax, ay, az, bx, by, bz);
  };

  // Continuous top edge along wall centreline
  pushSeg(0, floorHeight, 0, length, floorHeight, 0);

  // Bottom edge along solid floor segments only (skip openings touching the floor)
  let floorCursor = 0;
  for (const op of sortedOpenings) {
    if (op.sill <= EPS) {
      if (op.offset > floorCursor + EPS) {
        pushSeg(floorCursor, 0, 0, op.offset, 0, 0);
      }
      floorCursor = Math.max(floorCursor, op.offset + op.width);
    }
  }
  if (floorCursor < length - EPS) {
    pushSeg(floorCursor, 0, 0, length, 0, 0);
  }

  // Deduplicated corner verticals so meeting walls share one crisp edge
  const startKey = `${Math.round(wallStart[0] * 100)},${Math.round(wallStart[1] * 100)}`;
  if (!drawnVerticalKeys.has(startKey)) {
    drawnVerticalKeys.add(startKey);
    pushSeg(0, 0, 0, 0, floorHeight, 0);
  }

  const endKey = `${Math.round(wallEnd[0] * 100)},${Math.round(wallEnd[1] * 100)}`;
  if (!drawnVerticalKeys.has(endKey)) {
    drawnVerticalKeys.add(endKey);
    pushSeg(length, 0, 0, length, floorHeight, 0);
  }

  if (positions.length === 0) return;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  parent.add(new THREE.LineSegments(geo, edgeMaterial));
}

function addDoorVisual(parent: THREE.Group, opening: Opening) {
  const frameMat = new THREE.LineBasicMaterial({
    color: AR_THEME.door.frameColor,
  });

  const x0 = opening.offset;
  const x1 = opening.offset + opening.width;
  const y0 = opening.sill;
  const y1 = opening.sill + opening.height;

  // Clean door jamb & header outline (no swing arc)
  const framePoints = [
    new THREE.Vector3(x0, y0, 0),
    new THREE.Vector3(x0, y1, 0),
    new THREE.Vector3(x1, y1, 0),
    new THREE.Vector3(x1, y0, 0),
  ];
  const frameGeo = new THREE.BufferGeometry().setFromPoints(framePoints);
  parent.add(new THREE.Line(frameGeo, frameMat));
}

function addWindowVisual(parent: THREE.Group, opening: Opening) {
  const x0 = opening.offset;
  const x1 = opening.offset + opening.width;
  const y0 = opening.sill;
  const y1 = opening.sill + opening.height;

  // Clean rectangular window frame outline
  const frameMat = new THREE.LineBasicMaterial({
    color: AR_THEME.window.frameColor,
  });
  const framePoints = [
    new THREE.Vector3(x0, y0, 0),
    new THREE.Vector3(x1, y0, 0),
    new THREE.Vector3(x1, y1, 0),
    new THREE.Vector3(x0, y1, 0),
    new THREE.Vector3(x0, y0, 0),
  ];
  const frameGeo = new THREE.BufferGeometry().setFromPoints(framePoints);
  parent.add(new THREE.Line(frameGeo, frameMat));

  // Translucent 0.10 window pane
  const paneGeo = new THREE.PlaneGeometry(opening.width, opening.height);
  const paneMat = new THREE.MeshBasicMaterial({
    color: AR_THEME.window.paneColor,
    transparent: true,
    opacity: AR_THEME.window.paneOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const pane = new THREE.Mesh(paneGeo, paneMat);
  pane.position.set(x0 + opening.width / 2, y0 + opening.height / 2, 0);
  parent.add(pane);
}

function buildWallWithOpenings(
  wall: Wall,
  wallOpenings: Opening[],
  floorHeight: number,
  fillMaterial: THREE.MeshBasicMaterial,
  edgeMaterial: THREE.LineBasicMaterial,
  wallParent: THREE.Group,
  openingsParent: THREE.Group,
  drawnVerticalKeys: Set<string>
) {
  const start3 = new THREE.Vector3(wall.start[0], 0, -wall.start[1]);
  const end3 = new THREE.Vector3(wall.end[0], 0, -wall.end[1]);
  const dx = end3.x - start3.x;
  const dz = end3.z - start3.z;
  const length = Math.hypot(dx, dz);
  if (length <= EPS) return;

  const angleY = Math.atan2(-dz, dx);

  const wallGroup = new THREE.Group();
  wallGroup.name = `wall-${wall.id}`;
  wallGroup.position.copy(start3);
  wallGroup.rotation.y = angleY;

  const wallOpeningsGroup = new THREE.Group();
  wallOpeningsGroup.name = `openings-${wall.id}`;
  wallOpeningsGroup.position.copy(start3);
  wallOpeningsGroup.rotation.y = angleY;

  const sorted = [...wallOpenings].sort((a, b) => a.offset - b.offset);

  // 1. Single seamless wall fill with real door & window cutouts (no internal seams)
  addSeamlessWallFill(wallGroup, length, floorHeight, sorted, fillMaterial);

  for (const op of sorted) {
    if (op.type === "door") {
      addDoorVisual(wallOpeningsGroup, op);
    } else {
      addWindowVisual(wallOpeningsGroup, op);
    }
  }

  // 2. Single clean outer outline per wall (corners meet cleanly)
  addWallCleanOutline(
    wallGroup,
    length,
    floorHeight,
    sorted,
    edgeMaterial,
    drawnVerticalKeys,
    wall.start,
    wall.end
  );

  wallParent.add(wallGroup);
  if (sorted.length > 0) {
    openingsParent.add(wallOpeningsGroup);
  }
}

export function buildModel(plan: Plan): BuiltModel {
  const root = new THREE.Group();
  root.name = "ar-buildvision-model";

  const floorsRoot = new THREE.Group();
  floorsRoot.name = "floors";
  root.add(floorsRoot);

  // Kept empty so cluttered overlapping dimension labels stay hidden
  const buildingLabels = new THREE.Group();
  buildingLabels.name = "building-labels";
  root.add(buildingLabels);

  const bounds = computePlanBounds(plan);

  const openingsByWall = new Map<string, Opening[]>();
  for (const op of plan.openings) {
    const list = openingsByWall.get(op.wallId) ?? [];
    list.push(op);
    openingsByWall.set(op.wallId, list);
  }

  const floorBundles: FloorBundle[] = [];

  for (let floorIndex = 0; floorIndex < plan.floors; floorIndex++) {
    const floorGroup = new THREE.Group();
    floorGroup.name = `floor-${floorIndex + 1}`;
    floorGroup.position.y = floorIndex * plan.floorHeight;

    const exterior = new THREE.Group();
    exterior.name = "exterior";

    const interior = new THREE.Group();
    interior.name = "interior";

    const openings = new THREE.Group();
    openings.name = "openings";

    const exteriorOpenings = new THREE.Group();
    exteriorOpenings.name = "exterior-openings";
    const interiorOpenings = new THREE.Group();
    interiorOpenings.name = "interior-openings";
    openings.add(exteriorOpenings, interiorOpenings);

    const labels = new THREE.Group();
    labels.name = "labels";

    floorGroup.add(exterior, interior, openings, labels);
    floorsRoot.add(floorGroup);

    const exteriorFillMaterial = new THREE.MeshBasicMaterial({
      color: AR_THEME.exterior.color,
      transparent: true,
      opacity: AR_THEME.exterior.fillOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const exteriorEdgeMaterial = new THREE.LineBasicMaterial({
      color: AR_THEME.exterior.color,
    });

    const interiorFillMaterial = new THREE.MeshBasicMaterial({
      color: AR_THEME.interior.color,
      transparent: true,
      opacity: AR_THEME.interior.fillOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const interiorEdgeMaterial = new THREE.LineBasicMaterial({
      color: AR_THEME.interior.color,
    });

    const slabFillMaterial = new THREE.MeshBasicMaterial({
      color: AR_THEME.slab.color,
      transparent: true,
      opacity: AR_THEME.slab.fillOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const slabEdgeMaterial = new THREE.LineBasicMaterial({
      color: AR_THEME.slab.color,
      transparent: true,
      opacity: AR_THEME.slab.edgeOpacity,
    });

    // Subtle floor slab (no roof)
    if (bounds.width > EPS && bounds.depth > EPS) {
      const slabGeo = new THREE.PlaneGeometry(bounds.width, bounds.depth);
      const slabMesh = new THREE.Mesh(slabGeo, slabFillMaterial);
      slabMesh.rotation.x = -Math.PI / 2;
      slabMesh.position.set(
        bounds.minX + bounds.width / 2,
        0.002,
        -(bounds.minY + bounds.depth / 2)
      );
      exterior.add(slabMesh);

      const slabEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(slabGeo),
        slabEdgeMaterial
      );
      slabEdges.rotation.x = -Math.PI / 2;
      slabEdges.position.copy(slabMesh.position);
      exterior.add(slabEdges);
    }

    const exteriorVerticals = new Set<string>();
    const interiorVerticals = new Set<string>();

    for (const wall of plan.walls) {
      const wallOps = openingsByWall.get(wall.id) ?? [];
      if (wall.type === "exterior") {
        buildWallWithOpenings(
          wall,
          wallOps,
          plan.floorHeight,
          exteriorFillMaterial,
          exteriorEdgeMaterial,
          exterior,
          exteriorOpenings,
          exteriorVerticals
        );
      } else {
        buildWallWithOpenings(
          wall,
          wallOps,
          plan.floorHeight,
          interiorFillMaterial,
          interiorEdgeMaterial,
          interior,
          interiorOpenings,
          interiorVerticals
        );
      }
    }

    // Constant-screen-size room name labels only (no overlapping dimension labels)
    if (typeof document !== "undefined") {
      for (const room of plan.rooms) {
        const sprite = createTextSprite(room.name);
        sprite.position.set(room.center[0], 1.45, -room.center[1]);
        labels.add(sprite);
      }
    }

    floorBundles.push({
      index: floorIndex,
      group: floorGroup,
      exterior,
      interior,
      openings,
      exteriorOpenings,
      interiorOpenings,
      labels,
      exteriorFillMaterial,
      exteriorEdgeMaterial,
      interiorFillMaterial,
      interiorEdgeMaterial,
      slabFillMaterial,
      slabEdgeMaterial,
    });
  }

  return {
    root,
    floorsRoot,
    buildingLabels,
    floorBundles,
    floorGroups: floorBundles.map((b) => b.group),
    bounds,
    floorHeight: plan.floorHeight,
  };
}

export function applyViewState(model: BuiltModel, state: ViewState): void {
  const isWalkIn = state.mode === "walkin";
  const isSingle = state.mode === "single";

  for (const bundle of model.floorBundles) {
    const isBuilt = bundle.index < state.builtFloors;

    if (isWalkIn || isSingle) {
      bundle.group.visible = bundle.index === state.selectedFloor;
      bundle.group.position.y = isWalkIn
        ? 0
        : bundle.index * model.floorHeight;
    } else {
      bundle.group.visible = state.visibleFloors[bundle.index] ?? true;
      bundle.group.position.y = bundle.index * model.floorHeight;
    }

    bundle.interior.visible = state.showInterior;
    bundle.interiorOpenings.visible = state.showInterior;
    bundle.labels.visible = state.showLabels;

    if (isBuilt) {
      bundle.exteriorFillMaterial.color.setHex(AR_THEME.built.color);
      bundle.exteriorFillMaterial.opacity = isWalkIn
        ? AR_THEME.exterior.walkInFillOpacity
        : AR_THEME.built.fillOpacity;
      bundle.exteriorEdgeMaterial.color.setHex(AR_THEME.built.color);

      bundle.interiorFillMaterial.color.setHex(AR_THEME.built.color);
      bundle.interiorFillMaterial.opacity = AR_THEME.built.fillOpacity;
      bundle.interiorEdgeMaterial.color.setHex(AR_THEME.built.color);

      bundle.slabFillMaterial.color.setHex(AR_THEME.slab.builtColor);
      bundle.slabEdgeMaterial.color.setHex(AR_THEME.slab.builtColor);
    } else {
      bundle.exteriorFillMaterial.color.setHex(AR_THEME.exterior.color);
      bundle.exteriorFillMaterial.opacity = isWalkIn
        ? AR_THEME.exterior.walkInFillOpacity
        : AR_THEME.exterior.fillOpacity;
      bundle.exteriorEdgeMaterial.color.setHex(AR_THEME.exterior.color);

      bundle.interiorFillMaterial.color.setHex(AR_THEME.interior.color);
      bundle.interiorFillMaterial.opacity = AR_THEME.interior.fillOpacity;
      bundle.interiorEdgeMaterial.color.setHex(AR_THEME.interior.color);

      bundle.slabFillMaterial.color.setHex(AR_THEME.slab.color);
      bundle.slabEdgeMaterial.color.setHex(AR_THEME.slab.color);
    }
  }

  model.buildingLabels.visible = state.showLabels;
}

export function disposeBuiltModel(model: BuiltModel): void {
  model.root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.LineSegments ||
      obj instanceof THREE.Line
    ) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    } else if (obj instanceof THREE.Sprite) {
      obj.material.map?.dispose();
      obj.material.dispose();
    }
  });
}
