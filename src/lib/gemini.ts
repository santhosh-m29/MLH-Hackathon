import dns from "node:dns";
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import {
  findFloatingWallEndpoints,
  validatePlan,
  type FloatingEndpointIssue,
} from "@/lib/validatePlan";
import type { Plan, Wall } from "@/types/plan";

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

const EXTRACTION_PROMPT = `You are an expert architectural CAD technician. Extract the 2D floor plan image into exact, geometrically consistent JSON in metres.

COORDINATE SYSTEM & UNITS:
- Units are metres (1 ft = 0.3048 m, 1 in = 0.0254 m, 1000 mm = 1 m). Round to 3 decimal places.
- Origin (0, 0) is the bottom-left outer corner of the building; +x points RIGHT, +y points UP.
- Wall start and end are on the wall centreline. Give every wall a unique id (w1, w2, ...).
- ALWAYS orient horizontal walls left-to-right (start.x < end.x) and vertical walls bottom-to-top (start.y < end.y). This guarantees every opening offset is measured from the left (horizontal walls) or from the bottom (vertical walls).

STEP-BY-STEP EXTRACTION PROCEDURE:
1. OUTER PERIMETER: Read the overall building width (W) and depth (D) from the exterior dimension lines. Create the 4 exterior walls:
   - Bottom exterior wall: [0, 0] -> [W, 0]
   - Top exterior wall: [0, D] -> [W, D]
   - Left exterior wall: [0, 0] -> [0, D]
   - Right exterior wall: [W, 0] -> [W, D]
2. INTERIOR WALLS FROM WRITTEN ROOM DIMENSIONS:
   - Read every room's written dimensions (e.g., "16'-0\\" x 11'-0\\""). Anchor each room's interior walls from the nearest exterior wall using those exact dimensions (accounting for wall thickness where needed so rooms fit inside W x D without gaps or overlaps).
   - EVERY interior wall must connect cleanly at its endpoints to another wall (forming closed rooms and exact T-junctions or L-corners). NEVER leave a wall floating or disconnected when the drawing shows a closed room or stepped corner/notch—include every short connecting segment.
   - Do NOT create duplicate or overlapping collinear walls.
3. OPENINGS (DOORS, ARCHWAYS, WINDOWS, VENTILATORS):
   - Inspect EVERY wall segment carefully for opening symbols:
     - Doors (MD, D, D1, D2, PD) and open passages/archways (O): type "door", sill 0, default height 2.1 m (width ~1.0 m for MD/O, ~0.9 m for D, ~0.75–0.8 m for D1/PD/toilet doors).
     - Windows (W): type "window", default sill 0.9 m, height 1.2 m, width ~1.2 m.
     - Ventilators (V, typically in toilets/baths): type "window", sill 1.8 m, height 0.5 m, width 0.6 m.
   - Verify WHICH EXACT WALL each opening belongs to by checking which two spaces it connects (for example, a toilet door connects its bedroom to that toilet, NEVER two toilets to each other; a kitchen window on the left side belongs on the left exterior wall, NOT the top wall).
   - Compute "offset" as the distance in metres from the host wall's START point (leftmost point for horizontal walls, bottommost point for vertical walls) to the NEAR edge of the opening.
   - CRITICAL CLEARANCE CHECK: An opening interval [offset, offset + width] MUST lie completely inside a single clear room span between any perpendicular walls meeting that host wall. NEVER let an opening cross or collide with a perpendicular wall or T-junction.
4. ROOMS:
   - Extract every labeled room name and place its "center" [x, y] at the geometric centre of that room's interior.
5. WARNINGS & DEFAULTS:
   - Do NOT invent walls, openings, or rooms not shown in the drawing.
   - Whenever a value is not written and you use a default (floorHeight 3.0 m, floors 1, thickness 0.23 m exterior / 0.115 m interior, door height 2.1 m, window sill 0.9 m & height 1.2 m), add a concise note to "warnings".
   - Also list any unclear, illegible, or estimated dimensions in "warnings".`;

function formatGeminiError(err: unknown): string {
  if (!(err instanceof Error)) {
    return "Gemini floor plan extraction failed.";
  }
  const raw = err.message.trim();
  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as {
        error?: { message?: string; status?: string; code?: number };
      };
      if (parsed.error?.message) {
        return `Gemini API error: ${parsed.error.message}`;
      }
    } catch {
      // Fall through to raw message
    }
  }
  return raw || "Gemini floor plan extraction failed.";
}

function extractRawWalls(parsed: unknown): Wall[] {
  if (!parsed || typeof parsed !== "object") return [];
  const rawWalls = (parsed as { walls?: unknown }).walls;
  if (!Array.isArray(rawWalls)) return [];
  const walls: Wall[] = [];
  for (let i = 0; i < rawWalls.length; i++) {
    const w = rawWalls[i] as Partial<Wall> | null;
    if (
      w &&
      Array.isArray(w.start) &&
      w.start.length === 2 &&
      Array.isArray(w.end) &&
      w.end.length === 2 &&
      typeof w.start[0] === "number" &&
      typeof w.start[1] === "number" &&
      typeof w.end[0] === "number" &&
      typeof w.end[1] === "number"
    ) {
      walls.push({
        id: typeof w.id === "string" && w.id ? w.id : `w${i + 1}`,
        type: w.type === "interior" ? "interior" : "exterior",
        start: [w.start[0], w.start[1]],
        end: [w.end[0], w.end[1]],
        thickness: typeof w.thickness === "number" ? w.thickness : 0.115,
      });
    }
  }
  return walls;
}

function buildProofreadPrompt(
  draftJson: string,
  floatingIssues: FloatingEndpointIssue[]
): string {
  const issueLines = floatingIssues.map((issue) => {
    const nearInfo =
      issue.nearestWallId && issue.nearestDistance !== undefined
        ? ` (nearest wall: ${issue.nearestWallId}, ${issue.nearestDistance.toFixed(2)} m away)`
        : "";
    return `- ${issue.wallId}.${issue.end} at [${issue.point[0]}, ${issue.point[1]}] is floating/disconnected${nearInfo}`;
  });

  return `You are proofreading a 2D floor plan JSON extracted from the attached blueprint image.

A coordinate geometry check found these FLOATING / DISCONNECTED wall endpoints:
${issueLines.join("\n")}

Draft JSON to fix:
${draftJson}

PROOFREADING RULES:
1. Re-examine the blueprint image around every floating endpoint listed above.
2. Every wall's start and end MUST connect cleanly to another wall at an exact shared coordinate (L-corner or T-junction). Fix coordinates, extend short walls, or add missing connecting wall segments so NO wall floats in mid-air.
3. Keep all horizontal walls oriented left-to-right (start.x < end.x) and all vertical walls bottom-to-top (start.y < end.y).
4. Re-check all openings (doors, archways, windows, ventilators): verify each opening sits on the exact right wall between the right two rooms, its offset is measured from that wall's start, and it NEVER collides with any wall corner or T-junction.
5. Return the complete corrected JSON matching the schema.`;
}

async function callGeminiStructured(
  ai: GoogleGenAI,
  model: string,
  prompt: string,
  imageBase64: string,
  mimeType: string
): Promise<unknown> {
  const requestContents = [
    {
      role: "user" as const,
      parts: [
        { text: prompt },
        {
          inlineData: {
            data: imageBase64,
            mimeType,
          },
        },
      ],
    },
  ];

  let response;
  try {
    response = await ai.models.generateContent({
      model,
      contents: requestContents,
      config: {
        responseMimeType: "application/json",
        responseSchema: PLAN_RESPONSE_SCHEMA,
        temperature: 0.0,
        thinkingConfig: {
          thinkingBudget: 4096,
        },
      },
    });
  } catch (err) {
    const msg = formatGeminiError(err);
    if (msg.toLowerCase().includes("thinking")) {
      try {
        response = await ai.models.generateContent({
          model,
          contents: requestContents,
          config: {
            responseMimeType: "application/json",
            responseSchema: PLAN_RESPONSE_SCHEMA,
            temperature: 0.0,
          },
        });
      } catch (fallbackErr) {
        throw new Error(formatGeminiError(fallbackErr));
      }
    } else {
      throw new Error(msg);
    }
  }

  const text = response.text;
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Gemini returned invalid JSON.");
  }
}

export async function extractPlan(
  imageBase64: string,
  mimeType: string
): Promise<Plan> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim();

  if (!apiKey || !model) {
    throw new Error("GEMINI_API_KEY and GEMINI_MODEL must be set on the server.");
  }

  const ai = new GoogleGenAI({ apiKey });

  // Pass 1: Initial extraction
  let parsed = await callGeminiStructured(
    ai,
    model,
    EXTRACTION_PROMPT,
    imageBase64,
    mimeType
  );

  // Pass 2: Proofreader — check for floating/disconnected wall endpoints and ask Gemini to fix them
  const rawWalls = extractRawWalls(parsed);
  const floatingIssues = findFloatingWallEndpoints(rawWalls);
  if (floatingIssues.length > 0) {
    try {
      const proofreadPrompt = buildProofreadPrompt(
        JSON.stringify(parsed),
        floatingIssues
      );
      const corrected = await callGeminiStructured(
        ai,
        model,
        proofreadPrompt,
        imageBase64,
        mimeType
      );
      if (extractRawWalls(corrected).length > 0) {
        parsed = corrected;
      }
    } catch {
      // Fall back to Pass 1 + deterministic wall-connectivity repair in validatePlan
    }
  }

  // Pass 3: Deterministic coordinate validation, endpoint snapping/extension, and T-junction opening clearance
  const result = validatePlan(parsed);
  if (!result.valid || !result.plan) {
    throw new Error(`Extracted plan failed validation: ${result.errors.join(" ")}`);
  }

  return result.plan;
}
