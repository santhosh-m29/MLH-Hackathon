export type Point2D = [number, number];

export type WallType = "exterior" | "interior";
export type OpeningType = "door" | "window";

export interface Wall {
  id: string;
  type: WallType;
  start: Point2D;
  end: Point2D;
  thickness: number;
}

export interface Opening {
  wallId: string;
  type: OpeningType;
  offset: number;
  width: number;
  height: number;
  sill: number;
}

export interface Room {
  name: string;
  center: Point2D;
}

export interface ARPlacement {
  lat: number;
  lng: number;
  headingDeg: number;
  scale?: number;
  accuracy?: number;
  savedAt: string;
}

export interface Plan {
  floorHeight: number;
  floors: number;
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  warnings: string[];
  arPlacement?: ARPlacement;
}

// Backward-compatible types for UI components
export interface WallSegment {
  id?: string;
  type?: WallType;
  start: Point2D;
  end: Point2D;
  thickness: number;
}

export interface FloorPlan {
  floorHeight: number;
  floors: number;
  walls: WallSegment[];
  openings?: Opening[];
  rooms?: Room[];
  warnings: string[];
}

export interface BlueprintRecord {
  id: string;
  user_id: string;
  name: string;
  image_path: string;
  plan?: Plan | FloorPlan;
  plan_json?: FloorPlan;
  created_at: string;
}
