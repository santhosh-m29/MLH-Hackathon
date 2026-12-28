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

export interface Plan {
  floorHeight: number;
  floors: number;
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  warnings: string[];
}

// Backward-compatible aliases for existing UI components
export type WallSegment = Wall;
export type FloorPlan = Plan;

export interface BlueprintRecord {
  id: string;
  user_id: string;
  name: string;
  image_path: string;
  plan: Plan;
  plan_json?: Plan;
  created_at: string;
}
