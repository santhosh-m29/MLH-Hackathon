import * as THREE from "three";

export const MIN_ALIGNMENT_DISTANCE_M = 0.3;

export interface AlignmentTransform {
  position: THREE.Vector3;
  rotationY: number;
  distance: number;
}

/**
 * Computes world position and Y-axis rotation so that:
 * - point1 maps to plan origin (0, 0)
 * - point2 defines the direction of the plan's +x axis
 * - points must be at least 0.3 m apart horizontally
 * - model stays level (rotation around vertical Y axis only)
 */
export function alignTwoPoints(
  point1: THREE.Vector3,
  point2: THREE.Vector3
): AlignmentTransform | null {
  const dx = point2.x - point1.x;
  const dz = point2.z - point1.z;
  const distance = Math.hypot(dx, dz);

  if (!Number.isFinite(distance) || distance < MIN_ALIGNMENT_DISTANCE_M) {
    return null;
  }

  const rotationY = Math.atan2(-dz, dx);

  return {
    position: new THREE.Vector3(point1.x, point1.y, point1.z),
    rotationY,
    distance,
  };
}
