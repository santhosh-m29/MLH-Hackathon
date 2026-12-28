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

function addWallBoxPiece(
  parent: THREE.Group,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  thickness: number,
  fillMaterial: THREE.MeshBasicMaterial,
  edgeMaterial: THREE.LineBasicMaterial
) {
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= EPS || h <= EPS) return;

  const geo = new THREE.BoxGeometry(w, h, thickness);
  const mesh = new THREE.Mesh(geo, fillMaterial);
  mesh.position.set(x0 + w / 2, y0 + h / 2, 0);
  parent.add(mesh);

  const edgesGeo = new THREE.EdgesGeometry(geo);
  const edges = new THREE.LineSegments(edgesGeo, edgeMaterial);
  edges.position.copy(mesh.position);
  parent.add(edges);
}

function addDoorVisual(parent: THREE.Group, opening: Opening) {
  const frameMat = new THREE.LineBasicMaterial({
    color: AR_THEME.door.frameColor,
  });

  const x0 = opening.offset;
  const x1 = opening.offset + opening.width;
  const y0 = opening.sill;
  const y1 = opening.sill + opening.height;

  // Door jambs + header outline (left, top, right)
  const framePoints = [
    new THREE.Vector3(x0, y0, 0),
    new THREE.Vector3(x0, y1, 0),
    new THREE.Vector3(x1, y1, 0),
    new THREE.Vector3(x1, y0, 0),
  ];
  const frameGeo = new THREE.BufferGeometry().setFromPoints(framePoints);
  parent.add(new THREE.Line(frameGeo, frameMat));

  // Floor swing arc: hinge at offset end (x0), 90 deg arc in local +Z direction (illustrative)
  const segments = AR_THEME.door.swingSegments;
  const arcPoints: THREE.Vector3[] = [];
  const arcY = 0.015;
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * (Math.PI / 2);
    arcPoints.push(
      new THREE.Vector3(
        x0 + Math.cos(theta) * opening.width,
        arcY,
        Math.sin(theta) * opening.width
      )
    );
  }
  const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPoints);
  parent.add(new THREE.Line(arcGeo, frameMat));

  // Open door leaf line from hinge to end of arc
  const leafPoints = [
    new THREE.Vector3(x0, arcY, 0),
    new THREE.Vector3(x0, arcY, opening.width),
  ];
  const leafGeo = new THREE.BufferGeometry().setFromPoints(leafPoints);
  parent.add(new THREE.Line(leafGeo, frameMat));
}

function addWindowVisual(parent: THREE.Group, opening: Opening) {
  const x0 = opening.offset;
  const x1 = opening.offset + opening.width;
  const y0 = opening.sill;
  const y1 = opening.sill + opening.height;

  // Window frame outline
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
  openingsParent: THREE.Group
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

  let cursor = 0;
  for (const op of sorted) {
    // Left side piece before opening
    if (op.offset > cursor + EPS) {
      addWallBoxPiece(
        wallGroup,
        cursor,
        op.offset,
        0,
        floorHeight,
        wall.thickness,
        fillMaterial,
        edgeMaterial
      );
    }

    // Piece above opening (lintel)
    const opTop = op.sill + op.height;
    if (opTop < floorHeight - EPS) {
      addWallBoxPiece(
        wallGroup,
        op.offset,
        op.offset + op.width,
        opTop,
        floorHeight,
        wall.thickness,
        fillMaterial,
        edgeMaterial
      );
    }

    // Piece below opening (window sill wall)
    if (op.sill > EPS) {
      addWallBoxPiece(
        wallGroup,
        op.offset,
        op.offset + op.width,
        0,
        op.sill,
        wall.thickness,
        fillMaterial,
        edgeMaterial
      );
    }

    // Opening frame / swing / pane
    if (op.type === "door") {
      addDoorVisual(wallOpeningsGroup, op);
    } else {
      addWindowVisual(wallOpeningsGroup, op);
    }

    cursor = op.offset + op.width;
  }

  // Remaining wall piece after last opening
  if (cursor < length - EPS) {
    addWallBoxPiece(
      wallGroup,
      cursor,
      length,
      0,
      floorHeight,
      wall.thickness,
      fillMaterial,
      edgeMaterial
    );
  }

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

  const buildingLabels = new THREE.Group();
  buildingLabels.name = "building-labels";
  root.add(buildingLabels);

  const bounds = computePlanBounds(plan);

  // Group openings by wallId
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

    // Unlit materials per floor so built/planned/walk-in styles can update cleanly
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

    // Floor slab (outline + 0.06 fill at each level, no roof)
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

    // Build walls with real opening gaps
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
          exteriorOpenings
        );
      } else {
        buildWallWithOpenings(
          wall,
          wallOps,
          plan.floorHeight,
          interiorFillMaterial,
          interiorEdgeMaterial,
          interior,
          interiorOpenings
        );
      }
    }

    // Labels: room names + floor number (only create sprites in browser environment)
    if (typeof document !== "undefined") {
      for (const room of plan.rooms) {
        const sprite = createTextSprite(room.name);
        sprite.position.set(room.center[0], 1.4, -room.center[1]);
        labels.add(sprite);
      }

      const floorLabel = createTextSprite(`Floor ${floorIndex + 1}`);
      floorLabel.position.set(
        bounds.minX - 0.45,
        plan.floorHeight * 0.5,
        -bounds.minY
      );
      labels.add(floorLabel);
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

  // Overall width, depth, height labels
  if (typeof document !== "undefined" && bounds.width > EPS && bounds.depth > EPS) {
    const widthLabel = createTextSprite(`W: ${bounds.width.toFixed(1)} m`);
    widthLabel.position.set(
      bounds.minX + bounds.width / 2,
      0.25,
      -bounds.minY + 0.45
    );
    buildingLabels.add(widthLabel);

    const depthLabel = createTextSprite(`D: ${bounds.depth.toFixed(1)} m`);
    depthLabel.position.set(
      bounds.maxX + 0.55,
      0.25,
      -(bounds.minY + bounds.depth / 2)
    );
    buildingLabels.add(depthLabel);

    const heightLabel = createTextSprite(`H: ${bounds.totalHeight.toFixed(1)} m`);
    heightLabel.position.set(
      bounds.maxX + 0.55,
      bounds.totalHeight / 2,
      -bounds.minY
    );
    buildingLabels.add(heightLabel);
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

    // Visibility & vertical position by mode
    if (isWalkIn || isSingle) {
      bundle.group.visible = bundle.index === state.selectedFloor;
      bundle.group.position.y = isWalkIn
        ? 0
        : bundle.index * model.floorHeight;
    } else {
      bundle.group.visible = state.visibleFloors[bundle.index] ?? true;
      bundle.group.position.y = bundle.index * model.floorHeight;
    }

    // Interior & labels toggles
    bundle.interior.visible = state.showInterior;
    bundle.interiorOpenings.visible = state.showInterior;
    bundle.labels.visible = state.showLabels;

    // Material styling: built vs planned vs walk-in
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
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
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
