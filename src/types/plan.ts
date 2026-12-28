export type Point2D = [number, number];

export interface WallSegment {
  start: Point2D;
  end: Point2D;
  thickness: number;
}

export interface FloorPlan {
  floorHeight: number;
  floors: number;
  walls: WallSegment[];
  warnings: string[];
}

export interface BlueprintRecord {
  id: string;
  user_id: string;
  name: string;
  image_path: string;
  plan_json: FloorPlan;
  created_at: string;
}
