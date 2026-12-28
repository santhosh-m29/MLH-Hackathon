import * as THREE from "three";

export interface AlignmentTransform {
  position: THREE.Vector3;
  rotationY: number;
}

/**
 * Computes world position and Y-axis rotation so that:
 * - point1 maps to plan origin (0, 0)
 * - point2 defines the direction of the plan's +x axis
 */
export function alignTwoPoints(
  point1: THREE.Vector3,
  point2: THREE.Vector3
): AlignmentTransform {
  const dx = point2.x - point1.x;
  const dz = point2.z - point1.z;
  const rotationY = Math.atan2(-dz, dx);

  return {
    position: point1.clone(),
    rotationY,
  };
}
