import { GoogleGenAI } from "@google/genai";
import type { FloorPlan } from "@/types/plan";

export interface ExtractPlanInput {
  imageBase64: string;
  mimeType: "image/png" | "image/jpeg";
}

export async function extractPlanFromImage(
  _input: ExtractPlanInput
): Promise<FloorPlan> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;

  if (!apiKey || !model) {
    throw new Error("GEMINI_API_KEY and GEMINI_MODEL must be set on the server.");
  }

  // Stub client initialization; extraction prompt to be implemented later.
  const _ai = new GoogleGenAI({ apiKey });
  void _ai;

  return {
    floorHeight: 3.0,
    floors: 1,
    walls: [],
    warnings: ["Gemini extraction not implemented yet."],
  };
}
