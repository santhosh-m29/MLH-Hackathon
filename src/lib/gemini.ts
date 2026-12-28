import dns from "node:dns";
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import type { Plan } from "@/types/plan";
import { validatePlan } from "@/lib/validatePlan";

// Avoid Node.js IPv6 hang / fetch failed timeouts on Windows networks
dns.setDefaultResultOrder("ipv4first");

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
      description: "Exterior and interior wall segments on their centrelines in metres.",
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
      description: "List every unclear, estimated, or defaulted value.",
    },
  },
  required: ["floorHeight", "floors", "walls", "openings", "rooms", "warnings"],
};

const EXTRACTION_PROMPT = `Extract the 2D floor plan into structured JSON in metres.

Rules:
- Units are metres. Convert feet/inches or millimetres to metres if the plan uses them.
- Origin (0, 0) is the bottom-left outer corner of the plan; +x points right, +y points up.
- Wall start and end are on the wall centreline. Give every wall a unique id (w1, w2, ...).
- Classify each wall as "exterior" or "interior".
- Extract doors and windows on their host wallId. "offset" is the distance in metres from that wall's start point to the near edge of the opening.
- Extract room names written on the plan and each room's centre [x, y].
- Use written dimensions from the drawing. Do NOT invent walls, openings, or rooms that are not clearly shown.
- Whenever a value is not written and you use a default, add a clear note to "warnings":
  - floorHeight default: 3.0 m
  - floors default: 1
  - wall thickness default: 0.23 m (exterior), 0.115 m (interior)
  - door height default: 2.1 m, sill: 0 m
  - window sill default: 0.9 m, height: 1.2 m
- Also list any unclear, illegible, or estimated dimensions in "warnings".`;

export async function extractPlan(
  imageBase64: string,
  mimeType: string
): Promise<Plan> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;

  if (!apiKey || !model) {
    throw new Error("GEMINI_API_KEY and GEMINI_MODEL must be set on the server.");
  }

  const ai = new GoogleGenAI({ apiKey });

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
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Gemini returned invalid JSON.");
  }

  const result = validatePlan(parsed);
  if (!result.valid || !result.plan) {
    throw new Error(`Extracted plan failed validation: ${result.errors.join(" ")}`);
  }

  return result.plan;
}
