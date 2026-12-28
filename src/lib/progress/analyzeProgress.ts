import dns from "node:dns";
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import {
  PROGRESS_STAGES,
  type ConfidenceLevel,
  type GeminiProgressAnalysis,
  type PlanSummaryForProgress,
  type ProgressStage,
} from "@/types/progress";

dns.setDefaultResultOrder("ipv4first");

const PROGRESS_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    stage: {
      type: Type.STRING,
      enum: [...PROGRESS_STAGES],
      description:
        "Single most accurate visible construction stage, or 'unclear' if photo is poor, dark, blurry, or unrelated to building construction.",
    },
    confidence: {
      type: Type.STRING,
      enum: ["high", "medium", "low"],
      description: "Confidence in stage identification based strictly on visible evidence.",
    },
    completed: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Construction items clearly visible as completed in this photo.",
    },
    inProgress: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Construction items visibly underway in this photo.",
    },
    notVisible: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Important elements or areas not visible in this single photo.",
    },
    evidence: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Specific visual observations supporting the identified stage.",
    },
    safetyObservations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Visible site safety observations, if any (empty array if none clearly visible).",
    },
  },
  required: [
    "stage",
    "confidence",
    "completed",
    "inProgress",
    "notVisible",
    "evidence",
    "safetyObservations",
  ],
};

function buildPrompt(
  planSummary?: PlanSummaryForProgress,
  frameCount = 1
): string {
  const planContext = planSummary
    ? `Planned building context: ${planSummary.name ?? "Unnamed plan"}, ${planSummary.floors} floor(s), floor height ${planSummary.floorHeight} m, ${planSummary.wallCount} walls${
        planSummary.roomNames.length > 0
          ? `, rooms: ${planSummary.roomNames.join(", ")}`
          : ""
      }.`
    : "No additional building metadata provided.";

  return `You are a civil engineering site inspector assessing construction stage strictly from ${frameCount} live AR site photograph(s) taken from the same site.

${planContext}

STRICT RULES:
1. Combine visible evidence across all provided frames. Report ONLY what is directly visible. Use formal, concise, objective wording.
2. NEVER guess hidden work (such as buried reinforcement, concealed conduits, curing history, concrete strength, concrete age, or material quality). List any non-visible elements in "notVisible".
3. NEVER output any durations, waiting periods, day counts, or calendar dates.
4. If the photos are blurry, dark, obstructed, an indoor finished non-construction room, a desk/screen, or unrelated to building construction, you MUST return stage: "unclear" with confidence: "low" and explain why in "evidence".
5. Choose exactly one stage from: ${PROGRESS_STAGES.join(", ")}.`;
}

function formatGeminiError(err: unknown): string {
  if (!(err instanceof Error)) {
    return "Site progress analysis failed.";
  }
  const raw = err.message.trim();
  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string } };
      if (parsed.error?.message) {
        return `Gemini API error: ${parsed.error.message}`;
      }
    } catch {
      // ignore
    }
  }
  return raw || "Site progress analysis failed.";
}

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === "string")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 12);
}

export interface ProgressImageInput {
  base64: string;
  mimeType: string;
}

export async function analyzeSiteProgress(
  images: ProgressImageInput[],
  planSummary?: PlanSummaryForProgress
): Promise<GeminiProgressAnalysis> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim();

  if (!apiKey || !model) {
    throw new Error("GEMINI_API_KEY and GEMINI_MODEL must be set on the server.");
  }

  const ai = new GoogleGenAI({ apiKey });

  let response;
  try {
    response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            { text: buildPrompt(planSummary, images.length) },
            ...images.map((img) => ({
              inlineData: {
                data: img.base64,
                mimeType: img.mimeType,
              },
            })),
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: PROGRESS_RESPONSE_SCHEMA,
        temperature: 0.0,
      },
    });
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }

  const text = response.text;
  if (!text) {
    throw new Error("Gemini returned an empty progress response.");
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error("Gemini returned invalid JSON for progress analysis.");
  }

  const stageSet = new Set<string>(PROGRESS_STAGES);
  const rawStage = typeof parsed.stage === "string" ? parsed.stage : "unclear";
  const stage: ProgressStage = stageSet.has(rawStage)
    ? (rawStage as ProgressStage)
    : "unclear";

  const rawConf = parsed.confidence;
  const confidence: ConfidenceLevel =
    rawConf === "high" || rawConf === "medium" || rawConf === "low"
      ? rawConf
      : "low";

  return {
    stage,
    confidence,
    completed: toStringArray(parsed.completed),
    inProgress: toStringArray(parsed.inProgress),
    notVisible: toStringArray(parsed.notVisible),
    evidence: toStringArray(parsed.evidence),
    safetyObservations: toStringArray(parsed.safetyObservations),
  };
}
