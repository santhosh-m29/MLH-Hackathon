import * as THREE from "three";
import type { FloorPlan } from "@/types/plan";

export interface BuiltModel {
  root: THREE.Group;
  floorGroups: THREE.Group[];
}

export function buildModel(plan: FloorPlan): BuiltModel {
  const root = new THREE.Group();
  root.name = "ar-buildvision-model";

  const floorGroups: THREE.Group[] = [];
  for (let floorIndex = 0; floorIndex < plan.floors; floorIndex++) {
    const group = new THREE.Group();
    group.name = `floor-${floorIndex + 1}`;
    root.add(group);
    floorGroups.push(group);
  }

  return { root, floorGroups };
}
