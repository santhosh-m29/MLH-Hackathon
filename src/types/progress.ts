export const PROGRESS_STAGES = [
  "excavation",
  "foundation",
  "plinth",
  "columns",
  "masonry",
  "slab",
  "plastering",
  "services",
  "flooring",
  "painting",
  "finishing",
  "unclear",
] as const;

export type ProgressStage = (typeof PROGRESS_STAGES)[number];

export type ConfidenceLevel = "high" | "medium" | "low";

export type CementType = "opc" | "other" | "not_sure";

export interface GeminiProgressAnalysis {
  stage: ProgressStage;
  confidence: ConfidenceLevel;
  completed: string[];
  inProgress: string[];
  notVisible: string[];
  evidence: string[];
  safetyObservations: string[];
}

export interface TimingItem {
  activity: string;
  waitingPeriod: string;
  earliestDate: string | null;
  daysRemaining: number | null;
  source: string;
  note?: string;
}

export interface ProgressReport {
  analysis: GeminiProgressAnalysis;
  stageLabel: string;
  summaryLine: string;
  nextActivities: string[];
  checksBeforeStarting: string[];
  timings: TimingItem[];
  cementNote: string | null;
  disclaimer: string;
}

export interface PlanSummaryForProgress {
  name?: string;
  floors: number;
  floorHeight: number;
  wallCount: number;
  roomNames: string[];
}
