import dns from "node:dns";
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { validatePlan } from "@/lib/validatePlan";
import type { FloorPlan, Plan } from "@/types/plan";

// Avoid Node.js IPv6 hang / fetch failed timeouts on Windows networks
dns.setDefaultResultOrder("ipv4first");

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
  mimeType: "image/png" | "image/jpeg" | "image/webp";
}

const PLAN_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    floorHeight: {
      type: Type.NUMBER,
      description: "Floor-to-floor height in metres. Default 3.0 if not written.",
    },
    floors: {
      type: Type.INTEGER,
      description: "Number of floors. Default 1 if not written.",
    },
    walls: {
      type: Type.ARRAY,
      description:
        "Exterior and interior wall segments on their centrelines in metres. Empty array if no usable scale or not a floor plan.",
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: "Unique wall id such as w1, w2." },
          type: {
            type: Type.STRING,
            enum: ["exterior", "interior"],
            description: "Whether the wall is exterior or interior.",
          },
          start: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: "Start [x, y] in metres from bottom-left outer corner.",
          },
          end: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: "End [x, y] in metres from bottom-left outer corner.",
          },
          thickness: {
            type: Type.NUMBER,
            description: "Wall thickness in metres (0.23 exterior, 0.115 interior default).",
          },
        },
        required: ["id", "type", "start", "end", "thickness"],
      },
    },
    openings: {
      type: Type.ARRAY,
      description: "Doors and windows along walls.",
      items: {
        type: Type.OBJECT,
        properties: {
          wallId: { type: Type.STRING, description: "ID of the host wall." },
          type: {
            type: Type.STRING,
            enum: ["door", "window"],
            description: "Opening type.",
          },
          offset: {
            type: Type.NUMBER,
            description: "Distance in metres from host wall start to near edge of opening.",
          },
          width: { type: Type.NUMBER, description: "Opening width in metres." },
          height: {
            type: Type.NUMBER,
            description: "Opening height in metres (default 2.1 door, 1.2 window).",
          },
          sill: {
            type: Type.NUMBER,
            description: "Sill height from floor in metres (0 for door, 0.9 default for window).",
          },
        },
        required: ["wallId", "type", "offset", "width", "height", "sill"],
      },
    },
    rooms: {
      type: Type.ARRAY,
      description: "Named rooms with approximate centre [x, y] in metres.",
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: "Room name written on the plan." },
          center: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: "Room centre [x, y] in metres.",
          },
        },
        required: ["name", "center"],
      },
    },
    warnings: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List every unclear, estimated, or defaulted value, or why walls is empty.",
    },
  },
  required: ["floorHeight", "floors", "walls", "openings", "rooms", "warnings"],
};

const EXTRACTION_PROMPT = `Extract the 2D floor plan into structured JSON in metres.

Rules:
- Units are metres. Convert mm (÷ 1000), cm (÷ 100), feet (× 0.3048), and inches (× 0.0254) to metres.
- Origin (0, 0) is the bottom-left outer corner of the plan; +x points right, +y points up. Because image y points down, flip it.
- All coordinates must be finite, non-negative (>= 0), and <= 200 m. No zero-length walls.
- Wall start and end are on the wall centreline. Give every wall a unique id (w1, w2, ...).
- Classify each wall as "exterior" or "interior".
- Ignore furniture, fixtures, text labels, dimension lines, hatching, and door swings when tracing walls.
- Extract doors and windows on their host wallId. "offset" is the distance in metres from that wall's start point to the near edge of the opening.
- Extract room names written on the plan and each room's centre [x, y].
- Use written dimensions from the drawing. Do NOT invent walls, openings, or rooms or copy values from examples.
- Whenever a value is not written and you use a default, add a clear note to "warnings":
  - floorHeight default: 3.0 m
  - floors default: 1 (must be a positive integer)
  - wall thickness default: 0.23 m (exterior), 0.115 m (interior)
  - door height default: 2.1 m, sill: 0 m
  - window sill default: 0.9 m, height: 1.2 m
- Never silently guess. List unclear, illegible, or estimated dimensions in "warnings".
- If there is no usable dimension or scale to convert to metres, return empty "walls": [], "openings": [], "rooms": [] and a warning explaining why.
- If the image is not a floor plan, return empty "walls": [], "openings": [], "rooms": [] and a warning explaining why.`;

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
  if (typeof candidate.status === "number") return candidate.status;
  if (typeof candidate.code === "number") return candidate.code;
  return undefined;
}

function isTimeoutError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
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

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export async function extractPlan(
  imageBase64: string,
  mimeType: string
): Promise<Plan> {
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
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              { text: EXTRACTION_PROMPT },
              {
                inlineData: {
                  data: imageBase64,
                  mimeType,
                },
              },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: PLAN_RESPONSE_SCHEMA,
          temperature: 0.1,
          abortSignal: controller.signal,
        },
      });

      const text = response.text;
      if (!text || text.trim().length === 0) {
        throw new GeminiExtractionError(
          "INVALID_JSON",
          502,
          "Gemini returned an empty response instead of layout JSON."
        );
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(stripJsonCodeFence(text));
      } catch {
        throw new GeminiExtractionError(
          "INVALID_JSON",
          502,
          "Gemini returned invalid JSON that could not be parsed."
        );
      }

      const result = validatePlan(parsed);
      if (!result.valid || !result.plan) {
        throw new GeminiExtractionError(
          "INVALID_PLAN",
          502,
          `Extracted plan failed validation: ${result.errors.join(" ")}`
        );
      }

      return result.plan;
    } catch (err) {
      const { wrapped, retryable } = classifyError(err);
      lastError = wrapped;

      if (!retryable || attempt >= MAX_ATTEMPTS) {
        throw wrapped;
      }

      await delay(RETRY_DELAY_MS);
    } finally {
      clearTimeout(timer);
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

export async function extractPlanFromImage(
  input: ExtractPlanInput
): Promise<FloorPlan> {
  return extractPlan(input.imageBase64, input.mimeType);
}
