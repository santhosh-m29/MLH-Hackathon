import { GoogleGenAI } from "@google/genai";
import {
  FLOOR_PLAN_JSON_SCHEMA,
  validatePlan,
} from "@/lib/validatePlan";
import type { FloorPlan } from "@/types/plan";

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
const REQUEST_TIMEOUT_MS = 35_000;
const MAX_ATTEMPTS = 2; // 1 initial attempt + at most 1 retry
const RETRY_DELAY_MS = 800;

export type GeminiErrorCode =
  | "MISSING_API_KEY"
  | "TIMEOUT"
  | "RATE_LIMIT"
  | "INVALID_JSON"
  | "INVALID_PLAN"
  | "API_ERROR";

export class GeminiExtractionError extends Error {
  readonly code: GeminiErrorCode;
  readonly status: number;

  constructor(code: GeminiErrorCode, status: number, message: string) {
    super(message);
    this.name = "GeminiExtractionError";
    this.code = code;
    this.status = status;
  }
}

export interface ExtractPlanInput {
  imageBase64: string;
  mimeType: "image/png" | "image/jpeg";
}

const EXTRACTION_PROMPT = `You are a structural floor plan extractor. Return ONLY a valid JSON object matching the provided schema with this exact shape:
{
  "floorHeight": number,
  "floors": integer,
  "walls": [{"start": [x, y], "end": [x, y], "thickness": number}],
  "warnings": [string]
}

Follow every rule strictly:
1. Units & coordinates: All values must be in metres. Set the origin [0, 0] at the bottom-left outer corner of the building, with +x pointing right and +y pointing up. Because image y increases downward, flip the y-axis.
2. Scale & conversions: Derive scale from the printed dimensions on the drawing. Convert millimetres (÷ 1000), centimetres (÷ 100), feet (× 0.3048), and inches (× 0.0254) to metres. Ensure all coordinates are finite, non-negative (>= 0), and <= 200 m.
3. Walls only: Extract wall centerlines with wall thickness only. Ignore furniture, fixtures, text labels, dimension lines, door swings, stairs, annotations, and hatching. Treat door and window openings as continuous wall segments. Do not output zero-length walls. Every wall thickness must be > 0 m.
4. Defaults: Use floorHeight 3.0 and floors 1 only if the plan does not specify them. Do not invent or copy values from examples. floors must be a positive integer.
5. Warnings: Never silently guess. Add clear strings to warnings for unclear dimensions, assumed wall thickness, assumed defaults that may affect accuracy, or unreadable areas.
6. No usable scale: If the image has no usable dimension or scale to convert to metres, return "walls": [] and include a warning explaining why.
7. Not a floor plan: If the image is not a floor plan, return "walls": [] and include a warning explaining why.`;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function getHttpStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") {
    return undefined;
  }
  const candidate = error as { status?: unknown; code?: unknown };
  if (typeof candidate.status === "number") {
    return candidate.status;
  }
  if (typeof candidate.code === "number") {
    return candidate.code;
  }
  return undefined;
}

function isTimeoutError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const name = error.name.toLowerCase();
  const message = error.message.toLowerCase();
  return (
    name.includes("timeout") ||
    name.includes("abort") ||
    message.includes("timed out") ||
    message.includes("timeout")
  );
}

function classifyError(error: unknown): {
  wrapped: GeminiExtractionError;
  retryable: boolean;
} {
  if (error instanceof GeminiExtractionError) {
    const retryable =
      error.code === "TIMEOUT" ||
      error.code === "RATE_LIMIT" ||
      error.code === "INVALID_JSON" ||
      error.code === "INVALID_PLAN" ||
      error.code === "API_ERROR";
    return { wrapped: error, retryable };
  }

  if (isTimeoutError(error)) {
    return {
      wrapped: new GeminiExtractionError(
        "TIMEOUT",
        504,
        "Gemini took too long to analyze the floor plan. Please retry or load the sample plan."
      ),
      retryable: true,
    };
  }

  const status = getHttpStatus(error);
  if (status === 429) {
    return {
      wrapped: new GeminiExtractionError(
        "RATE_LIMIT",
        429,
        "Gemini rate limit reached. Please wait a moment and try again, or load the sample plan."
      ),
      retryable: true,
    };
  }

  if (status === 401 || status === 403) {
    return {
      wrapped: new GeminiExtractionError(
        "API_ERROR",
        502,
        "Gemini rejected the server API credentials. Check GEMINI_API_KEY configuration."
      ),
      retryable: false,
    };
  }

  if (status !== undefined && status >= 400 && status < 500) {
    return {
      wrapped: new GeminiExtractionError(
        "API_ERROR",
        502,
        "Gemini could not process this request. Check the image and GEMINI_MODEL setting."
      ),
      retryable: false,
    };
  }

  return {
    wrapped: new GeminiExtractionError(
      "API_ERROR",
      502,
      "Gemini extraction failed. Please try again or load the sample plan."
    ),
    retryable: true,
  };
}

function extractTextFromOutputs(
  outputs: Array<{ type?: string; text?: string }> | undefined
): string {
  if (!Array.isArray(outputs) || outputs.length === 0) {
    return "";
  }

  for (let i = outputs.length - 1; i >= 0; i -= 1) {
    const item = outputs[i];
    if (item?.type === "text" && typeof item.text === "string" && item.text.trim().length > 0) {
      return item.text.trim();
    }
  }

  return "";
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export async function extractPlanFromImage(
  input: ExtractPlanInput
): Promise<FloorPlan> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiExtractionError(
      "MISSING_API_KEY",
      500,
      "GEMINI_API_KEY is not configured on the server."
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const ai = new GoogleGenAI({ apiKey });

  let lastError: GeminiExtractionError | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const interaction = await ai.interactions.create(
        {
          model,
          store: false,
          input: [
            { type: "text", text: EXTRACTION_PROMPT },
            {
              type: "image",
              data: input.imageBase64,
              mime_type: input.mimeType,
            },
          ],
          response_mime_type: "application/json",
          response_format: FLOOR_PLAN_JSON_SCHEMA,
          generation_config: {
            temperature: 0,
          },
        },
        {
          timeout: REQUEST_TIMEOUT_MS,
          maxRetries: 0,
        }
      );

      if (interaction.status === "failed" || interaction.status === "cancelled") {
        throw new GeminiExtractionError(
          "API_ERROR",
          502,
          "Gemini did not complete the extraction request."
        );
      }

      const rawText = extractTextFromOutputs(
        interaction.outputs as Array<{ type?: string; text?: string }> | undefined
      );

      if (!rawText) {
        throw new GeminiExtractionError(
          "INVALID_JSON",
          502,
          "Gemini returned an empty response instead of layout JSON."
        );
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(stripJsonCodeFence(rawText));
      } catch {
        throw new GeminiExtractionError(
          "INVALID_JSON",
          502,
          "Gemini returned invalid JSON that could not be parsed."
        );
      }

      const validation = validatePlan(parsed);
      if (!validation.valid || !validation.plan) {
        throw new GeminiExtractionError(
          "INVALID_PLAN",
          502,
          `Gemini returned a layout that failed validation: ${validation.errors.join(" ")}`
        );
      }

      return validation.plan;
    } catch (err) {
      const { wrapped, retryable } = classifyError(err);
      lastError = wrapped;

      if (!retryable || attempt >= MAX_ATTEMPTS) {
        throw wrapped;
      }

      await delay(RETRY_DELAY_MS);
    }
  }

  throw (
    lastError ??
    new GeminiExtractionError(
      "API_ERROR",
      502,
      "Gemini extraction failed. Please try again or load the sample plan."
    )
  );
}
