import type {
  CementType,
  GeminiProgressAnalysis,
  ProgressReport,
  ProgressStage,
  TimingItem,
} from "@/types/progress";

export const SITE_PROGRESS_DISCLAIMER =
  "AI estimate from one photo. Confirm with a qualified site engineer before starting or removing any structural work.";

interface RuleTimingSpec {
  activity: string;
  /** Numeric minimum days for OPC (>= 15 C, good curing) when IS 456 specifies an exact day minimum. */
  opcMinDays: number | null;
  waitingPeriodText: string;
  source: string;
  structuralConcrete: boolean;
}

interface StageRule {
  label: string;
  nextActivities: string[];
  checksBeforeStarting: string[];
  timings: RuleTimingSpec[];
}

const IS_456_CURING = "IS 456:2000, Cl. 13.5.1 (OPC, ≥ 15 °C, good curing)";
const IS_456_FORMWORK = "IS 456:2000, Cl. 11.3.1 (OPC, ≥ 15 °C, good curing)";
const ENGINEER_CONFIRM = "To be confirmed by engineer";

const STAGE_RULES: Record<ProgressStage, StageRule> = {
  excavation: {
    label: "Excavation",
    nextActivities: [
      "PCC levelling course",
      "Foundation reinforcement and concreting",
    ],
    checksBeforeStarting: [
      "Confirm excavation depth, strata bearing capacity, and trench shoring with the site engineer.",
      "Verify layout dimensions and dewatering before placing PCC.",
    ],
    timings: [
      {
        activity: "Proceeding to foundation concreting after PCC",
        opcMinDays: null,
        waitingPeriodText: ENGINEER_CONFIRM,
        source: ENGINEER_CONFIRM,
        structuralConcrete: false,
      },
    ],
  },
  foundation: {
    label: "Foundation",
    nextActivities: [
      "Backfilling and compaction around footings",
      "Plinth beam formwork, reinforcement, and concreting",
    ],
    checksBeforeStarting: [
      "Confirm foundation concrete has received minimum 7 days wet curing (OPC).",
      "Inspect column starter bars and alignment prior to plinth work.",
    ],
    timings: [
      {
        activity: "Wet curing of foundation concrete",
        opcMinDays: 7,
        waitingPeriodText: "7 days minimum",
        source: IS_456_CURING,
        structuralConcrete: true,
      },
      {
        activity: "Side formwork removal for vertical faces",
        opcMinDays: 1,
        waitingPeriodText: "16–24 hours",
        source: IS_456_FORMWORK,
        structuralConcrete: true,
      },
    ],
  },
  plinth: {
    label: "Plinth",
    nextActivities: [
      "Damp-proof course (DPC) if specified",
      "Ground-floor column raising or wall masonry",
    ],
    checksBeforeStarting: [
      "Check: plinth concrete cured at least 7 days (OPC).",
      "Verify plinth level, diagonals, and anti-termite treatment before masonry.",
    ],
    timings: [
      {
        activity: "Wet curing of plinth concrete",
        opcMinDays: 7,
        waitingPeriodText: "7 days minimum",
        source: IS_456_CURING,
        structuralConcrete: true,
      },
      {
        activity: "Plinth beam side formwork removal",
        opcMinDays: 1,
        waitingPeriodText: "16–24 hours",
        source: IS_456_FORMWORK,
        structuralConcrete: true,
      },
    ],
  },
  columns: {
    label: "Columns",
    nextActivities: [
      "Column wet curing",
      "Wall masonry or beam-slab shuttering",
    ],
    checksBeforeStarting: [
      "Confirm column side formwork is not stripped before 16–24 hours (OPC).",
      "Confirm column concrete is wet cured for at least 7 days before full loading.",
      "Verify plumb and cover on all visible columns.",
    ],
    timings: [
      {
        activity: "Column side formwork removal",
        opcMinDays: 1,
        waitingPeriodText: "16–24 hours",
        source: IS_456_FORMWORK,
        structuralConcrete: true,
      },
      {
        activity: "Wet curing of column concrete",
        opcMinDays: 7,
        waitingPeriodText: "7 days minimum",
        source: IS_456_CURING,
        structuralConcrete: true,
      },
    ],
  },
  masonry: {
    label: "Wall masonry",
    nextActivities: [
      "Lintel and sill band casting",
      "Roof beam and slab shuttering",
      "Conduit chasing and MEP first-fix",
    ],
    checksBeforeStarting: [
      "Verify door and window opening dimensions against the approved plan.",
      "Confirm masonry curing duration with the site engineer before plastering or loading.",
    ],
    timings: [
      {
        activity: "Masonry curing before loading or plastering",
        opcMinDays: null,
        waitingPeriodText: ENGINEER_CONFIRM,
        source: ENGINEER_CONFIRM,
        structuralConcrete: false,
      },
    ],
  },
  slab: {
    label: "Roof slab and beams",
    nextActivities: [
      "Continuous wet curing (ponding) of slab concrete",
      "Staged formwork and prop removal per IS 456:2000",
      "Upper-floor columns/masonry or internal plastering",
    ],
    checksBeforeStarting: [
      "Do not remove soffit formwork or props before the IS 456:2000 minimum period and engineer sign-off.",
      "Refix props immediately after removing slab or beam soffit formwork.",
      "Confirm actual slab and beam clear spans before selecting 7/14/21 day prop periods.",
    ],
    timings: [
      {
        activity: "Wet curing of slab concrete",
        opcMinDays: 7,
        waitingPeriodText: "7 days minimum",
        source: IS_456_CURING,
        structuralConcrete: true,
      },
      {
        activity: "Beam side formwork removal",
        opcMinDays: 1,
        waitingPeriodText: "16–24 hours",
        source: IS_456_FORMWORK,
        structuralConcrete: true,
      },
      {
        activity: "Slab soffit formwork removal (props refixed immediately)",
        opcMinDays: 3,
        waitingPeriodText: "3 days",
        source: IS_456_FORMWORK,
        structuralConcrete: true,
      },
      {
        activity: "Beam soffit formwork removal (props refixed immediately)",
        opcMinDays: 7,
        waitingPeriodText: "7 days",
        source: IS_456_FORMWORK,
        structuralConcrete: true,
      },
      {
        activity: "Removal of props to slabs (span up to 4.5 m)",
        opcMinDays: 7,
        waitingPeriodText: "7 days (14 days if span > 4.5 m)",
        source: IS_456_FORMWORK,
        structuralConcrete: true,
      },
      {
        activity: "Removal of props to beams (span up to 6 m)",
        opcMinDays: 14,
        waitingPeriodText: "14 days (21 days if span > 6 m)",
        source: IS_456_FORMWORK,
        structuralConcrete: true,
      },
    ],
  },
  plastering: {
    label: "Plastering",
    nextActivities: [
      "Plaster curing",
      "Flooring substrate preparation and tiling",
      "Putty and primer application",
    ],
    checksBeforeStarting: [
      "Confirm concealed electrical conduits and plumbing pressure tests are complete before closing walls.",
      "Verify plaster curing and surface dryness with the site engineer before painting.",
    ],
    timings: [
      {
        activity: "Plaster curing and drying before paint",
        opcMinDays: null,
        waitingPeriodText: ENGINEER_CONFIRM,
        source: ENGINEER_CONFIRM,
        structuralConcrete: false,
      },
    ],
  },
  services: {
    label: "MEP and services rough-in",
    nextActivities: [
      "Pressure testing of plumbing lines and continuity check of conduits",
      "Internal and external plastering",
    ],
    checksBeforeStarting: [
      "Document concealed pipe and conduit routes before plastering.",
      "Verify waterproofing in wet areas before screed and tiling.",
    ],
    timings: [
      {
        activity: "Service test sign-off prior to plastering",
        opcMinDays: null,
        waitingPeriodText: ENGINEER_CONFIRM,
        source: ENGINEER_CONFIRM,
        structuralConcrete: false,
      },
    ],
  },
  flooring: {
    label: "Flooring",
    nextActivities: [
      "Tile grouting and surface protection",
      "Door frames, shutters, and painting",
    ],
    checksBeforeStarting: [
      "Protect finished flooring before painting and fixture installation.",
      "Confirm adhesive/mortar setting time before foot traffic.",
    ],
    timings: [
      {
        activity: "Flooring mortar / adhesive curing before traffic",
        opcMinDays: null,
        waitingPeriodText: ENGINEER_CONFIRM,
        source: ENGINEER_CONFIRM,
        structuralConcrete: false,
      },
    ],
  },
  painting: {
    label: "Painting",
    nextActivities: [
      "Final coat inspection",
      "Sanitaryware, electrical fixtures, and hardware installation",
    ],
    checksBeforeStarting: [
      "Verify wall moisture and primer dryness before finish coats.",
      "Ensure dusty works are complete before final painting.",
    ],
    timings: [
      {
        activity: "Recoat and drying intervals",
        opcMinDays: null,
        waitingPeriodText: ENGINEER_CONFIRM,
        source: ENGINEER_CONFIRM,
        structuralConcrete: false,
      },
    ],
  },
  finishing: {
    label: "Finishing and handover preparation",
    nextActivities: [
      "Snag list inspection (doors, windows, plumbing, electrical)",
      "Final cleaning and site handover",
    ],
    checksBeforeStarting: [
      "Test all electrical circuits, water supply, and drainage outlets.",
      "Confirm all structural and statutory inspections are signed off.",
    ],
    timings: [
      {
        activity: "Final handover sign-off",
        opcMinDays: null,
        waitingPeriodText: ENGINEER_CONFIRM,
        source: ENGINEER_CONFIRM,
        structuralConcrete: false,
      },
    ],
  },
  unclear: {
    label: "Unclear",
    nextActivities: [
      "Capture a clearer, wider photo of the active construction area in good lighting",
    ],
    checksBeforeStarting: [
      "Ensure structural elements (foundation, plinth, columns, walls, or slab) are clearly visible in frame.",
    ],
    timings: [],
  },
};

function parseIsoDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatUtcDate(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

export function buildProgressReport(
  analysis: GeminiProgressAnalysis,
  cementType: CementType,
  lastPourDate: string | null
): ProgressReport {
  const rule = STAGE_RULES[analysis.stage] ?? STAGE_RULES.unclear;
  const pourDate = parseIsoDate(lastPourDate);
  const todayUtc = new Date();
  const todayMidnightUtc = Date.UTC(
    todayUtc.getUTCFullYear(),
    todayUtc.getUTCMonth(),
    todayUtc.getUTCDate()
  );

  const isNonOpc = cementType !== "opc";
  const cementNote =
    analysis.stage === "unclear"
      ? null
      : cementType === "other"
      ? "Non-OPC cement selected: longer curing and formwork stripping periods apply than IS 456:2000 OPC minimums. Confirm exact durations with the site engineer."
      : cementType === "not_sure"
      ? "Cement type not confirmed: IS 456:2000 minimums below apply to OPC (≥ 15 °C, good curing). If PPC, PSC, or blended cement was used, longer periods apply and require site engineer confirmation."
      : null;

  const timings: TimingItem[] = rule.timings.map((spec) => {
    let earliestDate: string | null = null;
    let daysRemaining: number | null = null;
    let note: string | undefined;

    if (spec.structuralConcrete && isNonOpc) {
      note = "Longer period applies for non-OPC cement; confirm with site engineer.";
    }

    if (pourDate && spec.opcMinDays !== null && !isNonOpc) {
      const targetMs = pourDate.getTime() + spec.opcMinDays * 86_400_000;
      earliestDate = formatUtcDate(new Date(targetMs));
      daysRemaining = Math.max(
        0,
        Math.ceil((targetMs - todayMidnightUtc) / 86_400_000)
      );
    } else if (!pourDate && spec.opcMinDays !== null) {
      note =
        note ??
        "Last pour date not provided; showing minimum duration only.";
    }

    return {
      activity: spec.activity,
      waitingPeriod: spec.waitingPeriodText,
      earliestDate,
      daysRemaining,
      source: spec.source,
      note,
    };
  });

  const firstNext = rule.nextActivities[0] ?? "Confirm next activity on site";
  const firstCheck = rule.checksBeforeStarting[0] ?? "";
  const summaryLine =
    analysis.stage === "unclear"
      ? "Current stage: Unclear from this photo. Re-take a clearer photo of the active work area."
      : `Current stage: ${rule.label}. Next activity: ${firstNext}.${
          firstCheck ? ` ${firstCheck}` : ""
        }`;

  return {
    analysis,
    stageLabel: rule.label,
    summaryLine,
    nextActivities: rule.nextActivities,
    checksBeforeStarting: rule.checksBeforeStarting,
    timings,
    cementNote,
    disclaimer: SITE_PROGRESS_DISCLAIMER,
  };
}
